# Security policy

## Supported versions

SubSnap is pre-release. Security fixes are made on the `main` branch only. Once the app is released, this section will
list the supported app versions.

## Reporting a vulnerability

Please **do not open a public issue** for a security problem. Instead, report it privately through GitHub:
[Security → Report a vulnerability](https://github.com/mridul-hossain/subsnap/security/advisories/new).

Please include:

- a description of the issue and its impact,
- steps to reproduce it, or a proof of concept,
- the affected files, endpoints or app version, if known.

We aim to acknowledge a report within 3 business days and to share a remediation plan within 10 business days. Please
allow a reasonable time for a fix before any public disclosure. With your permission, we will credit you in the
release notes.

## Scope

**In scope:** this repository's source code, database migrations and row-level security policies, Edge Functions, and
CI workflows.

**Out of scope:** the platforms of third-party providers (Supabase, RevenueCat, Sentry, PostHog, Expo), denial-of-service
testing, and social engineering.
