import React from 'react';
import { View, Text, StyleSheet, ViewStyle, StyleProp } from 'react-native';
import { space, useTheme } from '../../theme/tokens';
import { NexusSweepLogo } from './logo-loader';

export interface LuxuryLoaderProps {
  title?: string;
  subtitle?: string;
  fullscreen?: boolean;
  isHydrated?: boolean;
  onFinish?: () => void;
  style?: StyleProp<ViewStyle>;
}

/**
 * Apple-Style Startup Loader using Ring Sweep logo animation.
 */
export const LuxuryLoader: React.FC<LuxuryLoaderProps> = ({
  title = 'OmniWealth',
  subtitle,
  fullscreen = false,
  isHydrated = true,
  onFinish,
  style,
}) => {
  const theme = useTheme();

  return (
    <View style={[styles.container, fullscreen && styles.fullscreen, style]}>
      <View style={styles.contentWrapper}>
        <View style={styles.logoStage}>
          <NexusSweepLogo
            size={92}
            mode="once"
            duration={isHydrated ? 1150 : 1650}
            onFinish={onFinish}
          />
        </View>

        <Text style={[styles.brandTitle, { color: theme.text }]}>{title}</Text>
        {subtitle ? (
          <Text style={[styles.statusText, { color: theme.textMuted }]}>{subtitle}</Text>
        ) : null}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: space.lg,
  },
  fullscreen: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'transparent',
    zIndex: 999,
  },
  contentWrapper: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoStage: {
    width: 96,
    height: 96,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: space.md,
  },
  brandTitle: {
    fontSize: 22,
    fontWeight: '700',
    letterSpacing: -0.4,
  },
  statusText: {
    fontSize: 13,
    fontWeight: '400',
    textAlign: 'center',
    marginTop: 4,
  },
});
