import type { ExpoConfig } from 'expo/config';
import fs from "node:fs";

// Secrets and per-environment values come from the environment (see app/.env.example).
const googleServicesFile = process.env.GOOGLE_SERVICES_JSON ?? './google-services.json';
const iosGoogleServicesFile = process.env.GOOGLE_SERVICES_PLIST ?? './GoogleService-Info.plist';

const config: ExpoConfig = {
  name: 'Jaivorg',
  slug: 'jaivorg',
  scheme: 'jaivorg',
  version: '1.0.0',
  orientation: 'portrait',
  icon: './assets/icon.png',
  userInterfaceStyle: 'light',
  android: {
    package: 'org.jaivorg.app',
    versionCode: 1,
    adaptiveIcon: { foregroundImage: './assets/adaptive-icon.png', backgroundColor: '#FFFFFF' },
    permissions: ['ACCESS_COARSE_LOCATION', 'ACCESS_FINE_LOCATION', 'CAMERA', 'POST_NOTIFICATIONS'],
    ...(fs.existsSync(googleServicesFile) ? { googleServicesFile } : {}),
  },
  ios: {
    bundleIdentifier: 'org.jaivorg.app',
    supportsTablet: true,
    ...(fs.existsSync(iosGoogleServicesFile) ? { googleServicesFile: iosGoogleServicesFile } : {}),
    infoPlist: { ITSAppUsesNonExemptEncryption: false },
  },
  web: { favicon: './assets/favicon.png', name: 'Jaivorg Admin', bundler: 'metro' },
  plugins: [
    'expo-localization',
    'expo-secure-store',
    'expo-font',
    'expo-image',
    '@react-native-community/datetimepicker',
    'expo-web-browser',
    ['expo-splash-screen', { image: './assets/splash-icon.png', imageWidth: 200, backgroundColor: '#FFFFFF' }],
    ['expo-notifications', { icon: './assets/adaptive-icon.png', color: '#5B8C3A' }],
    ['expo-location', { locationWhenInUsePermission: 'Jaivorg uses your location to pin your food forest and show food forests near you.' }],
    ['expo-image-picker', { cameraPermission: 'Jaivorg uses the camera to photograph your food forest.', photosPermission: 'Jaivorg lets you choose photos of your food forest.' }],
    [
      'react-native-maps',
      { androidGoogleMapsApiKey: process.env.GOOGLE_MAPS_ANDROID_API_KEY ?? '', iosGoogleMapsApiKey: process.env.GOOGLE_MAPS_IOS_API_KEY ?? '' },
    ],
  ],
  extra: { eas: { projectId: process.env.EAS_PROJECT_ID } },
};

export default config;
