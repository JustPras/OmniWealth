import React, { useEffect, useRef } from 'react';
import { StyleSheet, Animated, Easing, useWindowDimensions } from 'react-native';
import Svg, { Defs, RadialGradient, Stop, Circle } from 'react-native-svg';
import { useThemeController } from '../../theme/tokens';

// Small fixed backing texture avoids allocating a ~2200px SVG bitmap on tap;
// GPU bilinear scaling also smooths the feathered radial edge across frames.
const BASE_SVG_SIZE = 256;

/**
 * Native iOS & Android feathered Blur-Circle theme reveal overlay.
 * Expands a soft-blurred radial circle from the tapped theme button `(x, y)`
 * across the viewport while seamlessly dissolving into the new theme palette.
 */
export const ThemeBlurOverlay: React.FC = () => {
  const { pendingNativeTransition, completeNativeTransition } = useThemeController();
  const { width, height } = useWindowDimensions();

  const scaleAnim = useRef(new Animated.Value(0.15)).current;
  const opacityAnim = useRef(new Animated.Value(0)).current;
  const committedRef = useRef(false);
  const dimensionsRef = useRef({ width, height });
  dimensionsRef.current = { width, height };

  useEffect(() => {
    if (!pendingNativeTransition) return;

    const { origin, onApplyTheme, onDone } = pendingNativeTransition;
    const { width: winW, height: winH } = dimensionsRef.current;
    const maxRadius = Math.max(
      Math.hypot(origin.x, origin.y),
      Math.hypot(winW - origin.x, origin.y),
      Math.hypot(origin.x, winH - origin.y),
      Math.hypot(winW - origin.x, winH - origin.y)
    );
    const startScale = Math.max(0.12, 36 / BASE_SVG_SIZE);
    const targetScale = Math.max(1.5, (maxRadius * 2.45) / BASE_SVG_SIZE);

    committedRef.current = false;
    scaleAnim.setValue(startScale);
    opacityAnim.setValue(0);

    const commitTimer = setTimeout(() => {
      if (!committedRef.current) {
        committedRef.current = true;
        onApplyTheme();
      }
    }, 185);

    const anim = Animated.parallel([
      Animated.timing(scaleAnim, {
        toValue: targetScale,
        duration: 460,
        easing: Easing.bezier(0.22, 1, 0.36, 1),
        useNativeDriver: true,
      }),
      Animated.sequence([
        Animated.timing(opacityAnim, {
          toValue: 0.94,
          duration: 90,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(opacityAnim, {
          toValue: 0,
          delay: 115,
          duration: 255,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]),
    ]);

    anim.start(({ finished }) => {
      if (!committedRef.current) {
        committedRef.current = true;
        onApplyTheme();
      }
      if (finished) {
        onDone();
      } else {
        completeNativeTransition();
      }
    });

    return () => {
      clearTimeout(commitTimer);
      anim.stop();
    };
  }, [pendingNativeTransition, scaleAnim, opacityAnim, completeNativeTransition]);

  if (!pendingNativeTransition) {
    return null;
  }

  const { origin, targetCanvas, key } = pendingNativeTransition;
  const gradId = `blurCircle_${key}`;

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        StyleSheet.absoluteFill,
        styles.overlayContainer,
        { opacity: opacityAnim },
      ]}
    >
      <Animated.View
        collapsable={false}
        style={{
          position: 'absolute',
          left: origin.x - BASE_SVG_SIZE / 2,
          top: origin.y - BASE_SVG_SIZE / 2,
          width: BASE_SVG_SIZE,
          height: BASE_SVG_SIZE,
          transform: [{ scale: scaleAnim }],
        }}
      >
        <Svg width={BASE_SVG_SIZE} height={BASE_SVG_SIZE} viewBox="0 0 100 100">
          <Defs>
            <RadialGradient id={gradId} cx="50%" cy="50%" r="50%">
              <Stop offset="0%" stopColor={targetCanvas} stopOpacity={1} />
              <Stop offset="48%" stopColor={targetCanvas} stopOpacity={0.96} />
              <Stop offset="74%" stopColor={targetCanvas} stopOpacity={0.68} />
              <Stop offset="90%" stopColor={targetCanvas} stopOpacity={0.22} />
              <Stop offset="100%" stopColor={targetCanvas} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Circle cx="50" cy="50" r="50" fill={`url(#${gradId})`} />
        </Svg>
      </Animated.View>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  overlayContainer: {
    zIndex: 9998,
    overflow: 'hidden',
  },
});
