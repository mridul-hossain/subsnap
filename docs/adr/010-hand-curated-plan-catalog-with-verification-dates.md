# ADR-010: Hand-curated plan catalog with verification dates

- Status: Accepted
- Date: 2026-12-19

## Context
Plan prices change; scraping may breach provider terms.

## Decision
Curate the catalog by hand monthly with last_verified_at; no automated scraping; the user's own price beats the catalog.

## Alternatives
Scraping; third-party price APIs.

## Consequences
Upkeep cost (top 40 services); stale prices lower confidence.

## Revisit trigger
Upkeep exceeds capacity or a licensed data source appears.
