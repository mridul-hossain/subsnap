-- SubSnap catalog seed (S2-4). The owner edits this file; it is the only source of the catalog.
-- Edit the catalog here only: a direct edit on staging or production is overwritten by the next seed run.
-- Loaded by `npx supabase db reset` (local) and safe to run again: every insert is an upsert on id, so an edit here
-- (name, category, regions, links, prices) replaces the row's values. Removing a row here does NOT delete it from
-- the database (subscriptions may point at it): delete it by hand. Plain SQL only: the CLI seed runner sends the file
-- as one batch, so psql commands such as \copy fail.
--
-- 1. Services: one row per service. Fill id, name, category, regions only.
--    id       lower-case kebab slug, never changed once shipped (subscriptions reference it), e.g. 'disney-plus'
--    name     official brand name as the provider writes it
--    category one of: streaming-video, sports, live-tv, music, radio, audiobooks, books, news, cloud-storage,
--             ai-assistant, productivity, design, finance, vpn, password-manager, antivirus, home-security,
--             gaming, health-fitness, gym, wellness, food-delivery, groceries, meal-kits, shopping, education,
--             telecom, utilities, dating, bundle, other (a CHECK in the schema enforces it). Categories group
--             services by kind; not every category holds substitutes, so the "rotate" suggestion uses an
--             allow-list of categories (engine sprint)
--    regions  '{CA,US}', '{CA}' or '{US}': where the provider sells it. "-- check:" = open question,
--             "-- note:" = a fact (bundles, renames) for the owner and the engine.
-- 2. Service details: add a row once you have checked the provider's own pages (never guess a link).
--    Links are https only; cancel_steps is a JSON array of {"en": "...", "fr": "..."} steps;
--    billed_via: direct | app_store | google_play | mixed; usage_measurable: phone_primary | partial | not_measurable.
-- 3. Plans: one row per service x region x plan x cycle. A row loads only once amount_cents, source_url and
--    last_verified_at are filled from the provider's page; a row with only some of them fails the seed on purpose.
--    id '<service>-<plan>-<region>-<cycle>' e.g. 'netflix-standard-ca-monthly'; currency CAD | USD (what the
--    provider charges in that region); cycle monthly | yearly; tier_rank 1 = cheapest tier of the service;
--    amount_cents before tax in integer cents: 9.99 is 999 (a decimal or a negative stops the seed);
--    last_verified_at 'YYYY-MM-DD', from 2020-01-01 to today (older than 90 days shows "about");
--    features JSON, e.g. '{"seats": 2, "max_quality": "hd", "ads": false}';
--    bundle_includes service ids, e.g. '{disney-plus,hulu}'. Copy the template row for each plan.

