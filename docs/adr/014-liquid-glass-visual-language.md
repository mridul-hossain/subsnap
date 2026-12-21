# ADR-014: Liquid Glass visual language with platform fallbacks

- Status: Accepted
- Date: 2026-12-20

## Context
The product owner wants SubSnap to look like the current iOS design language (Liquid Glass) while following established
UI/UX conventions. SubSnap ships on iOS and Android from one Expo codebase. Liquid Glass is a native iOS 26 material:
`expo-glass-effect` (`GlassView`) renders it on iOS 26 and later and falls back to a plain `View` everywhere else.
Expo Router's `NativeTabs` (`expo-router/native-tabs`, SDK 58) renders the system tab bar, which is Liquid Glass on
iOS 26.

## Decision
1. **Layered glass over a controlled backdrop** (amended 2026-12-20 after the owner shared a reference design).
   Screens sit on a soft, muted gradient backdrop that the app owns. Content cards (overview, summary tiles, list
   groups), the search field, icon chips, the tab bar and sheets are frosted glass layers above it, with large, light
   titles. Because the backdrop is ours, not arbitrary imagery, text contrast on glass is measured against the glass
   fill composited over the backdrop's worst-case stop and tested like every other token pair. Dense data entry
   (forms, amount fields) uses a more opaque glass fill so values stay legible.
2. **Native first.** The tab bar uses `NativeTabs`. Custom floating chrome uses `GlassView`, gated by
   `isGlassEffectAPIAvailable()`.
3. **One fallback surface.** Where native glass is unavailable (iOS 25 and earlier, Android), the same components
   render a frosted surface token: a translucent fill, a hairline border and a soft shadow, with no real-time blur.
   Android keeps its platform conventions: system back, Material Symbols icons and the native bottom navigation.
4. **Accessibility overrides style.** With Reduce Transparency on, every glass surface becomes solid. Text on any
   surface meets WCAG 2.2 AA contrast (4.5:1, or 3:1 for large text and icons). Layouts support Dynamic Type and font
   scaling, touch targets are at least 44 pt, motion respects Reduce Motion, and light and dark themes are both
   first-class.
5. **Design tokens.** Colours, materials, radii, spacing and type live in one theme module (`src/constants/`), so
   screens never hard-code a style value.

## Alternatives
- **Real-time blur everywhere (`expo-blur`).** This matches the look on Android too, but it is expensive on low-end
  Android devices and adds a dependency. It can be revisited after measuring performance.
- **Material 3 on both platforms.** Consistent, but not what the owner asked for.
- **A custom glass shader.** High effort and fragile, and it would drift from the system material.

## Consequences
- The full effect appears only on iOS 26 and later. Other platforms get a consistent frosted approximation.
- The backdrop gradient needs a gradient primitive (for example `expo-linear-gradient`); adding it is a separate,
  justified dependency change.
- Every screen needs a contrast check in light and dark mode, and with Reduce Transparency on, as part of the
  accessibility review.
- Components must take their surfaces from theme tokens, which adds a small upfront cost in Sprint 1.

## Revisit trigger
Android ships a comparable system material, or performance measurements show real-time blur is affordable on the
minimum supported Android device.
