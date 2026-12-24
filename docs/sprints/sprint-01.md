# Sprint 1: Auth and app shell (weeks 3–4)

Goal: sign in and pick a language. Exit: sign-in works on both platforms, the French toggle works, and the profile
RLS tests pass.

Closed 2026-12-24 by the owner. Sign-in works on Android; iOS is deferred (no Apple Developer account). Final
handoff: docs/handoff/archive/sprint-01.md.

| # | Ticket | Owner | Status |
|---|---|---|---|
| S1-1 | Design tokens and theme: light/dark palettes, glass and fallback surfaces, Reduce Transparency (ADR-014) | Dev | Done |
| S1-2 | App shell: native tabs (Home, Subscriptions, Savings, Settings) replacing the starter screens | Dev | Done |
| S1-2b | Glass visual pass from the owner's reference: gradient backdrop, glass cards and tiles, contrast tests on glass | Dev | Done |
| S1-3 | Language picker in Settings, persisted on the device (en-CA, en-US, fr-CA) | Dev | Done |
| S1-4 | State wiring: TanStack Query provider (refetch on return to foreground). Zustand moved to S1-5 | Dev | Done |
| S1-5 | Local-only mode skeleton: the app works without an account (first Zustand store: account mode) | Dev | Done |
| S1-6 | Supabase client with sessions in expo-secure-store; email one-time-code sign-in | Dev | Done on local Supabase: client (PR #21), sign-in UI (PR #23), account deletion; staging check waits on S0-13 |
| S1-7 | Sign in with Apple and Google | Owner + Dev | Done (PR #26, ADR-015, PR #30); Google sign-in verified on Android against staging 2026-12-23; polish (Google pill, announcements, focus return) PRs #36 and #37; Apple deferred (no Apple Developer account) |
| S1-8 | Profile RLS tests extended for sign-in flows | Dev | Done |

Definition of Done for UI tickets: EN and FR strings, accessibility labels and roles, 44 pt targets, light and dark
mode, Reduce Transparency checked, and an accessibility and localization review with no blockers.
