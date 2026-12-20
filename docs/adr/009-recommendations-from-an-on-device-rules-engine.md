# ADR-009: Recommendations from an on-device rules engine

- Status: Accepted
- Date: 2026-12-19

## Context
Suggestions must be explainable, testable and private.

## Decision
Deterministic, versioned rules engine in TypeScript on the device; no ML or LLM in v1.

## Alternatives
ML model; LLM-generated suggestions.

## Consequences
Thresholds tuned by config; golden personas guard regressions.

## Revisit trigger
Feedback shows rules cannot reach acceptable accuracy.
