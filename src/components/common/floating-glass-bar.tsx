import React, { useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, Platform, ViewStyle, StyleProp } from 'react-native';
import { BlurView } from 'expo-blur';
import { useTheme, isDarkTheme, radius } from '../../theme/tokens';
import { useReduceMotion } from '../../utils/use-reduce-motion';

export interface FloatingGlassBarProps {
  visible: boolean;
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

/**
 * Animated floating action bar (Edit Mode bulk delete bar & Undo pill).
 * Springs cleanly up from above the tab dock; uses opaque elevated surface on Android
 * and translucent BlurView on iOS (`liquid-glass.md > React Native`).
 */
export const FloatingGlassBar: React.FC<FloatingGlassBarProps> = ({
  visible,
  children,
  style,
}) => {
  const theme = useTheme();
  const isDark = isDarkTheme(theme);
  const reduceMotion = useReduceMotion();

  const [rendered, setRendered] = useState(visible);
  const translateY = useRef(new Animated.Value(visible ? 0 : 72)).current;
  const opacity = useRef(new Animated.Value(visible ? 1 : 0)).current;
  const scale = useRef(new Animated.Value(visible ? 1 : 0.95)).current;

  useEffect(() => {
    if (visible) {
      setRendered(true);
      if (reduceMotion) {
        translateY.setValue(0);
        scale.setValue(1);
        Animated.timing(opacity, {
          toValue: 1,
          duration: 90,
          useNativeDriver: true,
        }).start();
        return;
      }

      Animated.parallel([
        Animated.spring(translateY, {
          toValue: 0,
          damping: 22,
          stiffness: 290,
          mass: 0.85,
          useNativeDriver: true,
        }),
        Animated.spring(scale, {
          toValue: 1,
          damping: 22,
          stiffness: 290,
          mass: 0.85,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 1,
          duration: 180,
          useNativeDriver: true,
        }),
      ]).start();
    } else if (rendered) {
      Animated.parallel([
        Animated.timing(translateY, {
          toValue: reduceMotion ? 0 : 60,
          duration: reduceMotion ? 80 : 170,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 0,
          duration: reduceMotion ? 80 : 150,
          useNativeDriver: true,
        }),
      ]).start(({ finished }) => {
        if (finished) setRendered(false);
      });
    }
  }, [visible, rendered, reduceMotion, translateY, opacity, scale]);

  if (!rendered) return null;

  const surfaceBg =
    Platform.OS === 'ios'
      ? isDark
        ? 'rgba(30, 30, 32, 0.88)'
        : 'rgba(255, 255, 255, 0.90)'
      : Platform.OS === 'web'
        ? theme.glass.frost
        : isDark
          ? '#242426'
          : '#FFFFFF';

  const borderCol = isDark ? 'rgba(255, 255, 255, 0.14)' : theme.cardBorder;

  return (
    <Animated.View
      pointerEvents={visible ? 'auto' : 'none'}
      style={[
        styles.bar,
        {
          backgroundColor: surfaceBg,
          borderColor: borderCol,
          opacity,
          transform: [{ translateY }, { scale }],
        },
        style,
      ]}
    >
      {Platform.OS === 'ios' && (
        <BlurView
          intensity={isDark ? 65 : 75}
          tint={isDark ? 'dark' : 'light'}
          style={StyleSheet.absoluteFill}
        />
      )}
      {children}
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  bar: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 92,
    minHeight: 56,
    borderRadius: radius.xl,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    overflow: 'hidden',
    elevation: 16,
  },
});
