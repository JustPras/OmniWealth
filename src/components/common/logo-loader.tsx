import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Animated,
  Easing,
  StyleProp,
  ViewStyle,
} from 'react-native';
import Svg, { Path, Circle } from 'react-native-svg';
import { useTheme, isDarkTheme } from '../../theme/tokens';

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const cubicOut = (t: number) => {
  const c = clamp01(t);
  return 1 - Math.pow(1 - c, 3);
};

// Arc geometry derived directly from the Rupya Convergence Nexus emblem (center 511.5, 511.5)
const DONUT_CIRCUMFERENCE = 336.15;
const BOTTOM_HALF_ARC_LEN = 123.1;
const WING_ARC_LEN = 495.2;

export interface NexusSweepLogoProps {
  size?: number;
  mode?: 'loop' | 'once';
  duration?: number;
  spin?: boolean;
  color?: string;
  onProgress?: (progress: number) => void;
  onFinish?: () => void;
}

/**
 * Core animated Nexus SVG using Style #2 (Ring Sweep).
 * Draws directly with stroked SVG arcs (no heavy offscreen <Mask> layers) and delta-clamped frames
 * so the sweep smoothly unfolds on Android & Web even during cold-start hydration.
 */
export const NexusSweepLogo: React.FC<NexusSweepLogoProps> = ({
  size = 48,
  mode = 'loop',
  duration = 2200,
  spin = false,
  color,
  onProgress,
  onFinish,
}) => {
  const theme = useTheme();
  const isDark = isDarkTheme(theme);
  const initialDurationRef = useRef(duration);
  const onProgressRef = useRef(onProgress);
  const onFinishRef = useRef(onFinish);
  onProgressRef.current = onProgress;
  onFinishRef.current = onFinish;

  const [progress, setProgress] = useState(0);
  const spinAnim = useRef(new Animated.Value(0)).current;
  const entranceOpacity = useRef(new Animated.Value(mode === 'once' ? 0.01 : 1)).current;
  const entranceScale = useRef(new Animated.Value(mode === 'once' ? 0.92 : 1)).current;
  const finishedRef = useRef(false);

  const donutRef = useRef<any>(null);
  const bottomLeftRef = useRef<any>(null);
  const bottomRightRef = useRef<any>(null);
  const wingLeftRef = useRef<any>(null);
  const wingRightRef = useRef<any>(null);

  useEffect(() => {
    let mounted = true;
    let rafId: number | null = null;
    let finishTimer: ReturnType<typeof setTimeout> | null = null;
    let startTs = 0;

    const applyDirectSvgFrame = (p: number): boolean => {
      const dRef = donutRef.current;
      if (!dRef || typeof dRef.setNativeProps !== 'function') {
        return false;
      }
      const pd = cubicOut(p / 0.36);
      const pb = cubicOut((p - 0.14) / 0.34);
      const pw = cubicOut((p - 0.32) / 0.62);

      dRef.setNativeProps({
        strokeDashoffset: DONUT_CIRCUMFERENCE * (1 - pd),
        strokeOpacity: pd > 0.005 ? 1 : 0,
      });
      const bOffset = BOTTOM_HALF_ARC_LEN * (1 - pb);
      const bOpacity = pb > 0.005 ? (color ? 0.95 : 1) : 0;
      bottomLeftRef.current?.setNativeProps?.({ strokeDashoffset: bOffset, strokeOpacity: bOpacity });
      bottomRightRef.current?.setNativeProps?.({ strokeDashoffset: bOffset, strokeOpacity: bOpacity });

      const wOffset = WING_ARC_LEN * (1 - pw);
      wingLeftRef.current?.setNativeProps?.({
        strokeDashoffset: wOffset,
        strokeOpacity: pw > 0.005 ? (color ? 0.8 : 1) : 0,
      });
      wingRightRef.current?.setNativeProps?.({
        strokeDashoffset: wOffset,
        strokeOpacity: pw > 0.005 ? (color ? 0.6 : 1) : 0,
      });
      return true;
    };

    if (mode === 'once') {
      finishedRef.current = false;
      if (!applyDirectSvgFrame(0)) {
        setProgress(0);
      }
      Animated.parallel([
        Animated.timing(entranceOpacity, {
          toValue: 1,
          duration: 150,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(entranceScale, {
          toValue: 1,
          duration: 200,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]).start();

      const totalMs = Math.max(600, initialDurationRef.current);
      const tick = (ts: number) => {
        if (!mounted) return;
        if (startTs === 0) {
          startTs = ts;
        }
        // Track real wall-clock elapsed time so JS hydration work never stretches sweep into slow-motion
        const p = clamp01((ts - startTs) / totalMs);
        if (!applyDirectSvgFrame(p)) {
          setProgress(p);
        }
        onProgressRef.current?.(p);

        if (p < 1) {
          rafId = requestAnimationFrame(tick);
        } else if (!finishedRef.current) {
          finishedRef.current = true;
          finishTimer = setTimeout(() => {
            if (mounted) onFinishRef.current?.();
          }, 80);
        }
      };

      const bootRaf = requestAnimationFrame(tick);

      return () => {
        mounted = false;
        cancelAnimationFrame(bootRaf);
        if (rafId !== null) cancelAnimationFrame(rafId);
        if (finishTimer) clearTimeout(finishTimer);
      };
    }

    const loopMs = Math.max(900, duration);
    const loopTick = (ts: number) => {
      if (!mounted) return;
      if (startTs === 0) {
        startTs = ts;
      }
      const p = clamp01(((ts - startTs) % loopMs) / loopMs);
      if (!applyDirectSvgFrame(p)) {
        setProgress(p);
      }
      onProgressRef.current?.(p);
      rafId = requestAnimationFrame(loopTick);
    };
    rafId = requestAnimationFrame(loopTick);

    return () => {
      mounted = false;
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, [mode, duration, color, entranceOpacity, entranceScale]);

  useEffect(() => {
    if (!spin) {
      spinAnim.setValue(0);
      return;
    }
    spinAnim.setValue(0);
    const spinLoop = Animated.loop(
      Animated.timing(spinAnim, {
        toValue: 1,
        duration: 1800,
        easing: Easing.linear,
        useNativeDriver: true,
      })
    );
    spinLoop.start();
    return () => {
      spinLoop.stop();
    };
  }, [spin, spinAnim]);

  const pDonut = cubicOut(progress / 0.36);
  const pBottom = cubicOut((progress - 0.14) / 0.34);
  const pWings = cubicOut((progress - 0.32) / 0.62);

  const donutDashOffset = DONUT_CIRCUMFERENCE * (1 - pDonut);
  const bottomDashOffset = BOTTOM_HALF_ARC_LEN * (1 - pBottom);
  const wingDashOffset = WING_ARC_LEN * (1 - pWings);

  const loopFade =
    mode === 'loop' && progress > 0.86
      ? 0.14 + 0.86 * clamp01(1 - (progress - 0.86) / 0.14)
      : 1;

  const coreColor = color || theme.tint;
  const bottomColor = color || theme.tint;
  const wingLeftColor = color || theme.text;
  const wingRightColor =
    color || (isDark ? 'rgba(255, 255, 255, 0.82)' : 'rgba(28, 28, 30, 0.78)');

  const rotate = spinAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  return (
    <Animated.View
      style={{
        width: size,
        height: size,
        opacity: mode === 'once' ? entranceOpacity : loopFade,
        transform: mode === 'once' ? [{ scale: entranceScale }] : undefined,
      }}
    >
      <Animated.View
        style={{
          width: size,
          height: size,
          transform: spin ? [{ rotate }] : undefined,
        }}
      >
        <Svg viewBox="190 190 644 644" width={size} height={size}>
          {/* Center Donut */}
          <Circle
            ref={donutRef}
            cx="511.5"
            cy="511.5"
            r="53.5"
            fill="none"
            stroke={coreColor}
            strokeWidth="37"
            strokeOpacity={pDonut > 0.005 ? 1 : 0}
            strokeDasharray={`${DONUT_CIRCUMFERENCE} ${DONUT_CIRCUMFERENCE}`}
            strokeDashoffset={donutDashOffset}
            rotation={-90}
            origin="511.5, 511.5"
            strokeLinecap="butt"
          />

          {/* Bottom Convergence Arc (sweeps outward symmetrically from bottom center) */}
          <Path
            ref={bottomLeftRef}
            d="M 511.5 731.75 A 220.25 220.25 0 0 1 394.8 698.3"
            fill="none"
            stroke={bottomColor}
            strokeWidth="71.5"
            strokeOpacity={pBottom > 0.005 ? (color ? 0.95 : 1) : 0}
            strokeDasharray={`${BOTTOM_HALF_ARC_LEN} ${BOTTOM_HALF_ARC_LEN}`}
            strokeDashoffset={bottomDashOffset}
            strokeLinecap="butt"
          />
          <Path
            ref={bottomRightRef}
            d="M 511.5 731.75 A 220.25 220.25 0 0 0 628.2 698.3"
            fill="none"
            stroke={bottomColor}
            strokeWidth="71.5"
            strokeOpacity={pBottom > 0.005 ? (color ? 0.95 : 1) : 0}
            strokeDasharray={`${BOTTOM_HALF_ARC_LEN} ${BOTTOM_HALF_ARC_LEN}`}
            strokeDashoffset={bottomDashOffset}
            strokeLinecap="butt"
          />

          {/* Upper Left Wing */}
          <Path
            ref={wingLeftRef}
            d="M 359.9 671.3 A 220.25 220.25 0 0 1 482.0 293.2"
            fill="none"
            stroke={wingLeftColor}
            strokeWidth="71.5"
            strokeOpacity={pWings > 0.005 ? (color ? 0.8 : 1) : 0}
            strokeDasharray={`${WING_ARC_LEN} ${WING_ARC_LEN}`}
            strokeDashoffset={wingDashOffset}
            strokeLinecap="butt"
          />

          {/* Upper Right Wing */}
          <Path
            ref={wingRightRef}
            d="M 663.1 671.3 A 220.25 220.25 0 0 0 541.0 293.2"
            fill="none"
            stroke={wingRightColor}
            strokeWidth="71.5"
            strokeOpacity={pWings > 0.005 ? (color ? 0.6 : 1) : 0}
            strokeDasharray={`${WING_ARC_LEN} ${WING_ARC_LEN}`}
            strokeDashoffset={wingDashOffset}
            strokeLinecap="butt"
          />
        </Svg>
      </Animated.View>
    </Animated.View>
  );
};

export interface LogoLoaderProps {
  size?: number;
  label?: string;
  showHalo?: boolean;
  style?: StyleProp<ViewStyle>;
}

/**
 * Inline Logo Loading Card Indicator (Ring Sweep + smooth orbital spin)
 */
export const LogoLoader: React.FC<LogoLoaderProps> = ({
  size = 44,
  label,
  style,
}) => {
  const theme = useTheme();

  return (
    <View style={[styles.wrapper, style]}>
      <NexusSweepLogo size={size} mode="loop" duration={2100} spin />
      {label ? (
        <Text style={[styles.label, { color: theme.textMuted }]}>{label}</Text>
      ) : null}
    </View>
  );
};

export interface LogoSpinnerProps {
  size?: number;
  color?: string;
}

/**
 * Compact Logo Spinner replacing generic OS ActivityIndicator in buttons & modals.
 */
export const LogoSpinner: React.FC<LogoSpinnerProps> = ({
  size = 20,
  color,
}) => {
  return <NexusSweepLogo size={size} mode="loop" duration={1600} spin color={color} />;
};

const styles = StyleSheet.create({
  wrapper: {
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  label: {
    marginTop: 10,
    fontSize: 13,
    fontWeight: '500',
    textAlign: 'center',
  },
});

export default LogoLoader;
