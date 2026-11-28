const { withAppBuildGradle } = require('expo/config-plugins');

const RELEASE_SIGNING_BLOCK = `    signingConfigs {
        debug {
            storeFile file('debug.keystore')
            storePassword 'android'
            keyAlias 'androiddebugkey'
            keyPassword 'android'
        }
        release {
            def keystorePropsFile = rootProject.file('keystore.properties')
            def keystoreProps = new Properties()
            if (keystorePropsFile.exists()) {
                keystorePropsFile.withInputStream { keystoreProps.load(it) }
            }
            def storePath = System.getenv('OMNIWEALTH_UPLOAD_STORE_FILE') ?: keystoreProps.getProperty('storeFile')
            if (storePath) {
                storeFile file(storePath)
            }
            storePassword System.getenv('OMNIWEALTH_UPLOAD_STORE_PASSWORD') ?: keystoreProps.getProperty('storePassword')
            keyAlias System.getenv('OMNIWEALTH_UPLOAD_KEY_ALIAS') ?: keystoreProps.getProperty('keyAlias')
            keyPassword System.getenv('OMNIWEALTH_UPLOAD_KEY_PASSWORD') ?: keystoreProps.getProperty('keyPassword')
        }
    }`;

const RELEASE_GUARD_BLOCK = `
gradle.taskGraph.whenReady { taskGraph ->
    def isReleaseTask = taskGraph.allTasks.any { task ->
        task.name.toLowerCase().contains('release') &&
            (task.name.startsWith('assemble') || task.name.startsWith('bundle') || task.name.startsWith('package'))
    }
    if (isReleaseTask) {
        def rel = android.signingConfigs.findByName('release')
        if (!rel || !rel.storeFile || !rel.storeFile.exists() || !rel.storePassword || !rel.keyAlias || !rel.keyPassword) {
            throw new GradleException(
                'Release keystore is not configured. Create android/keystore.properties or set OMNIWEALTH_UPLOAD_STORE_FILE, OMNIWEALTH_UPLOAD_STORE_PASSWORD, OMNIWEALTH_UPLOAD_KEY_ALIAS, and OMNIWEALTH_UPLOAD_KEY_PASSWORD.'
            )
        }
    }
}
`;

function applyReleaseSigningGradle(contents) {
  let next = contents;

  next = next.replace(
    /    signingConfigs \{\s*debug \{[\s\S]*?\n        \}\n    \}/,
    RELEASE_SIGNING_BLOCK
  );

  next = next.replace(
    /(buildTypes \{[\s\S]*?release \{[\s\S]*?)signingConfig signingConfigs\.debug/,
    '$1signingConfig signingConfigs.release'
  );

  if (!next.includes('Release keystore is not configured.')) {
    next = next.replace(
      /(buildTypes \{[\s\S]*?\n    \})\n/,
      `$1\n${RELEASE_GUARD_BLOCK}`
    );
  }

  return next;
}

const withReleaseSigning = (config) =>
  withAppBuildGradle(config, (modConfig) => {
    if (modConfig.modResults && typeof modConfig.modResults.contents === 'string') {
      modConfig.modResults.contents = applyReleaseSigningGradle(modConfig.modResults.contents);
    }
    return modConfig;
  });

withReleaseSigning.applyReleaseSigningGradle = applyReleaseSigningGradle;
module.exports = withReleaseSigning;
