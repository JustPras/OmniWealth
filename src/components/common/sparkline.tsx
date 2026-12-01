import React, { useState, useRef, useCallback } from 'react';
import {
  View,
  StyleSheet,
  StyleProp,
  ViewStyle,
  PanResponder,
  LayoutChangeEvent,
} from 'react-native';
import Svg, { Path, Defs, LinearGradient as SvgLinearGradient, Stop, Line, Circle } from 'react-native-svg';
import { useTheme } from '../../theme/tokens';
import { triggerHaptic } from '../../utils/haptics';

export interface ScrubPoint {
  val: number;
  label: string;
  changePct: number;
}

interface SparklineProps {
  data: number[];
  labels?: string[];
  isPositive?: boolean;
  height?: number;
  style?: StyleProp<ViewStyle>;
  interactive?: boolean;
  onScrub?: (point: ScrubPoint, index: number) => void;
  onScrubEnd?: () => void;
}

/**
 * Apple Swift Charts–Inspired Line & Area Chart with Interactive Touch Scrubbing
 * Replaces tiny stacked vertical bars with a crisp SVG line mark, subtle system reference rules,
 * dynamic Y-axis range, and live scrub indicator crosshair.
 */
export const Sparkline: React.FC<SparklineProps> = ({
  data,
  labels,
  isPositive = true,
  height = 84,
  style,
  interactive = false,
  onScrub,
  onScrubEnd,
}) => {
  const theme = useTheme();
  const [containerWidth, setContainerWidth] = useState(0);
  const [scrubIndex, setScrubIndex] = useState<number | null>(null);
  const lastHapticTime = useRef(0);

  const min = data.length > 0 ? Math.min(...data) : 0;
  const max = data.length > 0 ? Math.max(...data) : 1;
  const padding = (max - min) * 0.14 || 1;
  const plotMin = min - padding;
  const plotMax = max + padding;
  const range = plotMax - plotMin || 1;

  const handleLayout = (e: LayoutChangeEvent) => {
    setContainerWidth(e.nativeEvent.layout.width);
  };

  const handleTouch = useCallback(
    (locationX: number) => {
      if (!data.length || containerWidth <= 0 || !onScrub) return;
      const ratio = Math.max(0, Math.min(1, locationX / containerWidth));
      const clampedIdx = Math.round(ratio * (data.length - 1));

      if (clampedIdx !== scrubIndex) {
        setScrubIndex(clampedIdx);

        const now = Date.now();
        if (now - lastHapticTime.current > 40) {
          triggerHaptic('selection');
          lastHapticTime.current = now;
        }

        const pointVal = data[clampedIdx];
        const baseVal = data[0] || pointVal;
        const changePct = baseVal > 0 ? (pointVal - baseVal) / baseVal : 0;
        const label = labels && labels[clampedIdx] ? labels[clampedIdx] : `Titik ${clampedIdx + 1}`;

        onScrub({ val: pointVal, label, changePct }, clampedIdx);
      }
    },
    [data, labels, containerWidth, scrubIndex, onScrub]
  );

  const handleTouchRef = useRef(handleTouch);
  handleTouchRef.current = handleTouch;
  const onScrubEndRef = useRef(onScrubEnd);
  onScrubEndRef.current = onScrubEnd;
  const interactiveRef = useRef(interactive);
  interactiveRef.current = interactive;

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => interactiveRef.current,
      onMoveShouldSetPanResponder: () => interactiveRef.current,
      onPanResponderGrant: (evt) => handleTouchRef.current(evt.nativeEvent.locationX),
      onPanResponderMove: (evt) => handleTouchRef.current(evt.nativeEvent.locationX),
      onPanResponderRelease: () => {
        setScrubIndex(null);
        onScrubEndRef.current?.();
      },
      onPanResponderTerminate: () => {
        setScrubIndex(null);
        onScrubEndRef.current?.();
      },
    })
  ).current;

  if (!data || data.length === 0) return null;

  const strokeColor = isPositive ? theme.tint : theme.loss;
  const svgWidth = containerWidth > 0 ? containerWidth : 300;
  const svgHeight = height;

  const coords = data.map((val, i) => {
    const x = data.length > 1 ? (i / (data.length - 1)) * svgWidth : svgWidth / 2;
    const y = svgHeight - ((val - plotMin) / range) * (svgHeight - 10) - 5;
    return { x, y };
  });

  const linePath = coords
    .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
    .join(' ');

  const areaPath =
    coords.length > 1
      ? `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${svgHeight} L ${coords[0].x.toFixed(1)} ${svgHeight} Z`
      : '';

  const activeIdx = scrubIndex !== null ? scrubIndex : coords.length - 1;
  const activeCoord = coords[activeIdx];

  return (
    <View
      onLayout={handleLayout}
      {...(interactive ? panResponder.panHandlers : {})}
      style={[styles.container, { height }, style]}
    >
      {containerWidth > 0 && (
        <Svg width={svgWidth} height={svgHeight}>
          <Defs>
            <SvgLinearGradient id="swiftAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0%" stopColor={strokeColor} stopOpacity="0.20" />
              <Stop offset="100%" stopColor={strokeColor} stopOpacity="0.0" />
            </SvgLinearGradient>
          </Defs>

          {/* Subtle horizontal guide lines per charts.md */}
          <Line
            x1="0"
            y1={svgHeight * 0.25}
            x2={svgWidth}
            y2={svgHeight * 0.25}
            stroke={theme.hairline}
            strokeDasharray="3,3"
            strokeWidth="0.7"
          />
          <Line
            x1="0"
            y1={svgHeight * 0.65}
            x2={svgWidth}
            y2={svgHeight * 0.65}
            stroke={theme.hairline}
            strokeDasharray="3,3"
            strokeWidth="0.7"
          />

          {areaPath ? <Path d={areaPath} fill="url(#swiftAreaGrad)" /> : null}
          <Path
            d={linePath}
            fill="none"
            stroke={strokeColor}
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {scrubIndex !== null && activeCoord && (
            <Line
              x1={activeCoord.x}
              y1="0"
              x2={activeCoord.x}
              y2={svgHeight}
              stroke={theme.textMuted}
              strokeWidth="1"
            />
          )}

          {activeCoord && (
            <Circle
              cx={activeCoord.x}
              cy={activeCoord.y}
              r={scrubIndex !== null ? 4.5 : 3.5}
              fill={strokeColor}
              stroke={theme.card}
              strokeWidth="1.8"
            />
          )}
        </Svg>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    width: '100%',
    position: 'relative',
  },
});
