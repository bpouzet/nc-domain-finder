import {
  AndroidConfig,
  type ConfigPlugin,
  withAndroidManifest,
  withAppBuildGradle,
  withDangerousMod,
  withGradleProperties,
  withPlugins,
  withXcodeProject,
} from 'expo/config-plugins' ;
import type { ConfigContext } from 'expo/config' ;
import type { MyExpoConfig } from '@customTypes/expoConfig' ;
import expoBuildProperties from 'expo-build-properties/plugin' ;
import fs from 'node:fs' ;
import manifest from './package.json' ;
import path from 'node:path' ;

const IS_DEV = process.env.APP_ENV === 'development' ;
const IS_STAGING = process.env.APP_ENV === 'staging' ;

const withR8Optimize: ConfigPlugin = (config) => {
  config = withAppBuildGradle(config, (cfg) => {
    cfg.modResults.contents = cfg.modResults.contents.replace(
      '"proguard-android.txt"',
      '"proguard-android-optimize.txt"',
    ) ;
    return cfg ;
  }) ;
  return withGradleProperties(config, (cfg) => {
    cfg.modResults.push({
      key: 'android.r8.optimizedResourceShrinking',
      type: 'property',
      value: 'true',
    }) ;
    return cfg ;
  }) ;
} ;

const withIosReleaseOptimizations: ConfigPlugin = (config) => {
  config = withXcodeProject(config, (cfg) => {
    const configurations = cfg.modResults.pbxXCBuildConfigurationSection() ;
    for (const key of Object.keys(configurations)) {
      const entry = configurations[key] ;
      if (typeof entry === 'object' && entry.buildSettings && entry.name === 'Release') {
        entry.buildSettings.SWIFT_OPTIMIZATION_LEVEL = '"-Osize"' ;
        entry.buildSettings.ASSETCATALOG_COMPILER_OPTIMIZATION = 'space' ;
        entry.buildSettings.LLVM_LTO = 'YES_THIN' ;
      }
    }
    return cfg ;
  }) ;
  // Pods compilés depuis les sources : mêmes réglages via post_install
  return withDangerousMod(config, [
    'ios',
    (cfg) => {
      const podfilePath = path.join(cfg.modRequest.platformProjectRoot, 'Podfile') ;
      let contents = fs.readFileSync(podfilePath, 'utf8') ;
      if (!contents.includes('LLVM_LTO')) {
        contents = contents.replace(
          /post_install do \|installer\|/,
          `post_install do |installer|
    installer.pods_project.targets.each do |t|
      t.build_configurations.each do |bc|
        next unless bc.name == 'Release'
        bc.build_settings['LLVM_LTO'] = 'YES_THIN'
        bc.build_settings['SWIFT_OPTIMIZATION_LEVEL'] = '-Osize'
      end
    end`,
        ) ;
        fs.writeFileSync(podfilePath, contents) ;
      }
      return cfg ;
    },
  ]) ;
} ;

const withAllowBackupDisabled: ConfigPlugin = (config) =>
  withAndroidManifest(config, (cfg) => {
    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(cfg.modResults) ;
    app.$['android:allowBackup'] = 'false' ;
    return cfg ;
  }) ;


const buildProperties = expoBuildProperties({
  android: {
    // enableBundleCompression stays off: Android memory-maps an uncompressed bundle at startup,
    // and Play compresses the download anyway
    enableMinifyInReleaseBuilds: true,
    enableShrinkResourcesInReleaseBuilds: true,
    extraProguardRules: `
        # Play Console R8 : regroupe les classes renommables dans un seul package
        # (noms plus courts, dex plus compact) — les classes sous keep rules gardent leur package
        -repackageclasses`,
    // these decoders only serve React Native's <Image>, the app draws its images with expo-image
    gifEnabled: false,
    usePrecompiledHeaders: true, // experimental feature
    webpEnabled: false,
  },
}) ;

const VERSION = manifest.version ;
const PACKAGE = 'nc.domainFinder.app' + (IS_STAGING ? '.staging' : IS_DEV ? '.dev' : '') ;

