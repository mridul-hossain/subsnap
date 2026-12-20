# ADR-005: v1 data source: manual entry, catalog and on-device OCR

- Status: Accepted
- Date: 2026-12-19

## Context
Bank and email access are costly, slow to approve and high privacy risk.

## Decision
v1 uses manual entry, the service catalog and on-device OCR; no bank or email access.

## Alternatives
Plaid in v1; Gmail scanning (CASA audit).

## Consequences
Lower friction for privacy-wary users; detection depends on user input.

## Revisit trigger
Revenue supports Plaid (v2) or Canadian open banking goes live.
