# ADR-008: Canada-hosted Supabase region and Law 25 privacy impact assessment

- Status: Proposed
- Date: 2026-12-19

## Context
Quebec Law 25 requires an impact assessment before sending data outside Quebec.

## Decision
Use a Canada region if Supabase offers one (else US) and complete a PIA saved in docs/privacy/.

## Alternatives
US hosting without assessment.

## Consequences
Possible latency/pricing differences; PIA work before launch.

## Revisit trigger
Region availability changes or legal advice differs.
