# ADR-003: Local-first with SQLite

- Status: Accepted
- Date: 2026-12-19

## Context
Users must add subscriptions and get reminders offline.

## Decision
expo-sqlite is the source of truth on the device; Supabase is backup and sync (client UUIDs, last-write-wins, idempotent).

## Alternatives
Server-first with TanStack Query cache only.

## Consequences
Sync logic to build and test; works fully in local-only mode.

## Revisit trigger
Multi-device conflicts become a real user problem.
