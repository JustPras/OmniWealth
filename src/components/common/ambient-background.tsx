import React from 'react';
import { View, StyleSheet, Animated } from 'react-native';
import { useTheme } from '../../theme/tokens';

interface AmbientBackgroundProps {
  scrollY?: Animated.Value;
  activeAssetClass?: 'CASH' | 'STOCK' | 'STOCKS' | 'CRYPTO' | 'ALL' | null;
}

/**
 * Apple HIG Layer 1 Content Canvas
 * Replaces glowing floating orbs with clean, power-efficient systemGroupedBackground.
 * Strictly opaque so content hierarchy and typography remain effortless to scan.
 */
export const AmbientBackground: React.FC<AmbientBackgroundProps> = React.memo(() => {
  const theme = useTheme();

  return (
    <View
      style={[
        StyleSheet.absoluteFill,
        { backgroundColor: theme.canvas },
      ]}
      pointerEvents="none"
    />
  );
});
