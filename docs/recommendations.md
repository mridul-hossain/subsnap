# Smart recommendations — specification (v1)

Source: blueprint section 3. The engine in `src/domain/recommendations/` must match this file; change both in one PR.

For each subscription SubSnap suggests cancel, keep, downgrade, upgrade or switch to annual, with yearly dollars at stake
and reasons. It runs on the phone, explains every suggestion, asks a question when data is missing, and never acts for
the user.

## Principles
1. **Explainable** — every suggestion lists reasons and the data behind them, with dates.
2. **Ask, don't guess** — missing or stale data turns a suggestion into a one-tap question.
3. **On the phone** — offline; Android usage data never leaves the device.
4. **The user decides** — SubSnap opens guides; it never cancels or changes a plan.
5. **Neutral** — no paid placement; SubSnap earns nothing from which plan a user picks (ADR-011).
6. **Honest about iOS** — on iOS usage comes from check-ins only, and the app says so.

## Suggestion types (v1 rules)
| Type | Fires when | Example |
|---|---|---|
| Cancel | Usage Never, or Rarely with "Would you miss it?" ≤ 2; not essential | "Cancel Crave: you said you haven't watched in 2 months. Save about $X a year." |
| Downgrade | A cheaper tier of the same service covers every stated need | "Switch to Standard: you watch on 1 screen in HD." |
| Upgrade | Current plan misses a stated need, or usage near a limit (≥85% storage) | "iCloud is 92% full. The next tier costs $X a year more." |
| Switch to annual | Weekly-or-more use in 3 consecutive monthly check-ins and annual saves ≥10% | "Go annual: save $X a year. Worth it if you keep it at least 10 months." |
| Duplicate / bundle | Same service paid twice, or a bundle/perk already includes it | "Your bundle already includes Disney+." |
| Overlap / rotate | 2+ services in one category, at least one used Monthly or less | "3 streaming services, mostly 1 used. Rotate." |
| Keep | Frequent use and value ≥ 4 | "Good value: about $0.50 per use." |

## Signals
| Signal | Source | iOS | Android | Stored |
|---|---|---|---|---|
| Usage frequency | Check-in at onboarding, then monthly | ✓ | ✓ | Synced |
| Value (1–5) | Check-in | ✓ | ✓ | Synced |
| Days active in last 30/60 | Usage access (opt-in) + daily on-device snapshot | ✗ | ✓ | Device only |
| Needs: people, quality, ads OK, storage used, offline | 2–4 plan-fit questions | ✓ | ✓ | Synced |
| Price, cycle, price history | User entry, OCR, later Plaid | ✓ | ✓ | Synced |
| Plans, features, bundles | Curated plan catalog | ✓ | ✓ | Public table, cached |
| Perks | User marks it | ✓ | ✓ | Synced |
| Essential flag | User | ✓ | ✓ | Synced |

## Estimating usage
- Check-in → uses/month: Daily 20, Weekly 4, Monthly 1, Rarely 0.3, Never 0 (in rules config).
- Phone usage can only **raise** the estimate, never lower it (TV, laptop, background backups look unused on a phone).
- Catalog `usage_measurable` (phone_primary | partial | not_measurable) sets how much phone usage counts. Zero phone use on
  a partial service triggers a question, not a cancel.
- Check-ins older than 60 days are stale: ask again before suggesting.
- Android keeps daily buckets ~1 week; SubSnap stores its own daily snapshot to build 60 days.

## Pipeline
Pure TypeScript, no network, no React; `now` and `cfg` injected; same inputs ⇒ same output.
1. Normalize each subscription to monthly cents in its own currency.
2. Estimate usage from check-ins (+ Android measured days).
3. Run rules → candidates `{type, targetPlanId, yearlyImpactCents, confidence, reasons[]}`.
4. Resolve conflicts, one per subscription: duplicate > cancel > upgrade (unmet need) > downgrade > switch annual > rotate > keep.
5. Gate by confidence: low ⇒ question card ("Still watching Crave?").
6. Rank by yearly impact × weight (high 1.0, medium 0.7, low 0.4); show top 5.
7. Headline "You could save about $X a year" = sum of non-conflicting medium/high savings, excluding upgrades, one total
   per currency.

