const fs = require('fs');
const path = require('path');
const {
  withDangerousMod,
  withAndroidColors,
  withAndroidColorsNight,
  withAndroidStyles,
  AndroidConfig,
} = require('expo/config-plugins');

const IC_LAUNCHER_BG_XML = `<layer-list xmlns:android="http://schemas.android.com/apk/res/android">
  <item android:drawable="@color/splashscreen_background"/>
</layer-list>
`;

const TRANSPARENT_SPLASH_ICON_XML = `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
  <solid android:color="@android:color/transparent"/>
</shape>
`;

const VALUES_V31_STYLES_XML = `<resources>
  <style name="Theme.App.SplashScreen" parent="AppTheme">
    <item name="android:windowBackground">@color/splashscreen_background</item>
    <item name="android:windowSplashScreenBackground">@color/splashscreen_background</item>
    <item name="android:windowSplashScreenAnimatedIcon">@drawable/transparent_splash_icon</item>
  </style>
</resources>
`;

/**
 * Removes the static native OS splash logo on both Android < 12 and Android 12+ (API 31+)
 * so cold start transitions directly into the React Native Ring Sweep SVG animation from 0.
 */
const withCleanNativeSplash = (config) => {
  config = withAndroidColors(config, (modConfig) => {
    modConfig.modResults = AndroidConfig.Colors.assignColorValue(modConfig.modResults, {
      name: 'splashscreen_background',
      value: '#F2F2F7',
    });
    modConfig.modResults = AndroidConfig.Colors.assignColorValue(modConfig.modResults, {
      name: 'activityBackground',
      value: '#F2F2F7',
    });
    return modConfig;
  });

  config = withAndroidColorsNight(config, (modConfig) => {
    modConfig.modResults = AndroidConfig.Colors.assignColorValue(modConfig.modResults, {
      name: 'splashscreen_background',
      value: '#000000',
    });
    modConfig.modResults = AndroidConfig.Colors.assignColorValue(modConfig.modResults, {
      name: 'activityBackground',
      value: '#000000',
    });
    return modConfig;
  });

  config = withAndroidStyles(config, (modConfig) => {
    const styles = modConfig.modResults?.resources?.style || [];
    const appTheme = styles.find((s) => s?.$?.name === 'AppTheme');
    if (appTheme) {
      appTheme.$.parent = 'Theme.AppCompat.DayNight.NoActionBar';
      if (Array.isArray(appTheme.item)) {
        for (const item of appTheme.item) {
          if (item?.$?.name === 'android:colorBackground' || item?.$?.name === 'android:statusBarColor') {
            item._ = '@color/activityBackground';
          }
        }
      }
    }
    return modConfig;
  });

  return withDangerousMod(config, [
    'android',
    async (modConfig) => {
      const resDir = path.join(
        modConfig.modRequest.platformProjectRoot,
        'app',
        'src',
        'main',
        'res'
      );

      const drawableDir = path.join(resDir, 'drawable');
      const valuesV31Dir = path.join(resDir, 'values-v31');

      fs.mkdirSync(drawableDir, { recursive: true });
      fs.mkdirSync(valuesV31Dir, { recursive: true });

      fs.writeFileSync(
        path.join(drawableDir, 'ic_launcher_background.xml'),
        IC_LAUNCHER_BG_XML,
        'utf8'
      );
      fs.writeFileSync(
        path.join(drawableDir, 'transparent_splash_icon.xml'),
        TRANSPARENT_SPLASH_ICON_XML,
        'utf8'
      );
      fs.writeFileSync(
        path.join(valuesV31Dir, 'styles.xml'),
        VALUES_V31_STYLES_XML,
        'utf8'
      );

      return modConfig;
    },
  ]);
};

module.exports = withCleanNativeSplash;