const SPLASH = './assets/images/splash.png' ;
const ICON = './assets/images/' + (IS_DEV ? 'dev_' : '') + 'icon.png' ;
const ADAPTIVE_ICON = './assets/images/' + (IS_DEV ? 'dev_' : '') + 'adaptive-icon.png' ;

const BG_COLOR = '#194544' ;

export default ({ config }: ConfigContext): MyExpoConfig => withPlugins({
  ...config,
  android: {
    adaptiveIcon: {
      backgroundColor: BG_COLOR,
      foregroundImage: ADAPTIVE_ICON,
      monochromeImage: './assets/images/adaptive-monochrome-icon.png',
    },
    blockedPermissions: [],
    package: PACKAGE,
    permissions: [],
    // React Native only hooks predictive back on Android 16+, so enabling it here makes
    // the back button skip JS (and leave the app) on Android 13 to 15
    predictiveBackGestureEnabled: false,
    softwareKeyboardLayoutMode: 'pan',
  },
  experiments: {
    reactCompiler: true,
    //typedRoutes: true,
  },
  extra: {
    api: {
      key: process.env.API_KEY,
    },
    appEnv: process.env.APP_ENV,
    eas: {
      projectId: '9df8db98-43eb-41f6-a9e8-04873f919754',
    },
    sentry: {
      dsn: process.env.SENTRY_DSN,
    },
  },
  icon: ICON,
  ios: {
    bundleIdentifier: PACKAGE,
    entitlements: {
      'aps-environment': 'production',
    },
    icon: './assets/images/app.icon',
    infoPlist: {
      CFBundleAllowMixedLocalizations: true,
      CFBundleLocalizations: [ 'en', 'fr' ],
      ITSAppUsesNonExemptEncryption: false,
      LSApplicationQueriesSchemes: [ 'itms-apps' ],
    },
    privacyManifests: {
      NSPrivacyAccessedAPITypes: [
        {
          NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryUserDefaults',
          NSPrivacyAccessedAPITypeReasons: [ 'CA92.1' ],
        },
      ],
    },
    supportsTablet: true,
  },
  locales: {
    en: './assets/translations/en.json',
    fr: './assets/translations/fr.json',
  },
  name: 'NC Domain Finder' + (IS_STAGING ? ' (staging)' : IS_DEV ? '(dev)' : ''),
  orientation: 'portrait',
  platforms: [
    'android',
    'ios',
  ],
  plugins: [
    [
      '@sentry/react-native/expo',
      {
        organization: process.env.SENTRY_ORG,
        project: process.env.SENTRY_PROJECT,
        url: 'https://sentry.io/',
      },
    ],
    buildProperties,
    [
      'expo-calendar',
      {
        calendarPermission: false,
        remindersPermission: 'Remind you when the domain expires',
      },
    ],
    [
      'expo-font', {
        fonts: [ 'assets/fonts/SpaceMono-Regular.ttf' ],
      },
    ],
    [
      'expo-localization',
      {
        fallbackLocale: 'en',
        supportedLocales: [ 'en', 'fr' ],
      },
    ],
    'expo-image',
    'expo-router',
    [
      'expo-splash-screen',
      {
        backgroundColor: BG_COLOR,
        image: SPLASH,
      },
    ],
    [
      'expo-sqlite',
      {},
    ],
    'expo-status-bar',
    '@react-native-vector-icons/material-design-icons',
  ],
  primaryColor: BG_COLOR,
  runtimeVersion: {
    policy: 'sdkVersion',
  },
  scheme: 'nc-domain-finder',
  slug: 'nc-domain-finder',
  updates: {
    fallbackToCacheTimeout: 0,
    url: 'https://u.expo.dev/9df8db98-43eb-41f6-a9e8-04873f919754',
  },
  userInterfaceStyle: 'automatic',
  version: VERSION,
}, [
  withR8Optimize,
  withIosReleaseOptimizations,
  withAllowBackupDisabled,
  // withPlugins retourne le type élargi ExpoConfig mais ne modifie pas `extra`
]) as MyExpoConfig ;
