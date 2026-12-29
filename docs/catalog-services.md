# Service catalog

The list itself lives only in [`supabase/seed.sql`](../supabase/seed.sql): 165 services for Canada and the US in 31
categories, checked online on 2026-12-27. This page covers how to fill it and what is still open. Don't copy the list
here.

## Filling prices and links (owner)
Prices and cancel links are empty on purpose. Take each one from the provider's own page, never from memory.

1. **Cancel and manage links:** add a row under "Service details" (the comment there shows an example). Links are
   https only, in English and French. Cancel steps are pairs of `en` and `fr` text.
2. **Prices:** fill the template rows under "Plans" (top 40 services, one row per region). Copy a row for each extra
   plan or billing cycle. A row loads only with its price, source page and check date all filled in.
3. Write prices in cents, before tax: 9.99 is `999`. The seed stops on `9.99` and on a check date that is before 2020
   or in the future.
4. Check it: `npx supabase db reset --local` (erases the local database), then `npm run db:test`.
5. The first three tests in `supabase/tests/database/catalog-seed-rules.test.sql` fail by design once real data exists:
   they check that the seed has no links, no usage settings and no plans. Update them in the same PR, or CI fails.

A service's id never changes once the app has shipped, because subscriptions point at it. Deleting a row from the file
doesn't delete it from a database.

## Putting it on staging
`npx supabase db push --include-seed` records that the file changed but does **not** apply the changes (tested
2026-12-27). Apply `seed.sql` with psql instead, with the owner's OK and the owner typing the database password.
Use the same flags as CI, so an error changes nothing: `psql -v ON_ERROR_STOP=1 --single-transaction -f supabase/seed.sql`
plus staging's connection details.

Look for these on staging first (read-only):

- categories outside the 31, or names that differ only in upper and lower case: the category migration refuses to run;
- the six old ids, which the seed won't remove: `club-illico`, `kindle-unlimited`, `nest-aware`, `fitbit-premium`,
  `roblox-premium`, `pc-insiders`. Delete one only when no subscription points at it;
- edits made directly on staging: the seed overwrites them.

## Still to confirm
| Service | Question |
|---|---|
| Prime Video | Is it sold without Prime in Canada, and at what price? |
| The Washington Post, Bloomberg | Can you subscribe directly from Canada? |
| Google Home Premium | Is it sold in Canada? |
| HBO Max, Paramount+ | They plan to merge in early 2027: recheck both then |

About 40 well-known services were not rechecked one by one. No rename or shutdown news was found for them.

## Included in another service
The app must not count these twice or suggest a swap between them.

| Service | Includes |
|---|---|
| Amazon Prime | Prime Video |
| YouTube Premium | YouTube Music |
| NYT All Access | The Athletic |
| Xbox Game Pass Ultimate, PC Game Pass | EA Play |
| Walmart+ (Canada) | Crave Standard With Ads |
| Apple One | TV, Music, Arcade, iCloud+; Premier adds Fitness+ and News+ |
| Microsoft 365 | OneDrive storage |
| Some Creative Cloud plans | Adobe Acrobat |
| Some Disney+ bundles | Hulu |
