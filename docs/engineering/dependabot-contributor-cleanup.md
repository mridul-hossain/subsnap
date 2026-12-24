# Clearing Dependabot from the repo's contributors

Owner rule (2026-12-23): no name other than Md Mridul Hossain appears as contributor or author. These are the
owner's steps for removing what is left of Dependabot. The dev agent can't do them: a project permission rule stops
it from deleting branches, and only GitHub Support can remove the last traces.

## Where things stand (checked 2026-12-24)

- Already clean:
  - No commit on `main` is by Dependabot. Main's history was rewritten once on 2026-12-22, and Dependabot's commit
    now carries the owner's identity.
  - GitHub's contributors API and the Insights → Contributors graph list only `mridul-hossain`.
  - Branch `dependabot/github_actions/actions-5989ce7648` was deleted by the owner (2026-12-23).
  - Dependabot itself is off: config removed and alerts off (PR #25). A CI step fails any PR with a commit not
    authored by the owner or with a co-author line (PR #33).
- Still there:
  - The Contributors box on the repo's main page showed Dependabot after the rewrite. That box comes from a cache
    that GitHub refreshes on its own.
  - `refs/pull/2/head` still points to Dependabot's old commit `078dd7e`. Pull request refs are read-only: only
    GitHub Support can remove them.
  - 20 old feature branches still contain the pre-rewrite copy of that commit. The owner chose to keep them
    (2026-12-23); they don't count toward the contributors list, which is built from `main`.
  - PR #2 will always say "opened by dependabot". GitHub doesn't let anyone delete a pull request.

## Steps for the owner

1. **Check first.** Open https://github.com/mridul-hossain/subsnap in a private browser window, so the browser's
   own cache doesn't show an old page. If the Contributors box shows only you, stop here.
2. **Give it time.** The box often refreshes after the next push to `main`, that is, after the next merged PR.
   Check again a few days later.
3. **If it still shows Dependabot, contact GitHub Support** at https://support.github.com/contact (choose the
   repository you own, then "Contributors" or "Other"). Message to send:

   > Hello, I rewrote the history of my public repository mridul-hossain/subsnap on 2026-12-22, so no commit on
   > the default branch `main` is authored by Dependabot any more. The contributors API and the Insights
   > contributors graph already show only my account, but the Contributors box on the repository's main page
   > still lists dependabot[bot]. Could you please:
   > 1. refresh the cached contributors list for this repository, and
   > 2. remove the read-only ref `refs/pull/2/head`, which still points to the old commit `078dd7e`, and run
   >    garbage collection so the unreferenced old commits are removed.
   >
   > Pull request #2 itself can stay. Thank you.

4. **Only if Support says the old branches matter:** deleting those 20 branches would break the never-delete-branches
   rule, so that's a one-time exception for you to decide. Run the deletions yourself; the agent is blocked from
   doing it. The agent can list the branch names on request.
