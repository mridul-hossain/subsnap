-- S2-4: categories group services by kind; not every category holds substitutes, so the "rotate" suggestion uses
-- an allow-list of categories (engine sprint). Changing the set needs a new migration (and the seed and its tests).
alter table public.services_catalog add constraint services_catalog_category_check check (category in (
  'streaming-video', 'sports', 'live-tv', 'music', 'radio', 'audiobooks', 'books', 'news', 'cloud-storage',
  'ai-assistant', 'productivity', 'design', 'finance', 'vpn', 'password-manager', 'antivirus', 'home-security',
  'gaming', 'health-fitness', 'gym', 'wellness', 'food-delivery', 'groceries', 'meal-kits', 'shopping', 'education',
  'telecom', 'utilities', 'dating', 'bundle', 'other'));

-- Catalog autocomplete shows names: two services must not differ only in case.
create unique index services_catalog_name_lower_idx on public.services_catalog (lower(name));
