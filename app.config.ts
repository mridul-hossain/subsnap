import type { ConfigContext, ExpoConfig } from 'expo/config';

// APP_VARIANT is set per EAS build profile (eas.json). Suffixes let all three install side by side.
type Variant = 'development' | 'preview' | 'production';
const variant = (process.env.APP_VARIANT ?? 'development') as Variant;

const suffix: Record<Variant, string> = {
  development: '.dev',
  preview: '.preview',
  production: '',
};
const nameSuffix: Record<Variant, string> = {
  development: ' (Dev)',
  preview: ' (Preview)',
  production: '',
};

// shortcut: bundle ID root is a placeholder until the Apple/Google accounts exist; change before the first store build.
const BUNDLE_ROOT = 'com.subsnap.app';

// Google's iOS URL scheme is the reversed iOS OAuth client ID; its plugin fails without one, so add it only when set.
// The development profile sets it (eas.json); iOS picks it up only after a dev-client rebuild, which waits on the
// Apple Developer account. TODO(owner): preview/production Google clients, after BUNDLE_ROOT is final (ADR-015).
const googleIosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;
const googlePlugin: [string, { iosUrlScheme: string }][] = googleIosClientId
  ? [
      [
        '@react-native-google-signin/google-signin',
        {
          iosUrlScheme: `com.googleusercontent.apps.${googleIosClientId.replace('.apps.googleusercontent.com', '')}`,
        },
      ],
    ]
  : [];

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: `SubSnap${nameSuffix[variant]}`,
  slug: 'subsnap',
  owner: 'mridulhossain',
  version: '0.1.0',
  orientation: 'portrait',
  icon: './assets/images/icon.png',
  scheme: `subsnap${suffix[variant].replace('.', '-')}`,
  userInterfaceStyle: 'automatic',
  runtimeVersion: { policy: 'fingerprint' },
  ios: {
    icon: './assets/expo.icon',
    bundleIdentifier: `${BUNDLE_ROOT}${suffix[variant]}`,
    supportsTablet: false,
    usesAppleSignIn: true,
  },
  android: {
    package: `${BUNDLE_ROOT}${suffix[variant]}`,
    adaptiveIcon: {
      backgroundColor: '#E6F4FE',
      foregroundImage: './assets/images/android-icon-foreground.png',
      backgroundImage: './assets/images/android-icon-background.png',
      monochromeImage: './assets/images/android-icon-monochrome.png',
    },
    predictiveBackGestureEnabled: false,
    // No Google Drive auto backup: usage_daily must never leave the device, and SecureStore tokens can't be
    // decrypted after a restore. With an account, Supabase sync is the backup (ADR-003).
    allowBackup: false,
  },
  web: {
    output: 'server',
    favicon: './assets/images/favicon.png',
  },
  plugins: [
    'expo-router',
    // Its Android dataExtractionRules keep files/SQLite (subsnap.db, kv-store) out of device-to-device transfer:
    // for apps targeting API 31+, allowBackup false does not stop that. No Face ID use, so no permission string.
    ['expo-secure-store', { faceIDPermission: false }],
    // Declares EN/FR so iOS shows native text (e.g. Apple's sign-in button) in French on French devices.
    ['expo-localization', { supportedLocales: ['en', 'fr'] }],
    'expo-sqlite',
    ...googlePlugin,
    [
      'expo-splash-screen',
      {
        backgroundColor: '#208AEF',
        image: './assets/images/splash-icon.png',
        imageWidth: 76,
      },
    ],
  ],
  experiments: {
    typedRoutes: true,
    reactCompiler: true,
  },
  // EAS project @mridulhossain/subsnap (public ID, created with `eas init`, S0-12).
  extra: { variant, eas: { projectId: '18134206-9af6-46ff-9532-064c215442f4' } },
});
