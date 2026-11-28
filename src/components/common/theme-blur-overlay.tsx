import React, { useEffect, useRef } from 'react';
import { StyleSheet, Animated, Easing, useWindowDimensions } from 'react-native';
import Svg, { Defs, RadialGradient, Stop, Circle } from 'react-native-svg';
import { useThemeController } from '../../theme/tokens';

/**
 * Native iOS & Android feathered Blur-Circle theme reveal overlay.
 * Expands a soft-blurred radial circle from the tapped theme button `(x, y)`
 * across the viewport while committing the new theme palette at full coverage.
 */
export const ThemeBlurOverlay: React.FC = () => {
  const { pendingNativeTransition, completeNativeTransition } = useThemeController();
  const { width, height } = useWindowDimensions();

  const scaleAnim = useRef(new Animated.Value(0.01)).current;
  const opacityAnim = useRef(new Animated.Value(0)).current;
  const committedRef = useRef(false);

  useEffect(() => {
    if (!pendingNativeTransition) return;

    committedRef.current = false;
    scaleAnim.setValue(0.01);
    opacityAnim.setValue(1);

    const { onApplyTheme, onDone } = pendingNativeTransition;

    const commitTimer = setTimeout(() => {
      if (!committedRef.current) {
        committedRef.current = true;
        onApplyTheme();
      }
    }, 260);

    const anim = Animated.sequence([
      Animated.timing(scaleAnim, {
        toValue: 1,
        duration: 420,
        easing: Easing.bezier(0.22, 1, 0.36, 1),
        useNativeDriver: true,
      }),
      Animated.timing(opacityAnim, {
        toValue: 0,
        duration: 240,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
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
  const maxRadius = Math.max(
    Math.hypot(origin.x, origin.y),
    Math.hypot(width - origin.x, origin.y),
    Math.hypot(origin.x, height - origin.y),
    Math.hypot(width - origin.x, height - origin.y)
  );
  const diameter = Math.ceil(maxRadius * 2.35);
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
        style={{
          position: 'absolute',
          left: origin.x - diameter / 2,
          top: origin.y - diameter / 2,
          width: diameter,
          height: diameter,
          transform: [{ scale: scaleAnim }],
        }}
      >
        <Svg width={diameter} height={diameter} viewBox="0 0 100 100">
          <Defs>
            <RadialGradient id={gradId} cx="50%" cy="50%" r="50%">
              <Stop offset="0%" stopColor={targetCanvas} stopOpacity={1} />
              <Stop offset="76%" stopColor={targetCanvas} stopOpacity={0.98} />
              <Stop offset="90%" stopColor={targetCanvas} stopOpacity={0.58} />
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
