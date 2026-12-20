# SubSnap — Product requirements (v1)

Source: SubSnap development blueprint (Dec 19, 2026), sections 2 and 4. This file is the working copy; change it by PR.

## Problem
People sign up for free trials, streaming services and app subscriptions, then forget them. Small charges pile up,
cancelling is deliberately hard, and many people pay for plan tiers they don't use.

## Value proposition
"Find the subscriptions you forgot and the plans you overpay for, in English or French, without handing over your bank
password. Get warned before every renewal, then cancel or switch plans in one tap."

## Personas
- **Trial-hopper Tara** (24, Toronto): many free trials; wants reminders before they convert.
- **Household manager Marc** (41, Montréal, francophone): family streaming and apps; wants totals, unused services, French.
- **Privacy-wary Priya** (35, Seattle): refuses to link her bank.
- **Busy Ben** (29, Vancouver): high income, inattentive; wants to be told what to cancel or downgrade.

## MVP scope (MoSCoW)
| Feature | Priority | Release |
|---|---|---|
| Account: email code, Sign in with Apple, Google; local-only mode | Must | 1.0 |
| Add/edit subscriptions: catalog autocomplete, plan picker, price, cycle, CAD/USD, renewal date | Must | 1.0 |
| Free-trial tracking | Must | 1.0 |
| Renewal and trial reminders (local and push) | Must | 1.0 |
| Check-ins (usage and value) and the waste number | Must | 1.0 |
| Smart recommendations: cancel, keep, downgrade, upgrade, switch to annual, duplicate/bundle | Must | 1.0 |
| Savings tab, decision-moment notifications, saved-so-far counter | Must | 1.0 |
| Cancel and plan-change guides with OS subscription deep links | Must | 1.0 |
| English and French (Canada) | Must | 1.0 |
| Account deletion (app and web) and data export | Must | 1.0 |
| Freemium paywall | Must | 1.0 |
| Screenshot/statement OCR import; CSV import | Should | 1.0 if on schedule |
| Android usage access (opt-in, feature flag) | Should | 1.0 if on schedule |
| Overlap and rotation suggestions | Should | 1.0 if on schedule |
| Price-increase alerts; perks (phone plan / credit card) | Should | 1.1 |
| Plaid (Pro+), AI monthly review, household optimizer | Could | 2.0 |
| Widget and calendar view | Could | 1.2 |
| Cancelling on the user's behalf; paid placement; bill negotiation; web app; family sharing | Won't | — |

If a sprint slips, cut Should items in this order: overlap/rotation, Android usage access, CSV import, OCR import.
No new Musts after sprint 5.

## User stories and acceptance criteria
- **US-01 Add a subscription in under 15 s.** 2+ letters show catalog matches; picking one pre-fills logo, plans, typical
  price, cycle and cancel link; user confirms the plan. Saves offline and syncs later; negative price or missing renewal
  date is rejected.
- **US-02 Trial reminder.** Default lead 3 days (1, 3 or 7). Fires 09:00 local with no network; tap opens the subscription.
- **US-03 Waste number.** "You're spending $X a month on subscriptions you rarely use" = monthly-normalized prices marked
  Rarely/Never (+ Android: no measured use in 60 days, with permission). User's currency; unit-tested.
- **US-04 Cancel guide.** Official cancel page in the in-app browser with numbered steps; App Store / Google Play billed
  services deep-link to the OS subscription page. Marking cancelled stops reminders.
- **US-05 Delete account.** Settings → Account → Delete, one confirmation. All server rows/files gone within 30 days, auth
  user removed, Apple token revoked. Public web page does the same.
- **US-06 See what to change.** With 3+ checked-in subscriptions, Savings ranks suggestions by yearly impact; each card has
  action, $/year, confidence, ≥1 reason. Essential subscriptions never get a cancel suggestion.
- **US-07 Find the right plan.** ≤4 skippable plan-fit questions; result is downgrade, upgrade or "You're on the best plan
  for you". Never suggests a plan that misses a stated need.
