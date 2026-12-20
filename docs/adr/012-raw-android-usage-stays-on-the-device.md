# ADR-012: Raw Android usage stays on the device

- Status: Accepted
- Date: 2026-12-19

## Context
Usage data is personal and sensitive under Play policy.

## Decision
Raw usage lives only in on-device SQLite; only suggestions and their status sync.

## Alternatives
Sync usage for cross-device history.

## Consequences
Usage history is per device.

## Revisit trigger
A clear user need with explicit consent.
