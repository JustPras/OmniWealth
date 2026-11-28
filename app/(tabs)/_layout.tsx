import React, { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import { Tabs } from 'expo-router';
import {
  StyleSheet,
  View,
  Platform,
  useWindowDimensions,
  Animated,
  Pressable,
  Easing,
} from 'react-native';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { BlurView } from 'expo-blur';
import { Icon, IconName } from '../../src/components/common/icon';
import { triggerHaptic } from '../../src/utils/haptics';
import { useTheme, radius, shadow, motion, Theme, isDarkTheme } from '../../src/theme/tokens';

const TAB_ICONS: Record<string, IconName> = {
  index: 'LayoutDashboard',
  accounts: 'Landmark',
  portfolio: 'TrendingUp',
  sync: 'RefreshCw',
};

interface TabBarButtonProps {
  route: any;
  isFocused: boolean;
  onPress: () => void;
  onLongPress: () => void;
  label: string;
  theme: Theme;
}

const TabBarButton: React.FC<TabBarButtonProps> = React.memo(
  ({ route, isFocused, onPress, onLongPress, label, theme }) => {
    const pressScale = useRef(new Animated.Value(1)).current;

    const handlePressIn = useCallback(() => {
      Animated.spring(pressScale, {
        toValue: 0.94,
        tension: 240,
        friction: 18,
        useNativeDriver: true,
      }).start();
    }, [pressScale]);

    const handlePressOut = useCallback(() => {
      Animated.spring(pressScale, {
        toValue: 1,
        tension: 200,
        friction: 16,
        useNativeDriver: true,
      }).start();
    }, [pressScale]);

    const iconName: IconName = TAB_ICONS[route.name] || 'LayoutDashboard';
    const activeColor = theme.tint;
    const inactiveColor = theme.textMuted;

    return (
      <Pressable
        accessibilityRole="tab"
        accessibilityState={{ selected: isFocused }}
        accessibilityLabel={label}
        {...({
          role: 'tab',
          'aria-label': label,
        } as any)}
        onPress={onPress}
        onLongPress={onLongPress}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        style={styles.tabItemPressable}
      >
        <Animated.View
          style={[
            styles.tabItemContent,
            { transform: [{ scale: pressScale }] },
          ]}
        >
          <Icon
            name={iconName}
            size={20}
            color={isFocused ? activeColor : inactiveColor}
          />
          <Animated.Text
            numberOfLines={1}
            style={[
              styles.tabBarLabel,
              {
                color: isFocused ? activeColor : inactiveColor,
                fontWeight: isFocused ? '600' : '500',
              },
            ]}
          >
            {label}
          </Animated.Text>
        </Animated.View>
      </Pressable>
    );
  }
);

/**
 * Apple HIG Layer 2 Floating Liquid Glass Tab Bar
 * Per liquid-glass.md: "Floating tab bars use Liquid Glass on iOS/Web and clean translucent/opaque material on Android."
 */
const TabBarBackground = React.memo(({ theme, isDark }: { theme: Theme; isDark: boolean }) => {
  if (Platform.OS === 'web') {
    return (
      <View
        style={[
          StyleSheet.absoluteFill,
          {
            backgroundColor: theme.glass.frost,
            // @ts-ignore
            backdropFilter: 'blur(28px) saturate(180%)',
          },
        ]}
      />
    );
  }
  if (Platform.OS === 'android') {
    return (
      <View
        style={[
          StyleSheet.absoluteFill,
          {
            backgroundColor: isDark ? 'rgba(28, 28, 30, 0.96)' : 'rgba(255, 255, 255, 0.96)',
            borderRadius: radius.pill,
          },
        ]}
      />
    );
  }
  return <BlurView intensity={isDark ? 32 : 45} tint={isDark ? 'dark' : 'light'} style={StyleSheet.absoluteFill} />;
});

const LiquidGlassTabBar: React.FC<BottomTabBarProps> = ({
  state,
  descriptors,
  navigation,
  insets,
}) => {
  const theme = useTheme();
  const { width } = useWindowDimensions();
  const isSmallScreen = width < 375;
  const isDark = isDarkTheme(theme);

  const [rowWidth, setRowWidth] = useState(0);

  const currentPosition = useRef(new Animated.Value(state.index)).current;
  const previousIndex = useRef(state.index);

  const numTabs = state.routes.length;
  const effectiveWidth = rowWidth > 0 ? rowWidth : width - (isSmallScreen ? 24 : 32);
  const tabWidth = effectiveWidth / numTabs;

  const capsuleWidth = Math.max(tabWidth - 8, 56);
  const capsuleHeight = 52;
  const barHeight = 62;

  const getTabCenterX = useCallback(
    (index: number) => index * tabWidth + (tabWidth - capsuleWidth) / 2,
    [tabWidth, capsuleWidth]
  );

  useEffect(() => {
    const toIndex = state.index;
    if (previousIndex.current !== toIndex) {
      previousIndex.current = toIndex;
      Animated.spring(currentPosition, {
        toValue: toIndex,
        damping: 20,
        stiffness: 220,
        mass: 0.8,
        useNativeDriver: true,
      }).start();
    }
  }, [state.index, currentPosition]);

  const inputRange = useMemo(() => state.routes.map((_, i) => i), [numTabs]);
  const outputRange = useMemo(
    () => state.routes.map((_, i) => getTabCenterX(i)),
    [numTabs, getTabCenterX]
  );

  const translateX = currentPosition.interpolate({
    inputRange,
    outputRange,
    extrapolate: 'clamp',
  });

  return (
    <View
      style={[
        styles.tabBarContainer,
        {
          borderColor: isDark ? 'rgba(255, 255, 255, 0.14)' : 'rgba(0, 0, 0, 0.08)',
          bottom: Math.max(insets.bottom + 8, 16),
          left: isSmallScreen ? 12 : 16,
          right: isSmallScreen ? 12 : 16,
        },
        shadow.e1,
      ]}
    >
      <TabBarBackground theme={theme} isDark={isDark} />

      <View
        style={styles.tabRow}
        onLayout={(e) => {
          const w = e.nativeEvent.layout.width;
          if (w > 0 && Math.abs(w - rowWidth) > 1) {
            setRowWidth(w);
          }
        }}
      >
        {/* Clean Neutral Selection Pill (No neon gold glow or fake dots) */}
        <Animated.View
          pointerEvents="none"
          style={[
            styles.activePill,
            {
              width: capsuleWidth,
              height: capsuleHeight,
              top: (barHeight - capsuleHeight) / 2,
              backgroundColor: isDark
                ? 'rgba(255, 255, 255, 0.10)'
                : 'rgba(0, 0, 0, 0.05)',
              transform: [{ translateX }],
            },
          ]}
        />

        {state.routes.map((route, index) => {
          const { options } = descriptors[route.key];
          const isFocused = state.index === index;
          const label =
            options.tabBarLabel !== undefined
              ? String(options.tabBarLabel)
              : options.title !== undefined
              ? options.title
              : route.name;

          const onPress = () => {
            const event = navigation.emit({
              type: 'tabPress',
              target: route.key,
              canPreventDefault: true,
            });

            if (!isFocused && !event.defaultPrevented) {
              triggerHaptic('selection');
              navigation.navigate(route.name);
            }
          };

          const onLongPress = () => {
            navigation.emit({
              type: 'tabLongPress',
              target: route.key,
            });
          };

          return (
            <TabBarButton
              key={route.key}
              route={route}
              isFocused={isFocused}
              onPress={onPress}
              onLongPress={onLongPress}
              label={label}
              theme={theme}
            />
          );
        })}
      </View>
    </View>
  );
};

export default function TabsLayout() {
  return (
    <View style={{ flex: 1, backgroundColor: 'transparent' }}>
      <Tabs
        tabBar={(props) => <LiquidGlassTabBar {...props} />}
        screenOptions={{
          headerShown: false,
          animation: 'shift',
          sceneStyleInterpolator: ({ current }) => ({
            sceneStyle: {
              opacity: current.progress.interpolate({
                inputRange: [-1, 0, 1],
                outputRange: [0, 1, 0],
                extrapolate: 'clamp',
              }),
            },
          }),
          transitionSpec: {
            animation: 'timing',
            config: {
              duration: 180,
              easing: Easing.bezier(0.25, 0.1, 0.25, 1),
            },
          },
          lazy: false,
          freezeOnBlur: false,
        }}
      >
        <Tabs.Screen
          name="index"
          options={{
            title: 'Ringkasan',
          }}
        />
        <Tabs.Screen
          name="accounts"
          options={{
            title: 'Rekening',
          }}
        />
        <Tabs.Screen
          name="portfolio"
          options={{
            title: 'Portofolio',
          }}
        />
        <Tabs.Screen
          name="sync"
          options={{
            title: 'Sinkronisasi',
          }}
        />
      </Tabs>
    </View>
  );
}

const styles = StyleSheet.create({
  tabBarContainer: {
    position: 'absolute',
    height: 62,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    zIndex: 50,
  },
  tabRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    position: 'relative',
  },
  activePill: {
    position: 'absolute',
    left: 0,
    borderRadius: radius.pill,
  },
  tabItemPressable: {
    flex: 1,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 44,
    minHeight: 44,
  },
  tabItemContent: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  tabBarLabel: {
    fontSize: 10.5,
    letterSpacing: -0.1,
  },
});