- **US-08 Act on a suggestion.** Main button opens the guide. Keep = quiet 90 days; Not now = snooze to next renewal; This
  is wrong = reason + hide. Confirming a change adds to saved-so-far.
- **US-09 Switch to annual.** Only after weekly-or-more use in 3 consecutive monthly check-ins and ≥10% saving; card shows
  break-even ("Worth it if you keep it at least 10 months").

## Key screens
1. Welcome → language → value promise → sign in, or continue without an account (local-only).
2. Quick add: grid of the 30 most common CA/US services.
3. Check-in swipe: usage (Daily, Weekly, Monthly, Rarely, Never) and "Would you miss it?" (1–5).
4. Smart suggestions opt-in (what it uses, runs on the phone, how to turn off).
5. Dashboard: monthly/yearly totals, "You could save about $X a year", renewals in next 14 days.
6. Savings tab: ranked cards, Why sheet, actions, saved-so-far.
7. Subscription detail: plan, price history, next charge, reminders, plan-fit, guides.
8. Add/edit, import, settings (notifications, currency, language, privacy, suggestions, export, delete), paywall.

## KPIs (90 days after launch)
Activation (3+ subs in first session) ≥55% · D7/D30 ≥35%/≥20% · reminder opt-in ≥65% · suggestions opt-in ≥60% ·
acted on 1+ suggestion in 30 days ≥30% · "This is wrong" ≤10% · cancelled ≥0.5/active user in 30 days ·
free→paid 2–4% · crash-free ≥99.5% · confirmed yearly savings per user: baseline in sprint 9.

## Non-functional requirements
| Area | Requirement |
|---|---|
| Performance | Cold start < 2.5 s on mid-range Android; 200-item list at 60 fps |
| Engine | 50 subscriptions in < 50 ms on mid-range Android; offline; deterministic |
| Offline | Local-first: expo-sqlite is the source of truth, synced to Supabase; notifications scheduled on device |
| Accessibility | WCAG 2.2 AA equivalents: 4.5:1, 200% font scaling, VoiceOver/TalkBack labels, 44 pt / 48 dp targets, no colour-only meaning |
| Localization | en-CA, en-US, fr-CA from day one (i18next); listings, reason codes and privacy policy in French |
| Reliability | Reminder delivery 99%+ (local + push fallback); daily backups (Supabase Pro); idempotent sync, client UUIDs, last-write-wins |
| Security/privacy | OWASP MASVS L1; Law 25 privacy-by-default: analytics, usage access, smart suggestions off until turned on; no bank/email linking in v1 |

## Monetization
Free: up to 8 subscriptions, reminders, guides, savings headline + top 2 suggestions, saved-so-far total.
Pro (CA$3.99 / US$2.99 per month or CA$24.99 / US$19.99 per year, 7-day trial): unlimited, all suggestions and plan
comparisons, monthly review, OCR import, CSV export, custom reminders, price history, widgets. Honest paywall: locked
suggestions show count and total savings only. RevenueCat; Apple Small Business Program.

## Definition of Ready
User story + acceptance criteria · wireframe/screen description · data and API changes identified · i18n keys in EN and
FR · test cases incl. false-positive cases for any rule · fits in ≤2 days.

## Definition of Done
Acceptance criteria met · unit/component tests pass and coverage targets hold · TypeScript, ESLint, Prettier clean ·
EN + FR strings · accessibility labels and font scaling checked · RLS and migration tests pass · no secrets/personal data
in logs · rule changes bump ruleVersion and pass golden personas · diff reviewed by the AI review subagents and by the owner ·
Conventional Commits, merged with a merge commit (branch kept) · preview build smoke-tested on Android and iPhone · docs and ADRs updated.

## Manual QA checklist (each release candidate)
Fresh install EN and FR · notifications denied then granted · reminder fires in airplane mode · time-zone/DST changes keep
reminders correct · suggestions off ⇒ no suggestions or suggestion notifications · Keep / Not now / This is wrong / guide
behave as specified · usage access denied then granted (Android) · account deletion end to end · restore purchases ·
VoiceOver/TalkBack on 6 core screens incl. Savings · upgrade from previous build keeps data.
