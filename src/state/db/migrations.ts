// Versioned local migrations: plain SQL strings applied in order, tracked with PRAGMA user_version.
// No drizzle-kit migrator, so no .sql imports, Babel plugin or Metro change. drizzle (./schema) types the queries;
// schema.test.ts checks that both describe the same columns.
// Rules: never edit a migration that has shipped; append a new one. Tables are STRICT (no silent type coercion).
// Money: integer cents + 'CAD' | 'USD'. Dates: 'YYYY-MM-DD' (`x IS date(x)` rejects other formats and impossible
// dates). Instants: ISO 8601 UTC strings. Raw Android usage (usage_daily) is not part of this database file.
import type { SQLiteDatabase } from 'expo-sqlite';

const MAX_REMINDERS = 10;
// JSON columns: json_valid(x) takes strict RFC 8259 text only (SQLite >= 3.45), while json_type() and the other
// JSON functions also take JSON5 ('[3,]'), which the app's JSON.parse rejects.
// SQLite forbids subqueries in CHECK, so each of the at most 10 entries is checked by index.
const reminderDaysCheck = [
  'json_valid(reminder_days)',
  "json_type(reminder_days) = 'array'",
  `json_array_length(reminder_days) <= ${MAX_REMINDERS}`,
  ...Array.from({ length: MAX_REMINDERS }, (_, i) => {
    const at = `reminder_days, '$[${i}]'`;
    return `(json_type(${at}) IS NULL OR (json_type(${at}) = 'integer' AND json_extract(${at}) BETWEEN 0 AND 365))`;
  }),
].join(' AND ');

// Exactly Date#toISOString output: other ISO forms (offsets, no millis, a space) re-format differently and fail.
const instant = (col: string) => `${col} IS strftime('%Y-%m-%dT%H:%M:%fZ', ${col})`;

const V1 = `
CREATE TABLE subscriptions (
  id TEXT PRIMARY KEY NOT NULL,
  service_id TEXT,
  plan_id TEXT,
  custom_name TEXT CHECK (custom_name IS NULL OR length(custom_name) BETWEEN 1 AND 200),
  amount_cents INTEGER NOT NULL CHECK (amount_cents BETWEEN 0 AND 2147483647),
  currency TEXT NOT NULL CHECK (currency IN ('CAD', 'USD')),
  cycle TEXT NOT NULL CHECK (cycle IN ('weekly', 'monthly', 'quarterly', 'yearly', 'custom')),
  cycle_days INTEGER CHECK (cycle_days IS NULL OR cycle_days BETWEEN 1 AND 3660),
  billing_anchor TEXT NOT NULL CHECK (billing_anchor IS date(billing_anchor)),
  next_renewal TEXT NOT NULL CHECK (next_renewal IS date(next_renewal)),
  is_trial INTEGER NOT NULL DEFAULT 0 CHECK (is_trial IN (0, 1)),
  trial_ends TEXT CHECK (trial_ends IS date(trial_ends)),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'cancelled')),
  usage_status TEXT NOT NULL DEFAULT 'unknown'
    CHECK (usage_status IN ('daily', 'weekly', 'monthly', 'rarely', 'never', 'unknown')),
  value_rating INTEGER CHECK (value_rating BETWEEN 1 AND 5),
  needs TEXT CHECK (
    needs IS NULL OR (json_valid(needs) AND json_type(needs) = 'object' AND length(needs) < 4096)
  ),
  essential INTEGER NOT NULL DEFAULT 0 CHECK (essential IN (0, 1)),
  included_via TEXT CHECK (included_via IN ('bundle', 'phone_plan', 'credit_card', 'other')),
  reminder_days TEXT NOT NULL DEFAULT '[3]' CHECK (${reminderDaysCheck}),
  source TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('manual', 'ocr', 'csv')),
  created_at TEXT NOT NULL CHECK (${instant('created_at')}),
  updated_at TEXT NOT NULL CHECK (${instant('updated_at')}),
  deleted_at TEXT CHECK (${instant('deleted_at')}),
  -- Supabase auth user id (UUID) of the account the row belongs to; NULL = created signed out. Set by S2-8.
  owner_id TEXT CHECK (owner_id IS NULL OR length(owner_id) = 36),
  CHECK (cycle <> 'custom' OR cycle_days IS NOT NULL),
  CHECK (service_id IS NOT NULL OR custom_name IS NOT NULL),
  CHECK (plan_id IS NULL OR service_id IS NOT NULL),
  CHECK (billing_anchor <= next_renewal)
) STRICT;

CREATE TABLE catalog_services (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  logo_url TEXT,
  cancel_url_en TEXT,
  cancel_url_fr TEXT,
  cancel_steps TEXT CHECK (cancel_steps IS NULL OR json_valid(cancel_steps)),
  manage_plan_url_en TEXT,
  manage_plan_url_fr TEXT,
  billed_via TEXT,
  android_package TEXT,
  usage_measurable TEXT NOT NULL,
  regions TEXT NOT NULL CHECK (json_valid(regions)),
  fetched_at TEXT NOT NULL
) STRICT;

CREATE TABLE catalog_plans (
  id TEXT PRIMARY KEY NOT NULL,
  service_id TEXT NOT NULL REFERENCES catalog_services (id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  region TEXT NOT NULL CHECK (region IN ('CA', 'US')),
  currency TEXT NOT NULL CHECK (currency IN ('CAD', 'USD')),
  amount_cents INTEGER NOT NULL CHECK (amount_cents BETWEEN 0 AND 2147483647),
  cycle TEXT NOT NULL CHECK (cycle IN ('monthly', 'yearly')),
  tier_rank INTEGER NOT NULL,
  features TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(features)),
  bundle_includes TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(bundle_includes)),
  price_excludes_tax INTEGER NOT NULL DEFAULT 1 CHECK (price_excludes_tax IN (0, 1)),
  source_url TEXT,
  last_verified_at TEXT NOT NULL CHECK (last_verified_at IS date(last_verified_at)),
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  fetched_at TEXT NOT NULL
) STRICT;
CREATE INDEX catalog_plans_service_idx ON catalog_plans (service_id);

-- Pending pushes for S2-8, oldest first. Rows carry no payload: the pusher reads the current row (deletes are soft).
CREATE TABLE sync_queue (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  entity TEXT NOT NULL CHECK (entity IN ('subscriptions')),
  row_id TEXT NOT NULL,
  op TEXT NOT NULL CHECK (op IN ('upsert', 'delete')),
  queued_at TEXT NOT NULL
) STRICT;
`;

