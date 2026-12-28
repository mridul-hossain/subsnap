-- S2-4: the "rotate" suggestion compares services within one category, so the set is fixed here and only services
-- that substitute for each other share one. Changing the set needs a new migration (and the seed and its tests).
alter table public.services_catalog add constraint services_catalog_category_check check (category in (
  'streaming-video', 'sports', 'live-tv', 'music', 'radio', 'audiobooks', 'books', 'news', 'cloud-storage',
  'ai-assistant', 'productivity', 'design', 'finance', 'vpn', 'password-manager', 'antivirus', 'home-security',
  'gaming', 'health-fitness', 'gym', 'wellness', 'food-delivery', 'groceries', 'meal-kits', 'shopping', 'education',
  'telecom', 'utilities', 'dating', 'bundle', 'other'));

-- Catalog autocomplete shows names: two services must not differ only in case.
create unique index services_catalog_name_lower_idx on public.services_catalog (lower(name));
