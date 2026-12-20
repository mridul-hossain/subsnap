# ADR-004: Reminders scheduled on the device with a server push fallback

- Status: Accepted
- Date: 2026-12-19

## Context
Reminders must fire offline and survive app kills.

## Decision
Local notifications via expo-notifications for the next 60 days; daily pg_cron fan-out sends Expo Push for unacknowledged reminders.

## Alternatives
Server push only.

## Consequences
Two paths to keep consistent; DST/time-zone unit tests required.

## Revisit trigger
Delivery rate below 99%.
