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

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: `SubSnap${nameSuffix[variant]}`,
  slug: 'subsnap',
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
  },
  web: {
    output: 'server',
    favicon: './assets/images/favicon.png',
  },
  plugins: [
    'expo-router',
    'expo-localization',
    'expo-sqlite',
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
  extra: { variant },
});
