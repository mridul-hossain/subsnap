// drizzle types for the local tables. The DDL and CHECKs live in ./migrations; keep both in step.
// `.default()` must match the SQL default: drizzle sends it on insert instead of relying on the column default.
import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

import type { Cycle, PlainDate, SubscriptionStatus, UsageStatus } from '@/domain/billing';
import type { Currency } from '@/domain/money';

export const subscriptions = sqliteTable('subscriptions', {
  id: text('id').primaryKey(),
  serviceId: text('service_id'),
  planId: text('plan_id'),
  customName: text('custom_name'),
  amountCents: integer('amount_cents').notNull(),
  currency: text('currency').$type<Currency>().notNull(),
  cycle: text('cycle').$type<Cycle>().notNull(),
  cycleDays: integer('cycle_days'),
  billingAnchor: text('billing_anchor').$type<PlainDate>().notNull(),
  nextRenewal: text('next_renewal').$type<PlainDate>().notNull(),
  isTrial: integer('is_trial', { mode: 'boolean' }).notNull().default(false),
  trialEnds: text('trial_ends').$type<PlainDate>(),
  status: text('status').$type<SubscriptionStatus>().notNull().default('active'),
  usageStatus: text('usage_status').$type<UsageStatus>().notNull().default('unknown'),
  valueRating: integer('value_rating'),
  needs: text('needs', { mode: 'json' }).$type<Record<string, unknown>>(),
  essential: integer('essential', { mode: 'boolean' }).notNull().default(false),
  includedVia: text('included_via').$type<'bundle' | 'phone_plan' | 'credit_card' | 'other'>(),
  reminderDays: text('reminder_days', { mode: 'json' }).$type<number[]>().notNull().default([3]),
  source: text('source').$type<'manual' | 'ocr' | 'csv'>().notNull().default('manual'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
  deletedAt: text('deleted_at'),
  ownerId: text('owner_id'), // Supabase auth user id; null = created signed out. Not synced yet (S2-8).
});

export const catalogServices = sqliteTable('catalog_services', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  category: text('category').notNull(),
  logoUrl: text('logo_url'),
  cancelUrlEn: text('cancel_url_en'),
  cancelUrlFr: text('cancel_url_fr'),
  cancelSteps: text('cancel_steps', { mode: 'json' }),
  managePlanUrlEn: text('manage_plan_url_en'),
  managePlanUrlFr: text('manage_plan_url_fr'),
  billedVia: text('billed_via'),
  androidPackage: text('android_package'),
  usageMeasurable: text('usage_measurable').notNull(),
  regions: text('regions', { mode: 'json' }).$type<string[]>().notNull(),
  fetchedAt: text('fetched_at').notNull(),
});

export const catalogPlans = sqliteTable('catalog_plans', {
  id: text('id').primaryKey(),
  serviceId: text('service_id')
    .notNull()
    .references(() => catalogServices.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  region: text('region').$type<'CA' | 'US'>().notNull(),
  currency: text('currency').$type<Currency>().notNull(),
  amountCents: integer('amount_cents').notNull(),
  cycle: text('cycle').$type<'monthly' | 'yearly'>().notNull(),
  tierRank: integer('tier_rank').notNull(),
  features: text('features', { mode: 'json' })
    .$type<Record<string, unknown>>()
    .notNull()
    .default({}),
  bundleIncludes: text('bundle_includes', { mode: 'json' }).$type<string[]>().notNull().default([]),
  priceExcludesTax: integer('price_excludes_tax', { mode: 'boolean' }).notNull().default(true),
  sourceUrl: text('source_url'),
  lastVerifiedAt: text('last_verified_at').$type<PlainDate>().notNull(),
  active: integer('active', { mode: 'boolean' }).notNull().default(true),
  fetchedAt: text('fetched_at').notNull(),
});

export const syncQueue = sqliteTable('sync_queue', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  entity: text('entity').$type<'subscriptions'>().notNull(),
  rowId: text('row_id').notNull(),
  op: text('op').$type<'upsert' | 'delete'>().notNull(),
  queuedAt: text('queued_at').notNull(),
});
