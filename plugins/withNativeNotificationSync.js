const fs = require('fs');
const path = require('path');
const {
  withAndroidManifest,
  withMainApplication,
  withDangerousMod,
} = require('expo/config-plugins');

const SERVICE_CLASS = '.notification.OmniNotificationListenerService';
const PACKAGE_IMPORT = 'import com.omniwealth.nativeapp.notification.OmniNotificationSyncPackage';
const PACKAGE_ADD_LINE = 'packages.add(OmniNotificationSyncPackage())';

function applyNotificationSyncPackage(contents) {
  let next = contents;

  if (!next.includes(PACKAGE_IMPORT)) {
    next = next.replace(
      /(package\s+[\w.]+\s*\n)/,
      `$1\n${PACKAGE_IMPORT}\n`
    );
  }

  if (!next.includes('OmniNotificationSyncPackage()')) {
    next = next.replace(
      /(\bval packages\s*=\s*PackageList\(this\)\.packages[^\n]*\n)/,
      `$1            ${PACKAGE_ADD_LINE}\n`
    );
  }

  return next;
}

function applyNotificationServiceToManifest(androidManifest) {
  const application = androidManifest?.manifest?.application?.[0];
  if (!application) return androidManifest;

  if (!Array.isArray(application.service)) {
    application.service = [];
  }

  const alreadyExists = application.service.some(
    (svc) => svc?.$?.['android:name'] === SERVICE_CLASS
  );

  if (!alreadyExists) {
    application.service.push({
      $: {
        'android:name': SERVICE_CLASS,
        'android:label': '@string/app_name',
        'android:permission': 'android.permission.BIND_NOTIFICATION_LISTENER_SERVICE',
        'android:exported': 'true',
      },
      'intent-filter': [
        {
          action: [
            {
              $: {
                'android:name': 'android.service.notification.NotificationListenerService',
              },
            },
          ],
        },
      ],
      'meta-data': [
        {
          $: {
            'android:name': 'android.service.notification.default_filter_types',
            'android:value': 'conversations|alerting|silent',
          },
        },
      ],
    });
  }

  return androidManifest;
}

const withNativeNotificationSync = (config) => {
  config = withAndroidManifest(config, (modConfig) => {
    modConfig.modResults = applyNotificationServiceToManifest(modConfig.modResults);
    return modConfig;
  });

  config = withMainApplication(config, (modConfig) => {
    if (modConfig.modResults && typeof modConfig.modResults.contents === 'string') {
      modConfig.modResults.contents = applyNotificationSyncPackage(modConfig.modResults.contents);
    }
    return modConfig;
  });

  config = withDangerousMod(config, [
    'android',
    async (modConfig) => {
      const templateDir = path.join(__dirname, 'android-notification-sync');
      const packageSegments = (modConfig.android?.package || 'com.omniwealth.nativeapp').split('.');
      const targetDir = path.join(
        modConfig.modRequest.platformProjectRoot,
        'app',
        'src',
        'main',
        'java',
        ...packageSegments,
        'notification'
      );

      fs.mkdirSync(targetDir, { recursive: true });
      const files = fs.readdirSync(templateDir).filter((file) => file.endsWith('.kt'));
      for (const file of files) {
        fs.copyFileSync(path.join(templateDir, file), path.join(targetDir, file));
      }

      return modConfig;
    },
  ]);

  return config;
};

withNativeNotificationSync.applyNotificationSyncPackage = applyNotificationSyncPackage;
withNativeNotificationSync.applyNotificationServiceToManifest = applyNotificationServiceToManifest;
module.exports = withNativeNotificationSync;