insert into public.services_catalog (id, name, category, regions) values
  -- streaming-video
  ('netflix', 'Netflix', 'streaming-video', '{CA,US}'),
  ('disney-plus', 'Disney+', 'streaming-video', '{CA,US}'),
  ('prime-video', 'Prime Video', 'streaming-video', '{CA,US}'), -- check: standalone CA price; note: in amazon-prime
  ('crave', 'Crave', 'streaming-video', '{CA}'),
  ('apple-tv', 'Apple TV', 'streaming-video', '{CA,US}'),
  ('hbo-max', 'HBO Max', 'streaming-video', '{US}'), -- note: plans to merge with Paramount+ in early 2027
  ('paramount-plus', 'Paramount+', 'streaming-video', '{CA,US}'), -- note: plans to merge with HBO Max in early 2027
  ('peacock', 'Peacock', 'streaming-video', '{US}'),
  ('hulu', 'Hulu', 'streaming-video', '{US}'), -- note: also in Disney+ bundles
  ('youtube-premium', 'YouTube Premium', 'streaming-video', '{CA,US}'), -- note: includes youtube-music
  ('cbc-gem', 'CBC Gem', 'streaming-video', '{CA}'),
  ('ici-tou-tv', 'ICI TOU.TV', 'streaming-video', '{CA}'),
  ('illico-plus', 'illico+', 'streaming-video', '{CA}'),
  ('britbox', 'BritBox', 'streaming-video', '{CA,US}'),
  ('acorn-tv', 'Acorn TV', 'streaming-video', '{CA,US}'),
  ('starz', 'STARZ', 'streaming-video', '{US}'),
  ('amc-plus', 'AMC+', 'streaming-video', '{CA,US}'),
  ('shudder', 'Shudder', 'streaming-video', '{CA,US}'),
  ('crunchyroll', 'Crunchyroll', 'streaming-video', '{CA,US}'),
  ('mubi', 'MUBI', 'streaming-video', '{CA,US}'),
  ('criterion-channel', 'The Criterion Channel', 'streaming-video', '{CA,US}'),
  -- sports
  ('espn', 'ESPN', 'sports', '{US}'), -- note: plans are ESPN Select and ESPN Unlimited
  ('dazn', 'DAZN', 'sports', '{CA,US}'),
  ('tsn-plus', 'TSN+', 'sports', '{CA}'),
  ('sportsnet-plus', 'Sportsnet+', 'sports', '{CA}'),
  ('nba-league-pass', 'NBA League Pass', 'sports', '{CA,US}'),
  ('mlb-tv', 'MLB.TV', 'sports', '{CA,US}'),
  ('nfl-plus', 'NFL+', 'sports', '{US}'),
  -- live-tv
  ('youtube-tv', 'YouTube TV', 'live-tv', '{US}'),
  ('sling-tv', 'Sling TV', 'live-tv', '{US}'),
  ('fubo', 'Fubo', 'live-tv', '{CA,US}'),
  ('hulu-live-tv', 'Hulu + Live TV', 'live-tv', '{US}'),
  ('fox-one', 'Fox One', 'live-tv', '{US}'),
  ('directv', 'DIRECTV', 'live-tv', '{US}'),
  ('philo', 'Philo', 'live-tv', '{US}'),
  -- music
  ('spotify', 'Spotify', 'music', '{CA,US}'),
  ('apple-music', 'Apple Music', 'music', '{CA,US}'),
  ('youtube-music', 'YouTube Music', 'music', '{CA,US}'),
  ('amazon-music-unlimited', 'Amazon Music Unlimited', 'music', '{CA,US}'),
  ('tidal', 'TIDAL', 'music', '{CA,US}'),
  ('deezer', 'Deezer', 'music', '{CA,US}'),
  ('pandora', 'Pandora', 'music', '{US}'),
  ('soundcloud', 'SoundCloud', 'music', '{CA,US}'),
  -- radio
  ('siriusxm', 'SiriusXM', 'radio', '{CA,US}'),
  -- audiobooks
  ('audible', 'Audible', 'audiobooks', '{CA,US}'),
  ('libro-fm', 'Libro.fm', 'audiobooks', '{CA,US}'),
  -- books
  ('kindle-plus', 'Kindle+', 'books', '{CA,US}'),
  ('kobo-plus', 'Kobo Plus', 'books', '{CA,US}'),
  ('everand', 'Everand', 'books', '{CA,US}'),
  -- news
  ('new-york-times', 'The New York Times', 'news', '{CA,US}'),
  ('the-athletic', 'The Athletic', 'news', '{CA,US}'), -- note: included in NYT All Access
  ('washington-post', 'The Washington Post', 'news', '{CA,US}'), -- check: direct CA subscription unconfirmed
  ('wall-street-journal', 'The Wall Street Journal', 'news', '{CA,US}'),
  ('financial-times', 'Financial Times', 'news', '{CA,US}'),
  ('the-economist', 'The Economist', 'news', '{CA,US}'),
  ('the-new-yorker', 'The New Yorker', 'news', '{CA,US}'),
  ('the-atlantic', 'The Atlantic', 'news', '{CA,US}'),
  ('bloomberg', 'Bloomberg', 'news', '{CA,US}'), -- check: direct CA subscription unconfirmed
  ('globe-and-mail', 'The Globe and Mail', 'news', '{CA}'),
  ('toronto-star', 'Toronto Star', 'news', '{CA}'),
  ('national-post', 'National Post', 'news', '{CA}'),
  ('le-devoir', 'Le Devoir', 'news', '{CA}'),
  ('apple-news-plus', 'Apple News+', 'news', '{CA,US}'),
  -- cloud-storage
  ('icloud-plus', 'iCloud+', 'cloud-storage', '{CA,US}'),
  ('google-one', 'Google One', 'cloud-storage', '{CA,US}'),
  ('dropbox', 'Dropbox', 'cloud-storage', '{CA,US}'),
  ('backblaze', 'Backblaze', 'cloud-storage', '{CA,US}'),
  ('sync-com', 'Sync.com', 'cloud-storage', '{CA,US}'),
  -- ai-assistant
  ('chatgpt', 'ChatGPT', 'ai-assistant', '{CA,US}'),
  ('claude', 'Claude', 'ai-assistant', '{CA,US}'),
  -- productivity
  ('microsoft-365', 'Microsoft 365', 'productivity', '{CA,US}'), -- note: includes OneDrive storage
  ('adobe-acrobat', 'Adobe Acrobat', 'productivity', '{CA,US}'), -- note: included in some Creative Cloud plans
  ('notion', 'Notion', 'productivity', '{CA,US}'),
  ('grammarly', 'Grammarly', 'productivity', '{CA,US}'),
  -- design
  ('adobe-creative-cloud', 'Adobe Creative Cloud', 'design', '{CA,US}'),
  ('canva', 'Canva', 'design', '{CA,US}'),
  -- finance
  ('quickbooks', 'QuickBooks', 'finance', '{CA,US}'),
  ('ynab', 'YNAB', 'finance', '{CA,US}'),
  -- vpn
  ('nordvpn', 'NordVPN', 'vpn', '{CA,US}'),
  ('expressvpn', 'ExpressVPN', 'vpn', '{CA,US}'),
  ('proton', 'Proton', 'vpn', '{CA,US}'),
  -- password-manager
  ('1password', '1Password', 'password-manager', '{CA,US}'),
  ('lastpass', 'LastPass', 'password-manager', '{CA,US}'),
  ('bitwarden', 'Bitwarden', 'password-manager', '{CA,US}'),
  -- antivirus
  ('norton', 'Norton 360', 'antivirus', '{CA,US}'),
  ('mcafee', 'McAfee', 'antivirus', '{CA,US}'),
  -- home-security
  ('ring', 'Ring', 'home-security', '{CA,US}'), -- note: the plan is Ring Protect again
  ('google-home-premium', 'Google Home Premium', 'home-security', '{CA,US}'), -- check: CA
  ('simplisafe', 'SimpliSafe', 'home-security', '{US}'),
  ('telus-smarthome-security', 'TELUS SmartHome Security', 'home-security', '{CA}'),
  ('arlo-secure', 'Arlo Secure', 'home-security', '{CA,US}'),
  -- gaming
  ('xbox-game-pass', 'Xbox Game Pass', 'gaming', '{CA,US}'), -- note: Ultimate and PC Game Pass include ea-play
  ('playstation-plus', 'PlayStation Plus', 'gaming', '{CA,US}'),
  ('nintendo-switch-online', 'Nintendo Switch Online', 'gaming', '{CA,US}'),
  ('ea-play', 'EA Play', 'gaming', '{CA,US}'),
  ('ubisoft-plus', 'Ubisoft+', 'gaming', '{CA,US}'),
  ('apple-arcade', 'Apple Arcade', 'gaming', '{CA,US}'),
  ('google-play-pass', 'Google Play Pass', 'gaming', '{CA,US}'),
  ('geforce-now', 'GeForce NOW', 'gaming', '{CA,US}'),
  ('roblox-plus', 'Roblox Plus', 'gaming', '{CA,US}'),
  -- health-fitness
  ('peloton', 'Peloton', 'health-fitness', '{CA,US}'),
  ('strava', 'Strava', 'health-fitness', '{CA,US}'),
  ('apple-fitness-plus', 'Apple Fitness+', 'health-fitness', '{CA,US}'),
  ('google-health-premium', 'Google Health Premium', 'health-fitness', '{CA,US}'),
  ('myfitnesspal', 'MyFitnessPal', 'health-fitness', '{CA,US}'),
  ('noom', 'Noom', 'health-fitness', '{US}'),
  ('weightwatchers', 'WeightWatchers', 'health-fitness', '{CA,US}'),
  -- gym
  ('goodlife-fitness', 'GoodLife Fitness', 'gym', '{CA}'),
  ('planet-fitness', 'Planet Fitness', 'gym', '{CA,US}'),
  ('anytime-fitness', 'Anytime Fitness', 'gym', '{CA,US}'),
  -- wellness
  ('calm', 'Calm', 'wellness', '{CA,US}'),
  ('headspace', 'Headspace', 'wellness', '{CA,US}'),
  -- food-delivery
  ('uber-one', 'Uber One', 'food-delivery', '{CA,US}'),
  ('doordash-dashpass', 'DashPass', 'food-delivery', '{CA,US}'),
  ('skipthedishes', 'Skip+', 'food-delivery', '{CA}'),
  ('grubhub-plus', 'Grubhub+', 'food-delivery', '{US}'),
  -- groceries
  ('instacart-plus', 'Instacart+', 'groceries', '{CA,US}'),
  ('pc-express-pass', 'PC Express Pass', 'groceries', '{CA}'),
  -- meal-kits
  ('hellofresh', 'HelloFresh', 'meal-kits', '{CA,US}'),
  ('chefs-plate', 'Chefs Plate', 'meal-kits', '{CA}'),
  ('blue-apron', 'Blue Apron', 'meal-kits', '{US}'), -- note: no subscription since Aug 2025 (Autoship and Blue Apron+)
  ('factor', 'Factor', 'meal-kits', '{CA,US}'),
  -- shopping
  ('amazon-prime', 'Amazon Prime', 'shopping', '{CA,US}'), -- note: includes prime-video
  ('walmart-plus', 'Walmart+', 'shopping', '{CA,US}'), -- note: CA plan includes Crave Standard With Ads
  ('costco', 'Costco', 'shopping', '{CA,US}'),
  ('sams-club', 'Sam''s Club', 'shopping', '{US}'),
  ('target-circle-360', 'Target Circle 360', 'shopping', '{US}'),
  -- education
  ('duolingo', 'Duolingo', 'education', '{CA,US}'),
  ('babbel', 'Babbel', 'education', '{CA,US}'),
  ('rosetta-stone', 'Rosetta Stone', 'education', '{CA,US}'),
  ('masterclass', 'MasterClass', 'education', '{CA,US}'),
  ('coursera', 'Coursera Plus', 'education', '{CA,US}'),
  ('skillshare', 'Skillshare', 'education', '{CA,US}'),
  -- telecom
  ('rogers', 'Rogers', 'telecom', '{CA}'),
  ('bell', 'Bell', 'telecom', '{CA}'),
  ('telus', 'TELUS', 'telecom', '{CA}'),
  ('fido', 'Fido', 'telecom', '{CA}'),
  ('koodo', 'Koodo', 'telecom', '{CA}'),
  ('virgin-plus', 'Virgin Plus', 'telecom', '{CA}'),
  ('freedom-mobile', 'Freedom Mobile', 'telecom', '{CA}'),
  ('videotron', 'Vidéotron', 'telecom', '{CA}'),
  ('public-mobile', 'Public Mobile', 'telecom', '{CA}'),
  ('verizon', 'Verizon', 'telecom', '{US}'),
  ('att', 'AT&T', 'telecom', '{US}'),
  ('t-mobile', 'T-Mobile', 'telecom', '{US}'),
  ('xfinity', 'Xfinity', 'telecom', '{US}'),
  ('spectrum', 'Spectrum', 'telecom', '{US}'),
  ('visible', 'Visible', 'telecom', '{US}'),
  ('mint-mobile', 'Mint Mobile', 'telecom', '{US}'),
  ('google-fi', 'Google Fi Wireless', 'telecom', '{US}'),
  ('fizz', 'Fizz', 'telecom', '{CA}'),
  -- utilities (CA only: US utilities are too local for a shared catalog)
  ('hydro-one', 'Hydro One', 'utilities', '{CA}'),
  ('bc-hydro', 'BC Hydro', 'utilities', '{CA}'),
  ('hydro-quebec', 'Hydro-Québec', 'utilities', '{CA}'),
  -- dating
  ('tinder', 'Tinder', 'dating', '{CA,US}'),
  ('bumble', 'Bumble', 'dating', '{CA,US}'),
  ('hinge', 'Hinge', 'dating', '{CA,US}'),
  ('match', 'Match', 'dating', '{CA,US}'),
  -- bundle
  ('apple-one', 'Apple One', 'bundle', '{CA,US}'), -- note: TV, Music, Arcade, iCloud+; Premier adds Fitness+, News+
  -- other
  ('discord-nitro', 'Discord Nitro', 'other', '{CA,US}'),
  ('linkedin-premium', 'LinkedIn Premium', 'other', '{CA,US}'),
  ('x-premium', 'X Premium', 'other', '{CA,US}'),
  ('snapchat-plus', 'Snapchat+', 'other', '{CA,US}'),
  ('caa', 'CAA', 'other', '{CA}'),
  ('aaa', 'AAA', 'other', '{US}')
