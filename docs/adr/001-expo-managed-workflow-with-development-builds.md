# ADR-001: Expo managed workflow with development builds

- Status: Accepted
- Date: 2026-12-19

## Context
A solo developer on Windows must build and sign iOS apps without a Mac.

## Decision
Use Expo SDK 58 (managed, Continuous Native Generation) with development builds via EAS; do not rely on Expo Go.

## Alternatives
Flutter via Codemagic; native Swift + Kotlin (no practical iOS path from Windows).

## Consequences
First-party signing/upload from Windows, EAS Update for JS fixes; native code only through config plugins and Expo Modules.

## Revisit trigger
Expo drops a needed capability or EAS pricing changes materially.
