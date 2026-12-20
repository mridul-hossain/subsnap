# ADR-002: Supabase (Postgres + RLS) over Firebase

- Status: Accepted
- Date: 2026-12-19

## Context
Need managed auth, backups and SQL reporting for one developer.

## Decision
Supabase: Postgres with row-level security, Auth, Edge Functions, pg_cron.

## Alternatives
Firebase (NoSQL makes reporting awkward); custom Node + Postgres (run auth/backups alone).

## Consequences
Portable SQL, RLS must be tested on every table (pgTAP); Pro plan US$25/month at launch.

## Revisit trigger
Supabase reliability or pricing problems, or Canada-region needs unmet.
