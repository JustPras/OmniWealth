const fs = require('fs');
const path = require('path');
const { withMainApplication, withDangerousMod } = require('expo/config-plugins');

const PACKAGE_IMPORT = 'import com.omniwealth.nativeapp.theme.OmniThemeTransitionPackage';
const PACKAGE_ADD_LINE = 'packages.add(OmniThemeTransitionPackage())';

function applyThemeTransitionPackage(contents) {
  let next = contents;

  if (!next.includes(PACKAGE_IMPORT)) {
    next = next.replace(
      /(package\s+[\w.]+\s*\n)/,
      `$1\n${PACKAGE_IMPORT}\n`
    );
  }

  if (!next.includes('OmniThemeTransitionPackage()')) {
    next = next.replace(
      /(\bval packages\s*=\s*PackageList\(this\)\.packages[^\n]*\n)/,
      `$1            ${PACKAGE_ADD_LINE}\n`
    );
  }

  return next;
}

const withNativeThemeTransition = (config) => {
  config = withMainApplication(config, (modConfig) => {
    if (modConfig.modResults && typeof modConfig.modResults.contents === 'string') {
      modConfig.modResults.contents = applyThemeTransitionPackage(modConfig.modResults.contents);
    }
    return modConfig;
  });

  config = withDangerousMod(config, [
    'android',
    async (modConfig) => {
      const templateDir = path.join(__dirname, 'android-theme-transition');
      const packageSegments = (modConfig.android?.package || 'com.omniwealth.nativeapp').split('.');
      const targetDir = path.join(
        modConfig.modRequest.platformProjectRoot,
        'app',
        'src',
        'main',
        'java',
        ...packageSegments,
        'theme'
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

withNativeThemeTransition.applyThemeTransitionPackage = applyThemeTransitionPackage;
module.exports = withNativeThemeTransition;
