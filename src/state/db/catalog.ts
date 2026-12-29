// Service catalog cache: read from the server's public catalog (the anon role may read it, so this works signed
// out), stored in catalog_services / catalog_plans, refreshed at launch once it is 7 days old.
// Never throws and never logs: a failure keeps the old cache and the app starts as usual.
import type { SupabaseClient } from '@supabase/supabase-js';
import { and, asc, eq, max, notInArray, TransactionRollbackError } from 'drizzle-orm';

import { isCatalogStale } from '@/domain/catalog';
import type { Database } from '@/types/db';

import { supabase } from '../supabase';
import { getLocalDb, type LocalDb } from './client';
import { catalogPlans, catalogServices } from './schema';

type Client = SupabaseClient<Database>;
type ServerService = Database['public']['Tables']['services_catalog']['Row'];
type ServerPlan = Database['public']['Tables']['service_plans']['Row'];

const SERVICE_COLS =
  'id, name, category, logo_url, cancel_url_en, cancel_url_fr, cancel_steps, manage_plan_url_en, manage_plan_url_fr, billed_via, android_package, usage_measurable, regions';
const PLAN_COLS =
  'id, service_id, name, region, currency, amount_cents, cycle, tier_rank, features, bundle_includes, price_excludes_tax, source_url, last_verified_at, active';

export type CatalogRefresh = {
  /**
   * fresh: the cache is under 7 days old, nothing fetched. no-server: no Supabase project configured.
   * refreshed: the server catalog was written (some rows may be skipped). failed: the old cache is kept
   * unchanged (offline, a server error, a cut-off list, no services, no plans while plans are cached, every
   * service row skipped, a write error).
   */
  status: 'fresh' | 'no-server' | 'failed' | 'refreshed';
  /** Server rows that failed the local checks and were not written. */
  skipped: number;
};

// drizzle's boolean mode turns any truthy value into 1, so anything but a real boolean fails the row here.
const bool = (v: unknown) => {
  if (typeof v !== 'boolean') throw new TypeError('not a boolean');
  return v;
};

const toService = (r: ServerService, fetchedAt: string): typeof catalogServices.$inferInsert => ({
  id: r.id,
  name: r.name,
  category: r.category,
  logoUrl: r.logo_url,
  cancelUrlEn: r.cancel_url_en,
  cancelUrlFr: r.cancel_url_fr,
  cancelSteps: r.cancel_steps,
  managePlanUrlEn: r.manage_plan_url_en,
  managePlanUrlFr: r.manage_plan_url_fr,
  billedVia: r.billed_via,
  androidPackage: r.android_package,
  usageMeasurable: r.usage_measurable,
  regions: r.regions,
  fetchedAt,
});

const toPlan = (r: ServerPlan, fetchedAt: string): typeof catalogPlans.$inferInsert => ({
  id: r.id,
  serviceId: r.service_id,
  name: r.name,
  region: r.region as 'CA' | 'US',
  currency: r.currency as 'CAD' | 'USD',
  amountCents: r.amount_cents,
  cycle: r.cycle as 'monthly' | 'yearly',
  tierRank: r.tier_rank,
  features: r.features as Record<string, unknown>,
  bundleIncludes: r.bundle_includes,
  priceExcludesTax: bool(r.price_excludes_tax),
  sourceUrl: r.source_url,
  lastVerifiedAt: r.last_verified_at,
  active: bool(r.active),
  fetchedAt,
});

/** When the cache was last refreshed (the newest fetched_at), or null when it is empty. */
export const catalogFetchedAt = (db: LocalDb): string | null =>
  db
    .select({ at: max(catalogServices.fetchedAt) })
    .from(catalogServices)
    .get()?.at ?? null;

/** The cached services with only what search needs, by name. */
export const listCatalogServices = (db: LocalDb) =>
  db
    .select({
      id: catalogServices.id,
      name: catalogServices.name,
      category: catalogServices.category,
      regions: catalogServices.regions,
    })
    .from(catalogServices)
    .orderBy(asc(catalogServices.name))
    .all();

