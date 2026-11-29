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
import Svg, { Path, Circle, Mask, G, Defs } from 'react-native-svg';
import { useTheme, isDarkTheme } from '../../theme/tokens';

let maskCounter = 0;

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const cubicOut = (t: number) => {
  const c = clamp01(t);
  return 1 - Math.pow(1 - c, 3);
};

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
 * Draws the center core first, then symmetrically sweeps bottom and upper arcs upward.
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
  const uid = useRef(++maskCounter).current;
  const initialDurationRef = useRef(duration);
  const onProgressRef = useRef(onProgress);
  const onFinishRef = useRef(onFinish);
  onProgressRef.current = onProgress;
  onFinishRef.current = onFinish;

  const [progress, setProgress] = useState(0);
  const progressAnim = useRef(new Animated.Value(0)).current;
  const spinAnim = useRef(new Animated.Value(0)).current;
  const finishedRef = useRef(false);

  useEffect(() => {
    const listenerId = progressAnim.addListener(({ value }) => {
      setProgress(value);
      onProgressRef.current?.(value);
    });

    if (mode === 'once') {
      finishedRef.current = false;
      progressAnim.setValue(0);
      const anim = Animated.timing(progressAnim, {
        toValue: 1,
        duration: initialDurationRef.current,
        easing: Easing.linear,
        useNativeDriver: false,
      });
      anim.start(({ finished }) => {
        if (finished && !finishedRef.current) {
          finishedRef.current = true;
          setTimeout(() => {
            onFinishRef.current?.();
          }, 120);
        }
      });
      return () => {
        progressAnim.removeListener(listenerId);
        anim.stop();
      };
    }

    progressAnim.setValue(0);
    const sweepLoop = Animated.loop(
      Animated.timing(progressAnim, {
        toValue: 1,
        duration,
        easing: Easing.linear,
        useNativeDriver: false,
      })
    );
    sweepLoop.start();

    return () => {
      progressAnim.removeListener(listenerId);
      sweepLoop.stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [progressAnim, mode]);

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

  const pDonut = cubicOut(progress / 0.34);
  const pWings = cubicOut((progress - 0.16) / 0.54);
  const donutDashOffset = 336.15 * (1 - pDonut);
  const outerDashOffset = 691.94 * (1 - pWings);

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

  const donutMaskId = `sweepDonut_${uid}`;
  const leftMaskId = `sweepLeft_${uid}`;
  const rightMaskId = `sweepRight_${uid}`;
  const bottomMaskId = `sweepBottom_${uid}`;

  return (
    <View style={{ width: size, height: size, opacity: loopFade }}>
      <Animated.View
        style={{
          width: size,
          height: size,
          transform: spin ? [{ rotate }] : undefined,
        }}
      >
        <Svg viewBox="190 190 644 644" width={size} height={size}>
          <Defs>
            <Mask id={donutMaskId}>
              <Circle
                cx="511.5"
                cy="511.5"
                r="53.5"
                fill="none"
                stroke="#FFFFFF"
                strokeWidth="56"
                strokeDasharray="336.15, 336.15"
                strokeDashoffset={donutDashOffset}
                rotation={-90}
                origin="511.5, 511.5"
                strokeLinecap="round"
              />
            </Mask>
            <Mask id={leftMaskId}>
              <Path
                d="M 512 732.25 A 220.25 220.25 0 0 1 512 291.75"
                fill="none"
                stroke="#FFFFFF"
                strokeWidth="110"
                strokeDasharray="691.94, 691.94"
                strokeDashoffset={outerDashOffset}
                strokeLinecap="round"
              />
            </Mask>
            <Mask id={rightMaskId}>
              <Path
                d="M 512 732.25 A 220.25 220.25 0 0 0 512 291.75"
                fill="none"
                stroke="#FFFFFF"
                strokeWidth="110"
                strokeDasharray="691.94, 691.94"
                strokeDashoffset={outerDashOffset}
                strokeLinecap="round"
              />
            </Mask>
            <Mask id={bottomMaskId}>
              <Path
                d="M 512 732.25 A 220.25 220.25 0 0 1 512 291.75"
                fill="none"
                stroke="#FFFFFF"
                strokeWidth="110"
                strokeDasharray="691.94, 691.94"
                strokeDashoffset={outerDashOffset}
                strokeLinecap="round"
              />
              <Path
                d="M 512 732.25 A 220.25 220.25 0 0 0 512 291.75"
                fill="none"
                stroke="#FFFFFF"
                strokeWidth="110"
                strokeDasharray="691.94, 691.94"
                strokeDashoffset={outerDashOffset}
                strokeLinecap="round"
              />
            </Mask>
          </Defs>

          {/* Center Donut */}
          <G mask={`url(#${donutMaskId})`}>
            <Path
              d="M 511.5 439.5 A 72 72 0 1 0 511.5 583.5 A 72 72 0 1 0 511.5 439.5 Z M 511.5 476.5 A 35 35 0 1 1 511.5 546.5 A 35 35 0 1 1 511.5 476.5 Z"
              fill={coreColor}
              fillRule="evenodd"
            />
          </G>

          {/* Bottom Convergence Arc */}
          <G mask={`url(#${bottomMaskId})`} opacity={color ? 0.95 : 1}>
            <Path
              d="M 647.2 728.6 A 256 256 0 0 1 375.8 728.6 L 413.7 667.9 A 184.5 184.5 0 0 0 609.3 667.9 Z"
              fill={bottomColor}
            />
          </G>

          {/* Upper Left Wing */}
          <G mask={`url(#${leftMaskId})`} opacity={color ? 0.8 : 1}>
            <Path
              d="M 482 257.2 L 482 329.4 A 184.5 184.5 0 0 0 384.5 645.3 L 335.3 697.2 A 256 256 0 0 1 482 257.2 Z"
              fill={wingLeftColor}
            />
          </G>

          {/* Upper Right Wing */}
          <G mask={`url(#${rightMaskId})`} opacity={color ? 0.6 : 1}>
            <Path
              d="M 541 329.4 L 541 257.2 A 256 256 0 0 1 687.7 697.2 L 638.5 645.3 A 184.5 184.5 0 0 0 541 329.4 Z"
              fill={wingRightColor}
            />
          </G>
        </Svg>
      </Animated.View>
    </View>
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