// GLOB is case-sensitive like the server's LIKE ('HTTPS://' fails both); SQLite's LIKE is not.
const link = (col: string) =>
  `${col} IS NULL OR (${col} GLOB 'https://*' AND length(${col}) <= 2048)`;
const short = (col: string) => `length(${col}) <= 200`;
const json = (col: string, type: 'array' | 'object', max: number) =>
  `json_valid(${col}) AND json_type(${col}) = '${type}' AND length(${col}) <= ${max}`;

// S2-5: SQLite cannot add a CHECK to a column, so the two catalog tables are rebuilt with the fetched_at format,
// JSON shapes, https links, the server's enums and length caps. They only ever hold a cache of the server catalog
// (nothing references them and no writer shipped before this), so they are dropped: an empty cache is refreshed
// at launch. cancel_steps: a CHECK cannot look inside each step (no subqueries), so S2-6 must check that every
// step is an { "en": string, "fr": string } object and render the steps as plain text.
const V2 = `
DROP TABLE catalog_plans;
DROP TABLE catalog_services;

CREATE TABLE catalog_services (
  id TEXT PRIMARY KEY NOT NULL CHECK (${short('id')}),
  name TEXT NOT NULL CHECK (${short('name')}),
  category TEXT NOT NULL CHECK (${short('category')}),
  logo_url TEXT CHECK (${link('logo_url')}),
  cancel_url_en TEXT CHECK (${link('cancel_url_en')}),
  cancel_url_fr TEXT CHECK (${link('cancel_url_fr')}),
  cancel_steps TEXT CHECK (cancel_steps IS NULL OR (${json('cancel_steps', 'array', 8192)})),
  manage_plan_url_en TEXT CHECK (${link('manage_plan_url_en')}),
  manage_plan_url_fr TEXT CHECK (${link('manage_plan_url_fr')}),
  billed_via TEXT CHECK (billed_via IN ('direct', 'app_store', 'google_play', 'mixed')),
  android_package TEXT CHECK (${short('android_package')}),
  usage_measurable TEXT NOT NULL
    CHECK (usage_measurable IN ('phone_primary', 'partial', 'not_measurable')),
  regions TEXT NOT NULL CHECK (${json('regions', 'array', 200)}),
  fetched_at TEXT NOT NULL CHECK (${instant('fetched_at')})
) STRICT;

CREATE TABLE catalog_plans (
  id TEXT PRIMARY KEY NOT NULL CHECK (${short('id')}),
  service_id TEXT NOT NULL REFERENCES catalog_services (id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (${short('name')}),
  region TEXT NOT NULL CHECK (region IN ('CA', 'US')),
  currency TEXT NOT NULL CHECK (currency IN ('CAD', 'USD')),
  amount_cents INTEGER NOT NULL CHECK (amount_cents BETWEEN 0 AND 2147483647),
  cycle TEXT NOT NULL CHECK (cycle IN ('monthly', 'yearly')),
  tier_rank INTEGER NOT NULL,
  features TEXT NOT NULL DEFAULT '{}' CHECK (${json('features', 'object', 8192)}),
  bundle_includes TEXT NOT NULL DEFAULT '[]' CHECK (${json('bundle_includes', 'array', 8192)}),
  price_excludes_tax INTEGER NOT NULL DEFAULT 1 CHECK (price_excludes_tax IN (0, 1)),
  source_url TEXT CHECK (${link('source_url')}),
  last_verified_at TEXT NOT NULL CHECK (last_verified_at IS date(last_verified_at)),
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  fetched_at TEXT NOT NULL CHECK (${instant('fetched_at')})
) STRICT;
CREATE INDEX catalog_plans_service_idx ON catalog_plans (service_id);
`;

export const MIGRATIONS: readonly string[] = [V1, V2];

/** Applies the pending migrations, each in its own transaction together with its user_version bump. */
export function migrate(db: SQLiteDatabase, migrations: readonly string[] = MIGRATIONS) {
  const current =
    db.getFirstSync<{ user_version: number }>('PRAGMA user_version')?.user_version ?? 0;
  if (current > migrations.length) {
    throw new Error(
      `Local database is at version ${current}, written by a newer app version (this one knows ${migrations.length}).`,
    );
  }
  migrations.slice(current).forEach((sql, i) => {
    db.withTransactionSync(() => {
      db.execSync(sql);
      db.execSync(`PRAGMA user_version = ${current + i + 1}`);
    });
  });
}
