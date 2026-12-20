---
name: migration
description: Create a Supabase migration with RLS, a pgTAP test and regenerated types
---
1. `npx supabase migration new <name>`; write forward-only SQL.
2. Every new user table: `alter table ... enable row level security;` plus owner-only policies using auth.uid().
   Catalog-style tables: public select only, no insert/update/delete policies.
   Grant privileges explicitly (`grant select, insert, update, delete on ... to authenticated`): default privileges
   give anon/authenticated nothing, so a table without grants is unreachable from the app.
3. Add or extend a pgTAP test in supabase/tests/ proving user A cannot select, insert, update or delete user B's rows.
4. `npm run db:start` (Docker), `npx supabase db reset` (local only), `npm run db:test`, `npm run db:lint`.
5. `npm run db:types` to regenerate src/types/db.ts. Never touch the linked remote project without asking.
