// Typed access to local subscriptions. Every write and its sync_queue entry commit in one transaction.
// `now` is injectable for tests. Errors are SQLite constraint messages (no row values); never log the rows.
import { and, asc, eq, isNull, sql } from 'drizzle-orm';
import { randomUUID } from 'expo-crypto';

import type { LocalDb } from './client';
import { subscriptions, syncQueue } from './schema';

export type Subscription = typeof subscriptions.$inferSelect;
// No ownerId: only S2-8's approved "add these subscriptions to this account?" step may set or clear it.
export type SubscriptionInput = Omit<
  typeof subscriptions.$inferInsert,
  'id' | 'createdAt' | 'updatedAt' | 'deletedAt' | 'ownerId'
>;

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
      // ownerId is forced too: a wider object can still carry it past the type.
      .values({
        ...input,
        id: randomUUID(),
        createdAt: at,
        updatedAt: at,
        deletedAt: null,
        ownerId: null,
      })
      .returning()
      .get();
    enqueue(tx, row.id, 'upsert', at);
    return row;
  });
}

/**
 * Returns undefined when the row is missing or soft-deleted. A changed next_renewal also sets billing_anchor to
 * the new date (owner rule); pass billingAnchor only to set the anchor on purpose (it then wins).
 */
export function updateSubscription(
  db: LocalDb,
  id: string,
  patch: Partial<SubscriptionInput>,
  now = new Date(),
): Subscription | undefined {
  const at = now.toISOString();
  const billingAnchor =
    patch.billingAnchor ??
    (patch.nextRenewal
      ? sql<string>`CASE WHEN ${subscriptions.nextRenewal} = ${patch.nextRenewal} THEN ${subscriptions.billingAnchor} ELSE ${patch.nextRenewal} END`
      : undefined);
  return db.transaction((tx) => {
    const row = tx
      .update(subscriptions)
      .set({ ...patch, billingAnchor, updatedAt: at, ownerId: undefined }) // undefined = column untouched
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

/** Rows that are not soft-deleted (active, paused and cancelled), soonest renewal first, then by id. */
export const listSubscriptions = (db: LocalDb): Subscription[] =>
  db
    .select()
    .from(subscriptions)
    .where(isNull(subscriptions.deletedAt))
    .orderBy(asc(subscriptions.nextRenewal), asc(subscriptions.id))
    .all();