on conflict (id) do update set name = excluded.name, category = excluded.category, regions = excluded.regions;

-- Service details (owner): copy the commented example, one row per checked service. The first row only keeps the
-- list valid while it is empty (a null id matches nothing).
-- ('netflix', 'https://...', 'https://...', 'https://...', 'https://...', 'https://...',
--  '[{"en": "Open Account", "fr": "Ouvrez Compte"}]', 'mixed', 'com.netflix.mediaclient', 'partial'),
update public.services_catalog s set
  logo_url = d.logo_url, cancel_url_en = d.cancel_url_en, cancel_url_fr = d.cancel_url_fr,
  manage_plan_url_en = d.manage_plan_url_en, manage_plan_url_fr = d.manage_plan_url_fr,
  cancel_steps = d.cancel_steps::jsonb, billed_via = d.billed_via, android_package = d.android_package,
  usage_measurable = coalesce(d.usage_measurable, 'partial')
from (values
  (null, null, null, null, null, null, null, null, null, null)
) as d (id, logo_url, cancel_url_en, cancel_url_fr, manage_plan_url_en, manage_plan_url_fr, cancel_steps,
        billed_via, android_package, usage_measurable)
where s.id = d.id;

-- Plans (owner): template for the top 40 services, one row per region they sell in. Untouched rows are skipped.
insert into public.service_plans (id, service_id, region, currency, name, cycle, tier_rank, amount_cents,
  source_url, last_verified_at, features, bundle_includes, price_excludes_tax, active)
