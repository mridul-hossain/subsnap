---
name: new-screen
description: Scaffold a SubSnap screen with Expo Router, i18n, accessibility and tests
---
1. Read the user story in docs/prd.md and the nearest existing screen in src/app/.
2. Create the route file under src/app/ (thin: layout + hooks only); put logic in src/domain or src/features.
3. Add every string to src/i18n/locales/{en-CA,en-US,fr-CA}.json; no literal user-facing text.
4. Give every control accessibilityRole + accessibilityLabel; 44 pt minimum targets; support font scaling.
5. Write React Native Testing Library tests for the happy path, validation and accessibility labels.
6. Run npm run typecheck, npm run lint and npm test; report results.
