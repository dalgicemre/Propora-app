/**
 * Expo app configuration, generated from the white-label brand file.
 *
 * Bundle identifiers can be overridden per build with environment variables
 * (APP_IOS_BUNDLE_ID / APP_ANDROID_PACKAGE). Development and preview builds
 * get a suffix so they can be installed next to the store version.
 * IMPORTANT: once published, the production identifiers cannot be changed.
 */
import type { ConfigContext, ExpoConfig } from 'expo/config';

import brand from './src/brand/brand.json';

type Variant = 'development' | 'preview' | 'production';
const variant = (process.env.APP_VARIANT ?? 'development') as Variant;
const suffix = variant === 'production' ? '' : `.${variant}`;
const nameSuffix = variant === 'production' ? '' : variant === 'preview' ? ' (Preview)' : ' (Dev)';

const iosBundleId = (process.env.APP_IOS_BUNDLE_ID ?? brand.identifiers.iosBundleId) + suffix;
const androidPackage = (process.env.APP_ANDROID_PACKAGE ?? brand.identifiers.androidPackage) + suffix;

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: brand.appName + nameSuffix,
  slug: brand.slug,
  version: '0.1.0',
  orientation: 'portrait',
  icon: brand.assets.icon,
  scheme: brand.scheme,
  userInterfaceStyle: 'automatic',
  ios: {
    bundleIdentifier: iosBundleId,
    supportsTablet: true,
    usesAppleSignIn: true,
    config: { usesNonExemptEncryption: false },
    infoPlist: {
      NSPhotoLibraryUsageDescription: 'Allow access to attach photos of your properties.',
    },
  },
  android: {
    package: androidPackage,
    adaptiveIcon: {
      backgroundColor: brand.palette.midnight,
      foregroundImage: brand.assets.adaptiveIconForeground,
      backgroundImage: brand.assets.adaptiveIconBackground,
      monochromeImage: brand.assets.adaptiveIconMonochrome,
    },
    predictiveBackGestureEnabled: false,
  },
  web: {
    // Single-page app: every screen shows the user's own on-device data, so
    // pre-rendered HTML would only differ from the first client render.
    output: 'single',
    favicon: brand.assets.favicon,
  },
  plugins: [
    'expo-router',
    [
      'expo-splash-screen',
      {
        backgroundColor: brand.palette.ivory,
        image: brand.assets.splashImage,
        imageWidth: 96,
        dark: { backgroundColor: brand.palette.midnight, image: brand.assets.splashImage },
      },
    ],
    'expo-secure-store',
    'expo-localization',
    'expo-apple-authentication',
    'expo-sharing',
    [
      'expo-speech-recognition',
      {
        // Asked only when the user taps the microphone in Discover.
        microphonePermission: `Allow ${brand.appName} to hear your property search when you tap the microphone.`,
        speechRecognitionPermission: `Allow ${brand.appName} to turn your spoken property search into text.`,
      },
    ],
    [
      '@sentry/react-native/expo',
      {
        organization: process.env.SENTRY_ORG,
        project: process.env.SENTRY_PROJECT,
      },
    ],
  ],
  experiments: {
    typedRoutes: true,
    reactCompiler: true,
  },
  extra: {
    appVariant: variant,
    eas: process.env.EAS_PROJECT_ID ? { projectId: process.env.EAS_PROJECT_ID } : undefined,
  },
});
