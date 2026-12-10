import type { ExpoConfig } from 'expo/config';
import { withAppBuildGradle, type ConfigPlugin } from 'expo/config-plugins';

// Windows builds: the default CMake 3.22 ships ninja 1.10, which can't create the >248-char codegen object dirs.
// CMake 3.31's ninja 1.12 is long-path aware. Install it with `sdkmanager "cmake;3.31.6"` (harmless on macOS/Linux/EAS).
const withCmake331: ConfigPlugin = (c) =>
  withAppBuildGradle(c, (m) => {
    if (!m.modResults.contents.includes('cmake { version'))
      m.modResults.contents = m.modResults.contents.replace(/android \{\n/, 'android {\n    externalNativeBuild { cmake { version "3.31.6" } }\n');
    return m;
  });

const BG = '#08090d'; // the site's dark background — splash and adaptive-icon background
const ACCENT = '#2e5bff';
const HOST = process.env.EXPO_PUBLIC_WEB_HOST ?? 'vizo.qa';
const UPDATES_URL = process.env.EXPO_PUBLIC_UPDATES_URL; // set only for EAS Update builds
const GOOGLE_SERVICES = process.env.GOOGLE_SERVICES_JSON; // FCM config file path (EAS file secret); unset locally

// Android pathPrefix is a plain string prefix, so '/p/' (not '/p') keeps /privacy and /portfolio in the browser.
const APP_LINK_PATHS = ['/p/', '/services', '/brief', '/ar/p/', '/ar/services', '/ar/brief'];

const config: ExpoConfig = {
  name: 'Vizo',
  slug: 'vizo',
  scheme: 'vizo',
  version: '0.1.0',
  orientation: 'portrait',
  userInterfaceStyle: 'automatic',
  icon: './assets/icon.png',
  // New Architecture and edge-to-edge are always on in SDK 58 (no flags).
  android: {
    package: 'qa.vizo.app',
    versionCode: 1,
    adaptiveIcon: {
      foregroundImage: './assets/adaptive-icon.png',
      monochromeImage: './assets/adaptive-icon.png',
      backgroundColor: BG,
    },
    // Sensitive client data: no cloud backup of the app's storage. Drop permissions libraries add but we never use.
    allowBackup: false,
    blockedPermissions: [
      'android.permission.READ_EXTERNAL_STORAGE',
      'android.permission.WRITE_EXTERNAL_STORAGE',
      'android.permission.SYSTEM_ALERT_WINDOW',
      'android.permission.RECORD_AUDIO',
    ],
    ...(GOOGLE_SERVICES ? { googleServicesFile: GOOGLE_SERVICES } : {}),
    intentFilters: [
      {
        action: 'VIEW',
        autoVerify: true,
        category: ['BROWSABLE', 'DEFAULT'],
        data: APP_LINK_PATHS.map((pathPrefix) => ({ scheme: 'https', host: HOST, pathPrefix })),
      },
    ],
  },
  web: { bundler: 'metro', output: 'single', favicon: './assets/favicon.png' }, // web is for visual QA only
  plugins: [
    'expo-router',
    ['expo-splash-screen', { backgroundColor: BG, image: './assets/splash-icon.png', imageWidth: 160 }],
    'expo-secure-store',
    'expo-localization',
    ['expo-notifications', { icon: './assets/notification-icon.png', color: ACCENT }],
    [
      'expo-build-properties',
      {
        android: {
          compileSdkVersion: 37, // SDK 58's Expo modules require compileSdk 37 (RN 0.88 default); targetSdk stays 36
          targetSdkVersion: 36,
          minSdkVersion: 24,
          enableMinifyInReleaseBuilds: true,
          enableShrinkResourcesInReleaseBuilds: true,
        },
      },
    ],
    ...(UPDATES_URL ? ['expo-updates'] : []),
  ],
  ...(UPDATES_URL ? { updates: { url: UPDATES_URL }, runtimeVersion: { policy: 'appVersion' as const } } : {}),
  experiments: { typedRoutes: true },
};

export default withCmake331(config);
