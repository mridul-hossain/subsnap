# ADR-006: RevenueCat for in-app purchases

- Status: Accepted
- Date: 2026-12-19

## Context
Store billing needs receipt validation, entitlements and webhooks on both platforms.

## Decision
Use RevenueCat (react-native-purchases) with a server webhook updating entitlements.

## Alternatives
Direct StoreKit / Play Billing integration.

## Consequences
Free until US$2,500 monthly tracked revenue, then 1%.

## Revisit trigger
Fees exceed the value or a needed feature is missing.