select id, service_id, region, currency, name, cycle, tier_rank::int,
  -- Casting the message to int/date stops the seed with it: Postgres would round 9.99 to 10, not refuse it.
  case when amount_cents is null then null
    -- A negative is left to the table's amount_cents >= 0 check.
    when amount_cents::numeric = trunc(amount_cents::numeric) then amount_cents::numeric::int
    else format('plan %s: amount_cents %s must be whole cents (9.99 is 999)', id, amount_cents)::int end,
  -- A missing source_url on a started row fails the table's https check instead of loading silently.
  coalesce(source_url, 'missing'),
  case when last_verified_at::date > current_date or last_verified_at::date < '2020-01-01'
    then format('plan %s: last_verified_at %s must be from 2020-01-01 to today', id, last_verified_at)::date
    else last_verified_at::date end,
  coalesce(features::jsonb, '{}'),
  coalesce(bundle_includes::text[], '{}'), coalesce(price_excludes_tax::boolean, true), coalesce(active::boolean, true)
from (values
  -- (id, service_id, region, currency, name, cycle, tier_rank, amount_cents, source_url, last_verified_at,
  --  features, bundle_includes, price_excludes_tax, active)
  (null, 'netflix', 'CA', null, null, null, null, null, null, null, null, null, null, null),
  (null, 'netflix', 'US', null, null, null, null, null, null, null, null, null, null, null),
  (null, 'disney-plus', 'CA', null, null, null, null, null, null, null, null, null, null, null),
  (null, 'disney-plus', 'US', null, null, null, null, null, null, null, null, null, null, null),
  (null, 'amazon-prime', 'CA', null, null, null, null, null, null, null, null, null, null, null),
  (null, 'amazon-prime', 'US', null, null, null, null, null, null, null, null, null, null, null),
  (null, 'crave', 'CA', null, null, null, null, null, null, null, null, null, null, null),
  (null, 'apple-tv', 'CA', null, null, null, null, null, null, null, null, null, null, null),
  (null, 'apple-tv', 'US', null, null, null, null, null, null, null, null, null, null, null),
  (null, 'hbo-max', 'US', null, null, null, null, null, null, null, null, null, null, null),
  (null, 'paramount-plus', 'CA', null, null, null, null, null, null, null, null, null, null, null),
  (null, 'paramount-plus', 'US', null, null, null, null, null, null, null, null, null, null, null),
  (null, 'peacock', 'US', null, null, null, null, null, null, null, null, null, null, null),
  (null, 'hulu', 'US', null, null, null, null, null, null, null, null, null, null, null),
  (null, 'youtube-premium', 'CA', null, null, null, null, null, null, null, null, null, null, null),
  (null, 'youtube-premium', 'US', null, null, null, null, null, null, null, null, null, null, null),
  (null, 'youtube-tv', 'US', null, null, null, null, null, null, null, null, null, null, null),
  (null, 'dazn', 'CA', null, null, null, null, null, null, null, null, null, null, null),
  (null, 'dazn', 'US', null, null, null, null, null, null, null, null, null, null, null),
  (null, 'spotify', 'CA', null, null, null, null, null, null, null, null, null, null, null),
  (null, 'spotify', 'US', null, null, null, null, null, null, null, null, null, null, null),
  (null, 'apple-music', 'CA', null, null, null, null, null, null, null, null, null, null, null),
  (null, 'apple-music', 'US', null, null, null, null, null, null, null, null, null, null, null),
  (null, 'amazon-music-unlimited', 'CA', null, null, null, null, null, null, null, null, null, null, null),
  (null, 'amazon-music-unlimited', 'US', null, null, null, null, null, null, null, null, null, null, null),
  (null, 'siriusxm', 'CA', null, null, null, null, null, null, null, null, null, null, null),
  (null, 'siriusxm', 'US', null, null, null, null, null, null, null, null, null, null, null),
  (null, 'audible', 'CA', null, null, null, null, null, null, null, null, null, null, null),
  (null, 'audible', 'US', null, null, null, null, null, null, null, null, null, null, null),
  (null, 'kindle-plus', 'CA', null, null, null, null, null, null, null, null, null, null, null),
  (null, 'kindle-plus', 'US', null, null, null, null, null, null, null, null, null, null, null),
  (null, 'new-york-times', 'CA', null, null, null, null, null, null, null, null, null, null, null),
  (null, 'new-york-times', 'US', null, null, null, null, null, null, null, null, null, null, null),
  (null, 'globe-and-mail', 'CA', null, null, null, null, null, null, null, null, null, null, null),
  (null, 'icloud-plus', 'CA', null, null, null, null, null, null, null, null, null, null, null),
  (null, 'icloud-plus', 'US', null, null, null, null, null, null, null, null, null, null, null),
  (null, 'google-one', 'CA', null, null, null, null, null, null, null, null, null, null, null),
  (null, 'google-one', 'US', null, null, null, null, null, null, null, null, null, null, null),
  (null, 'dropbox', 'CA', null, null, null, null, null, null, null, null, null, null, null),
  (null, 'dropbox', 'US', null, null, null, null, null, null, null, null, null, null, null),
  (null, 'microsoft-365', 'CA', null, null, null, null, null, null, null, null, null, null, null),
  (null, 'microsoft-365', 'US', null, null, null, null, null, null, null, null, null, null, null),
  (null, 'adobe-creative-cloud', 'CA', null, null, null, null, null, null, null, null, null, null, null),
  (null, 'adobe-creative-cloud', 'US', null, null, null, null, null, null, null, null, null, null, null),
  (null, 'canva', 'CA', null, null, null, null, null, null, null, null, null, null, null),
  (null, 'canva', 'US', null, null, null, null, null, null, null, null, null, null, null),
  (null, 'chatgpt', 'CA', null, null, null, null, null, null, null, null, null, null, null),
  (null, 'chatgpt', 'US', null, null, null, null, null, null, null, null, null, null, null),
  (null, 'nordvpn', 'CA', null, null, null, null, null, null, null, null, null, null, null),
  (null, 'nordvpn', 'US', null, null, null, null, null, null, null, null, null, null, null),
  (null, 'xbox-game-pass', 'CA', null, null, null, null, null, null, null, null, null, null, null),
  (null, 'xbox-game-pass', 'US', null, null, null, null, null, null, null, null, null, null, null),
  (null, 'playstation-plus', 'CA', null, null, null, null, null, null, null, null, null, null, null),
  (null, 'playstation-plus', 'US', null, null, null, null, null, null, null, null, null, null, null),
  (null, 'nintendo-switch-online', 'CA', null, null, null, null, null, null, null, null, null, null, null),
  (null, 'nintendo-switch-online', 'US', null, null, null, null, null, null, null, null, null, null, null),
  (null, 'peloton', 'CA', null, null, null, null, null, null, null, null, null, null, null),
  (null, 'peloton', 'US', null, null, null, null, null, null, null, null, null, null, null),
  (null, 'strava', 'CA', null, null, null, null, null, null, null, null, null, null, null),
  (null, 'strava', 'US', null, null, null, null, null, null, null, null, null, null, null),
  (null, 'uber-one', 'CA', null, null, null, null, null, null, null, null, null, null, null),
  (null, 'uber-one', 'US', null, null, null, null, null, null, null, null, null, null, null),
  (null, 'doordash-dashpass', 'CA', null, null, null, null, null, null, null, null, null, null, null),
  (null, 'doordash-dashpass', 'US', null, null, null, null, null, null, null, null, null, null, null),
  (null, 'instacart-plus', 'CA', null, null, null, null, null, null, null, null, null, null, null),
  (null, 'instacart-plus', 'US', null, null, null, null, null, null, null, null, null, null, null),
  (null, 'costco', 'CA', null, null, null, null, null, null, null, null, null, null, null),
  (null, 'costco', 'US', null, null, null, null, null, null, null, null, null, null, null),
  (null, 'walmart-plus', 'CA', null, null, null, null, null, null, null, null, null, null, null),
  (null, 'walmart-plus', 'US', null, null, null, null, null, null, null, null, null, null, null),
  (null, 'duolingo', 'CA', null, null, null, null, null, null, null, null, null, null, null),
  (null, 'duolingo', 'US', null, null, null, null, null, null, null, null, null, null, null),
  (null, 'apple-one', 'CA', null, null, null, null, null, null, null, null, null, null, null),
  (null, 'apple-one', 'US', null, null, null, null, null, null, null, null, null, null, null)
) as p (id, service_id, region, currency, name, cycle, tier_rank, amount_cents, source_url, last_verified_at,
        features, bundle_includes, price_excludes_tax, active)
where num_nonnulls(amount_cents, source_url, last_verified_at) > 0
on conflict (id) do update set service_id = excluded.service_id, region = excluded.region,
  currency = excluded.currency, name = excluded.name, cycle = excluded.cycle, tier_rank = excluded.tier_rank,
  amount_cents = excluded.amount_cents, source_url = excluded.source_url, last_verified_at = excluded.last_verified_at,
  features = excluded.features, bundle_includes = excluded.bundle_includes,
  price_excludes_tax = excluded.price_excludes_tax, active = excluded.active;
