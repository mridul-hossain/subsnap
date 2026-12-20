---
name: new-rule
description: Add or change a SubSnap recommendation rule with tests, reason codes and translations
---
1. Read docs/recommendations.md and src/domain/recommendations/types.ts.
2. Write table-driven tests first in src/domain/recommendations/__tests__/, with at least 3 false-positive cases.
3. Implement the rule as a pure function that takes now and cfg as inputs; no network, no React.
4. Add every new reason code to the en-CA, en-US and fr-CA translation files.
5. Update __fixtures__/personas.json and explain every changed expectation.
6. Bump ruleVersion in rules.v1.json.
7. Run npm run typecheck and npx jest src/domain/recommendations, then report the results.
