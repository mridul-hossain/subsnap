# GitHub Actions budget (no charges)

Goal: never pay GitHub anything. The repo is **public** on the **Free** plan.

| GitHub Free | Public repo (now) | If it ever goes private again |
|---|---|---|
| Actions minutes on standard GitHub-hosted runners | Free, no monthly cap | 2,000 / month (Linux 1×, Windows 2×, macOS 10×) |
| Larger runners | Always billed, never used | Always billed, never used |
| Charges | None unless a payment method is added **and** the spending limit is raised above $0 | Same |

**Owner action (one-time):** check https://github.com/settings/billing: keep the spending limit at **$0** and add no
payment method. With $0, nothing can be billed; on a private repo workflows simply stop when the quota is used up.

We keep the lean rules below even though public minutes are free: they keep feedback fast, and they keep us within the
private-repo quota if the visibility ever changes.

## Rules we follow
1. Linux runners only (`ubuntu-latest`). Never macOS (10×) or Windows (2×). iOS builds run on EAS, not Actions.
2. `concurrency` with `cancel-in-progress` so superseded pushes stop burning minutes.
3. CI always runs on pull requests, because it is a required check (a skipped run would block a docs-only PR). Pushes
   to `main` skip docs-only changes. The DB job runs only when `supabase/**` changes and is not a required check.
4. `timeout-minutes` on every job (10 for CI, 15 for DB).
5. npm cache via `actions/setup-node`; artifacts retained 3 days max, uploaded only on failure.
6. No `schedule:` workflow triggers. Dependabot updates GitHub Actions only, monthly, as one grouped PR (pinned SHAs stay
   current). npm packages are updated by hand each sprint with `npx expo install --check`, because Expo pins SDK-compatible
   versions that Dependabot does not know about.
7. No EAS builds from Actions until the owner says so (they also spend EAS credits: free tier 15 iOS + 15 Android/month).
8. Maestro-on-emulator in CI is deferred: ~15–20 min per run would use the budget fast. Run Maestro locally per sprint.

## Expected spend (as if private)
CI ≈ 3 min per run. ~8 runs/day × 30 ≈ 720 min/month + DB job ≈ 6 min × ~20/month ≈ 120 min → ~850 min/month (43%).
Check usage any time: https://github.com/settings/billing/usage (or Actions tab → "Usage").
Soft cap (private repo only): if usage passes 1,500 min in a month, run checks locally and push less often until the month resets.
