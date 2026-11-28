import React, { useState, useRef, useCallback, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  Animated,
  ViewStyle,
  StyleProp,
  Platform,
} from 'react-native';
import { triggerHaptic } from '../../utils/haptics';
import { useTheme, isDarkTheme } from '../../theme/tokens';

export interface LiquidSegmentItem<T extends string = string> {
  key: T;
  label: string;
  count?: number;
}

export interface LiquidSegmentControlProps<T extends string = string> {
  items: LiquidSegmentItem<T>[];
  activeKey: T;
  onSelect: (key: T) => void;
  style?: StyleProp<ViewStyle>;
  height?: number;
  fontSize?: number;
  compact?: boolean;
  hapticType?: 'selection' | 'light';
  accentColor?: string;
  activeTextColor?: string;
  inactiveTextColor?: string;
}

const SegmentButton: React.FC<{
  label: string;
  count?: number;
  isActive: boolean;
  onPress: () => void;
  fontSize: number;
  activeColor: string;
  inactiveColor: string;
}> = React.memo(({ label, count, isActive, onPress, fontSize, activeColor, inactiveColor }) => {
  const displayText = count !== undefined ? `${label} (${count})` : label;

  return (
    <Pressable
      onPress={onPress}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityState={{ selected: isActive }}
      style={styles.segmentButton}
    >
      <Text
        numberOfLines={1}
        style={[
          styles.segmentText,
          {
            fontSize,
            color: isActive ? activeColor : inactiveColor,
            fontWeight: isActive ? '600' : '500',
          },
        ]}
      >
        {displayText}
      </Text>
    </Pressable>
  );
});

/**
 * Apple HIG UISegmentedControl Implementation
 * Clean system track fill with solid sliding thumb capsule, no specular glare or neon dots.
 */
export function LiquidSegmentControl<T extends string = string>({
  items,
  activeKey,
  onSelect,
  style,
  height = 32,
  fontSize = 13,
  compact = false,
  hapticType = 'selection',
  activeTextColor,
  inactiveTextColor,
}: LiquidSegmentControlProps<T>) {
  const theme = useTheme();
  const isDark = isDarkTheme(theme);
  const [rowWidth, setRowWidth] = useState(0);

  const activeIndex = Math.max(
    0,
    items.findIndex((item) => item.key === activeKey)
  );

  const currentPosition = useRef(new Animated.Value(activeIndex)).current;
  const prevIndexRef = useRef(activeIndex);

  const numItems = items.length;
  const rowPadding = compact ? 2 : 2.5;
  const innerWidth = rowWidth > 0 ? rowWidth - rowPadding * 2 : 0;
  const itemWidth = innerWidth > 0 && numItems > 0 ? innerWidth / numItems : 50;
  const thumbHeight = height - rowPadding * 2;

  useEffect(() => {
    const toIndex = Math.max(
      0,
      items.findIndex((item) => item.key === activeKey)
    );
    if (prevIndexRef.current !== toIndex) {
      prevIndexRef.current = toIndex;
      Animated.spring(currentPosition, {
        toValue: toIndex,
        damping: 20,
        stiffness: 240,
        mass: 0.75,
        useNativeDriver: true,
      }).start();
    }
  }, [activeKey, items, currentPosition]);

  const inputRange = items.length > 1 ? items.map((_, i) => i) : [0, 1];
  const outputRange =
    items.length > 1
      ? items.map((_, i) => rowPadding + i * itemWidth)
      : [rowPadding, rowPadding];

  const translateX = currentPosition.interpolate({
    inputRange,
    outputRange,
    extrapolate: 'clamp',
  });

  const handlePress = useCallback(
    (key: T) => {
      if (key !== activeKey) {
        triggerHaptic(hapticType);
        onSelect(key);
      }
    },
    [activeKey, hapticType, onSelect]
  );

  const resolvedActiveText = activeTextColor || theme.text;
  const resolvedInactiveText = inactiveTextColor || theme.text;

  return (
    <View
      style={[
        styles.track,
        {
          height,
          borderRadius: compact ? 8 : 9,
          backgroundColor: theme.segBg,
          padding: rowPadding,
        },
        style,
      ]}
      onLayout={(e) => {
        const w = e.nativeEvent.layout.width;
        if (w > 0 && Math.abs(w - rowWidth) > 1) {
          setRowWidth(w);
        }
      }}
    >
      {rowWidth > 0 && (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.thumb,
            {
              width: itemWidth,
              height: thumbHeight,
              top: rowPadding,
              borderRadius: compact ? 6 : 7,
              backgroundColor: theme.segThumb,
              transform: [{ translateX }],
            },
            !isDark &&
              Platform.select({
                ios: {
                  shadowColor: '#000',
                  shadowOpacity: 0.12,
                  shadowRadius: 3,
                  shadowOffset: { width: 0, height: 1 },
                },
                android: { elevation: 2 },
                web: {
                  // @ts-ignore
                  boxShadow: '0 1px 3px rgba(0, 0, 0, 0.12)',
                },
              }),
          ]}
        />
      )}

      {items.map((item) => (
        <SegmentButton
          key={item.key}
          label={item.label}
          count={item.count}
          isActive={item.key === activeKey}
          onPress={() => handlePress(item.key)}
          fontSize={fontSize}
          activeColor={resolvedActiveText}
          inactiveColor={resolvedInactiveText}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    alignItems: 'center',
    position: 'relative',
  },
  thumb: {
    position: 'absolute',
    left: 0,
  },
  segmentButton: {
    flex: 1,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
    zIndex: 1,
  },
  segmentText: {
    letterSpacing: -0.1,
    textAlign: 'center',
  },
});
