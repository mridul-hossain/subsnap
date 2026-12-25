// Typed access to local subscriptions. Every write and its sync_queue entry commit in one transaction.
// `now` is injectable for tests. Errors are SQLite constraint messages (no row values); never log the rows.
import { and, asc, eq, isNull, sql } from 'drizzle-orm';
import { randomUUID } from 'expo-crypto';

import type { LocalDb } from './client';
import { subscriptions, syncQueue } from './schema';

export type Subscription = typeof subscriptions.$inferSelect;
export type SubscriptionInput = Omit<
  typeof subscriptions.$inferInsert,
  'id' | 'createdAt' | 'updatedAt' | 'deletedAt'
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
      .values({ ...input, id: randomUUID(), createdAt: at, updatedAt: at, deletedAt: null })
      .returning()
      .get();
    enqueue(tx, row.id, 'upsert', at);
    return row;
  });
}

/** Returns undefined when the row is missing or soft-deleted. */
export function updateSubscription(
  db: LocalDb,
  id: string,
  patch: Partial<SubscriptionInput>,
  now = new Date(),
): Subscription | undefined {
  const at = now.toISOString();
  // Moving the renewal before the anchor moves the anchor with it (CHECK billing_anchor <= next_renewal).
  const billingAnchor =
    patch.billingAnchor ??
    (patch.nextRenewal
      ? sql<string>`min(${subscriptions.billingAnchor}, ${patch.nextRenewal})`
      : undefined);
  return db.transaction((tx) => {
    const row = tx
      .update(subscriptions)
      .set({ ...patch, billingAnchor, updatedAt: at })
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

/** Rows that are not soft-deleted (any status), soonest renewal first. */
export const listActiveSubscriptions = (db: LocalDb): Subscription[] =>
  db
    .select()
    .from(subscriptions)
    .where(isNull(subscriptions.deletedAt))
    .orderBy(asc(subscriptions.nextRenewal))
    .all();
