const { withGradleProperties } = require('expo/config-plugins');

const ARM_ONLY_ARCHS = 'armeabi-v7a,arm64-v8a';

/**
 * Filter Android native ABI targets to ARM-only (32-bit + 64-bit) so release APKs
 * omit x86/x86_64 emulator binaries and shrink by ~36 MB without losing real-device support.
 */
function applyArmArchitecturesGradleProperties(properties) {
  const list = Array.isArray(properties) ? [...properties] : [];
  let updated = false;

  for (let i = 0; i < list.length; i++) {
    if (list[i]?.type === 'property' && list[i]?.key === 'reactNativeArchitectures') {
      list[i] = { ...list[i], value: ARM_ONLY_ARCHS };
      updated = true;
    }
  }

  if (!updated) {
    list.push({
      type: 'property',
      key: 'reactNativeArchitectures',
      value: ARM_ONLY_ARCHS,
    });
  }

  return list;
}

const withArmArchitecturesOnly = (config) =>
  withGradleProperties(config, (modConfig) => {
    modConfig.modResults = applyArmArchitecturesGradleProperties(modConfig.modResults);
    return modConfig;
  });

withArmArchitecturesOnly.ARM_ONLY_ARCHS = ARM_ONLY_ARCHS;
withArmArchitecturesOnly.applyArmArchitecturesGradleProperties = applyArmArchitecturesGradleProperties;
module.exports = withArmArchitecturesOnly;
