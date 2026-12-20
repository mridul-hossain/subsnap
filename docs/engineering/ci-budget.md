# GitHub Actions budget (no charges)

Goal: never pay GitHub anything. The repo is **private** on the **Free** plan.

| Limit (GitHub Free, private repos) | Value |
|---|---|
| Actions minutes | 2,000 / month (Linux = 1×, Windows = 2×, macOS = 10×) |
| Actions/Packages storage | 500 MB |
| Charges | None unless a payment method is added **and** the spending limit is raised above $0 |

**Owner action (one-time):** check https://github.com/settings/billing — keep "Spending limit" at **$0** and do not add a
payment method. With $0, workflows simply stop when the quota is used up; nothing is billed.

## Rules we follow
1. Linux runners only (`ubuntu-latest`). Never macOS (10×) or Windows (2×). iOS builds run on EAS, not Actions.
2. `concurrency` with `cancel-in-progress` so superseded pushes stop burning minutes.
3. `paths-ignore` for docs-only changes; the DB job runs only when `supabase/**` changes.
4. `timeout-minutes` on every job (10 for CI, 15 for DB).
5. npm cache via `actions/setup-node`; artifacts retained 3 days max, uploaded only on failure.
6. No `schedule:` triggers, no Dependabot version PRs (each PR costs a CI run). Run `npm outdated` manually per sprint.
7. No EAS builds from Actions until the owner says so (they also spend EAS credits: free tier 15 iOS + 15 Android/month).
8. Maestro-on-emulator in CI is deferred: ~15–20 min per run would use the budget fast. Run Maestro locally per sprint.

## Expected spend
CI ≈ 3 min per run. ~8 runs/day × 30 ≈ 720 min/month + DB job ≈ 6 min × ~20/month ≈ 120 min → ~850 min/month (43%).
Check usage any time: https://github.com/settings/billing/usage (or Actions tab → "Usage").
Soft cap: if usage passes 1,500 min in a month, run checks locally and push less often until the month resets.