/** Active plans of a service in a region, lowest tier first. Often empty: most services have no plans yet. */
export const listServicePlans = (db: LocalDb, serviceId: string, region: 'CA' | 'US') =>
  db
    .select()
    .from(catalogPlans)
    .where(
      and(
        eq(catalogPlans.serviceId, serviceId),
        eq(catalogPlans.region, region),
        eq(catalogPlans.active, true),
      ),
    )
    .orderBy(asc(catalogPlans.tierRank), asc(catalogPlans.cycle), asc(catalogPlans.id))
    .all();

/**
 * Writes a complete server catalog in one transaction: upserts every row, then removes the rows the server no
 * longer lists. A row that fails the local checks (or whose service is missing) is skipped and counted; its
 * previous cached version, if any, stays as it was, since the server still lists it. When every service row is
 * skipped, nothing is written ('failed', with the services skipped).
 */
function replaceCatalog(
  db: LocalDb,
  services: readonly ServerService[],
  plans: readonly ServerPlan[],
  now: Date,
): CatalogRefresh {
  const at = now.toISOString();
  let skipped = 0;
  try {
    db.transaction((tx) => {
      // Each row in its own savepoint: a failed row rolls back alone, the rest of the refresh goes on.
      const write = (insert: (sp: typeof tx) => void) => {
        try {
          tx.transaction(insert);
        } catch {
          skipped++;
        }
      };
      services.forEach((r) =>
        write((sp) => {
          const row = toService(r, at);
          sp.insert(catalogServices)
            .values(row)
            .onConflictDoUpdate({ target: catalogServices.id, set: row })
            .run();
        }),
      );
      if (skipped === services.length) tx.rollback();
      plans.forEach((r) =>
        write((sp) => {
          const row = toPlan(r, at);
          sp.insert(catalogPlans)
            .values(row)
            .onConflictDoUpdate({ target: catalogPlans.id, set: row })
            .run();
        }),
      );
      const planIds = plans.map((p) => p.id);
      const serviceIds = services.map((s) => s.id);
      tx.delete(catalogPlans).where(notInArray(catalogPlans.id, planIds)).run();
      // Cascades to the plans of a removed service.
      tx.delete(catalogServices).where(notInArray(catalogServices.id, serviceIds)).run();
    });
  } catch (e) {
    if (e instanceof TransactionRollbackError) return { status: 'failed', skipped };
    throw e;
  }
  return { status: 'refreshed', skipped };
}

/** One refresh attempt when the cache is stale. Keeps the old cache on any error, offline or not. */
export async function refreshCatalogIfStale(
  db: LocalDb,
  client: Client | null,
  now: Date,
): Promise<CatalogRefresh> {
  try {
    if (!isCatalogStale(catalogFetchedAt(db), now)) return { status: 'fresh', skipped: 0 };
    if (!client) return { status: 'no-server', skipped: 0 };
    const [s, p] = await Promise.all([
      client.from('services_catalog').select(SERVICE_COLS, { count: 'exact' }),
      client.from('service_plans').select(PLAN_COLS, { count: 'exact' }),
    ]);
    // An empty list (e.g. a read policy gone: RLS then returns no rows, not an error) or a list cut at the
    // server's max_rows must not delete the cache. Empty plans are fine while no plan is cached (S2-4 seeds
    // services first, plans only once their prices are verified). shortcut: no paging, add .range() past 1000 rows.
    if (
      s.error ||
      p.error ||
      !s.data?.length ||
      !p.data ||
      (!p.data.length && db.select({ id: catalogPlans.id }).from(catalogPlans).limit(1).get()) ||
      s.count !== s.data.length ||
      p.count !== p.data.length
    )
      return { status: 'failed', skipped: 0 };
    return replaceCatalog(db, s.data, p.data, now);
  } catch {
    return { status: 'failed', skipped: 0 };
  }
}

let launch: Promise<CatalogRefresh> | undefined;

/** Call at app start (root layout). At most one attempt per launch, even if the layout mounts twice. */
export function refreshCatalogAtLaunch(): Promise<CatalogRefresh> {
  launch ??= Promise.resolve()
    .then(() => refreshCatalogIfStale(getLocalDb(), supabase, new Date()))
    .catch((): CatalogRefresh => ({ status: 'failed', skipped: 0 }));
  return launch;
}
