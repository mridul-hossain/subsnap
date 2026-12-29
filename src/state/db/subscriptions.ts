// Typed access to local subscriptions. Every write and its sync_queue entry commit in one transaction.
// `now` is injectable for tests. Errors are SQLite constraint messages (no row values); never log the rows.
import { and, asc, eq, isNull, sql } from 'drizzle-orm';
import { randomUUID } from 'expo-crypto';

import type { LocalDb } from './client';
import { subscriptions, syncQueue } from './schema';

export type Subscription = typeof subscriptions.$inferSelect;

// The only columns callers may write; create and update copy just these, so a wider object cannot touch the rest.
// Not here: id, createdAt, updatedAt, deletedAt (set by this file) and ownerId (only S2-8's approved "add these
// subscriptions to this account?" step may set it). A new column stays read-only until it is added here.
const EDITABLE = [
  'serviceId',
  'planId',
  'customName',
  'amountCents',
  'currency',
  'cycle',
  'cycleDays',
  'billingAnchor',
  'nextRenewal',
  'isTrial',
  'trialEnds',
  'status',
  'usageStatus',
  'valueRating',
  'needs',
  'essential',
  'includedVia',
  'reminderDays',
  'source',
] as const satisfies readonly (keyof typeof subscriptions.$inferInsert)[];

export type SubscriptionInput = Pick<typeof subscriptions.$inferInsert, (typeof EDITABLE)[number]>;

// undefined keys are dropped: drizzle would skip them anyway (insert uses the default, update leaves the column).
const editable = <T extends Partial<SubscriptionInput>>(input: T): T =>
  Object.fromEntries(EDITABLE.filter((k) => input[k] !== undefined).map((k) => [k, input[k]])) as T;

type Tx = Parameters<Parameters<LocalDb['transaction']>[0]>[0];

const enqueue = (tx: Tx, rowId: string, op: 'upsert' | 'delete', queuedAt: string) =>
  tx.insert(syncQueue).values({ entity: 'subscriptions', rowId, op, queuedAt }).run();

const live = (id: string) => and(eq(subscriptions.id, id), isNull(subscriptions.deletedAt));

export function createSubscription(
  db: LocalDb,
  input: SubscriptionInput,
  now = new Date(),
): Subscription {
  const at = now.toISOString();
  return db.transaction((tx) => {
    const row = tx
      .insert(subscriptions)
      .values({
        ...editable(input),
        id: randomUUID(),
        createdAt: at,
        updatedAt: at,
        deletedAt: null,
      })
      .returning()
      .get();
    enqueue(tx, row.id, 'upsert', at);
    return row;
  });
}

/**
 * Returns undefined when the row is missing or soft-deleted. A changed next_renewal or cycle also sets billing_anchor
 * to the resulting next_renewal, so later renewals count from the date the user sees; resending the same values does
 * not. A changed cycle_days counts only when the resulting cycle is 'custom' (other cycles ignore it). Pass
 * billingAnchor only to set the anchor on purpose (it then wins).
 */
export function updateSubscription(
  db: LocalDb,
  id: string,
  patch: Partial<SubscriptionInput>,
  now = new Date(),
): Subscription | undefined {
  const at = now.toISOString();
  // Column references are the stored values. IS compares null-safely.
  const renewal = patch.nextRenewal ?? subscriptions.nextRenewal;
  const cycle = patch.cycle ?? subscriptions.cycle;
  const days = patch.cycleDays === undefined ? subscriptions.cycleDays : patch.cycleDays;
  const billingAnchor =
    patch.billingAnchor ??
    sql<string>`CASE WHEN ${subscriptions.nextRenewal} = ${renewal} AND ${subscriptions.cycle} = ${cycle} AND (${cycle} <> 'custom' OR ${subscriptions.cycleDays} IS ${days}) THEN ${subscriptions.billingAnchor} ELSE ${renewal} END`;
  return db.transaction((tx) => {
    const row = tx
      .update(subscriptions)
      .set({ ...editable(patch), billingAnchor, updatedAt: at })
      .where(live(id))
      .returning()
      .get();
    if (row) enqueue(tx, id, 'upsert', at);
    return row;
  });
}

/** Sets deleted_at (the row stays for sync). Returns false when it is missing or already deleted. */
export function softDeleteSubscription(db: LocalDb, id: string, now = new Date()): boolean {
  const at = now.toISOString();
  return db.transaction((tx) => {
    const { changes } = tx
      .update(subscriptions)
      .set({ deletedAt: at, updatedAt: at })
      .where(live(id))
      .run();
    if (changes > 0) enqueue(tx, id, 'delete', at);
    return changes > 0;
  });
}

/** The row, or undefined when it is missing or soft-deleted. */
export const getSubscription = (db: LocalDb, id: string): Subscription | undefined =>
  db.select().from(subscriptions).where(live(id)).get();

/** Rows that are not soft-deleted (active, paused and cancelled), soonest renewal first, then by id. */
export const listSubscriptions = (db: LocalDb): Subscription[] =>
  db
    .select()
    .from(subscriptions)
    .where(isNull(subscriptions.deletedAt))
    .orderBy(asc(subscriptions.nextRenewal), asc(subscriptions.id))
    .all();
