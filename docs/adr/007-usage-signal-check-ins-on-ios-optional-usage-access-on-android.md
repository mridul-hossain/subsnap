# ADR-007: Usage signal: check-ins on iOS, optional usage access on Android

- Status: Accepted
- Date: 2026-12-19

## Context
iOS does not let apps read other apps' usage; Android allows it with a special permission.

## Decision
Check-ins on both platforms; Android UsageStatsManager as an opt-in bonus signal behind a feature flag.

## Alternatives
Screen Time APIs (opaque tokens, sandboxed; not usable for this).

## Consequences
Honest copy; never claim iOS usage tracking.

## Revisit trigger
Apple opens a suitable API.
