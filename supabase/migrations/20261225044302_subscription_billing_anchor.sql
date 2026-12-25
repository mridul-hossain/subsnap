-- Billing anchor: the date the billing schedule counts from (e.g. a Jan 31 start keeps renewing on month ends).
-- next_renewal stays the computed next charge date that the server reminder job reads; the device rolls it forward
-- from the anchor, which never moves, so the anchor can never be later than next_renewal.
-- Privileges are table-level (init migration), so authenticated already covers the new column.
alter table public.subscriptions add column billing_anchor date;
update public.subscriptions set billing_anchor = next_renewal where billing_anchor is null;
alter table public.subscriptions alter column billing_anchor set not null;
alter table public.subscriptions add constraint subscriptions_billing_anchor_check
  check (billing_anchor <= next_renewal);