## Confidence
| Level | When |
|---|---|
| High | Two signals agree (Never check-in and 0 measured days in 60), exact duplicate, or stated needs + catalog price verified ≤ 90 days |
| Medium | One explicit signal (recent check-in) + fresh catalog price |
| Low | Inferred only, catalog price > 90 days, or check-in > 60 days — shown as a question |

## Config (`rules.v1.json`, overridable remotely via app_config, validated and clamped)
```json
{
  "ruleVersion": "1.0.0",
  "usagePerMonth": { "daily": 20, "weekly": 4, "monthly": 1, "rarely": 0.3, "never": 0 },
  "cancel": { "maxValueRating": 2, "maxUsage": "rarely" },
  "downgrade": { "minMonthlySavingCents": 100, "minSavingPct": 0.1, "storageHeadroom": 1.2 },
  "upgrade": { "nearLimitPct": 0.85 },
  "switchAnnual": { "minUsage": "weekly", "minConsecutiveCheckins": 3, "minSavingPct": 0.1 },
  "rotate": { "minServicesInCategory": 2, "maxUsage": "monthly" },
  "freshnessDays": { "catalogPrice": 90, "checkin": 60 },
  "confidenceWeight": { "high": 1, "medium": 0.7, "low": 0.4 },
  "maxCards": 5,
  "maxSuggestionNotificationsPerWeek": 1
}
```
Every stored suggestion records the `ruleVersion` that produced it.

## Rule pattern (downgrade)
Unknown needs default to what the current plan already gives, so the engine never guesses a downgrade. Candidates: same
service, same currency, same cycle, lower tier_rank, `satisfies(plan, needs, current, cfg)`. Saving = user's real price
(not the catalog's) − cheapest candidate; require ≥ minMonthlySavingCents and ≥ minSavingPct. Confidence high if the target
price was verified within 90 days, else low. Reasons: `UNUSED_FEATURE` per feature the user doesn't need.

## Plan catalog
Top 40 CA/US services at launch (~150–250 rows): price, cycle, tier order, typed features (seats, max quality, ads,
storage GB, offline, family, student), bundle contents, source URL, last-verified date. Hand-curated monthly (prompt R2),
no scraping against terms. Prices > 90 days old show "about $X" at low confidence. User's own price wins for the current
plan; "Price wrong?" fixes their entry and flags the row. Compare tiers on the same tax basis, labelled "before tax".

## When suggestions appear
7 days before monthly renewal, 14 before annual; 3 days before a trial converts (merged with the trial reminder); when a
price increase is entered/detected; opt-in monthly review (first Sunday 10:00 local). At most 1 suggestion notification a
week. Keep quiets 90 days; Not now snoozes to next renewal.

## Screens and actions
Dashboard card → Savings tab. Card: logo, action, $/year, confidence chip, Why sheet (reasons + data with dates). Actions:
guide, Keep it, Not now, This is wrong (I use it on TV, Price is wrong, Plan is wrong, Other). Plan-fit sheet ≤ 4
skippable questions. Saved-so-far from confirmed changes; share card hides service names by default. Tone: "Suggestion:
you decide." No shaming; screen readers announce money with currency.

## Privacy
Opt-in (Law 25 profiling). Raw Android usage only in on-device SQLite; only suggestion status syncs. Analytics (opt-in):
type, category, reason codes, rule version — never service names tied to amounts. Not financial advice.

## Test obligations
Properties (fast-check): cancel/downgrade always save money · no suggested plan fails a stated need · headline ≤ total
yearly spend · essential never gets cancel · determinism.
False-positive cases: TV service with 0 phone use ⇒ question · price > 90 days ⇒ low + "about" · check-in > 60 days ⇒
re-check-in first · CAD and USD never mixed · annual plan mid-term timed for its renewal · trial cancel only when usage low.
20 golden personas in `__fixtures__/personas.json`. Coverage ≥ 95% on src/domain/recommendations.
