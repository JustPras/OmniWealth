import React, { useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  Animated,
  Easing,
  Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BlurView } from 'expo-blur';
import { Icon } from '../common/icon';
import { LogoIcon } from '../common/logo';
import { LiquidSegmentControl } from '../common/liquid-segment-control';
import { useWealth } from '../../store/wealth-context';
import { triggerHaptic } from '../../utils/haptics';
import { useTheme, useThemeController, isDarkTheme, radius, space, shadow, fontDisplay } from '../../theme/tokens';

/**
 * Apple HIG Layer 2 Navigation & Functional Toolbar
 * Clean minimal title + Liquid Glass floating control group (Currency, Appearance, Refresh, Privacy).
 * Removes all decorative "PRIVATE" / "TERVERIFIKASI" badges per Apple HIG and anti-slop rules.
 */
export const HeaderBar: React.FC = () => {
  const insets = useSafeAreaInsets();
  const theme = useTheme();
  const { toggleTheme } = useThemeController();
  const isDark = isDarkTheme(theme);

  const {
    privacyMode,
    togglePrivacy,
    currency,
    toggleCurrency,
    isRefreshing,
    refreshMarketPrices,
  } = useWealth();

  const spinAnim = useRef(new Animated.Value(0)).current;
  const themeIconSpin = useRef(new Animated.Value(0)).current;
  const themeIconScale = useRef(new Animated.Value(1)).current;
  const themeDidMountRef = useRef(false);

  useEffect(() => {
    if (!themeDidMountRef.current) {
      themeDidMountRef.current = true;
      return;
    }
    themeIconSpin.setValue(-1);
    Animated.parallel([
      Animated.sequence([
        Animated.timing(themeIconScale, {
          toValue: 0.78,
          duration: 95,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.spring(themeIconScale, {
          toValue: 1,
          friction: 5,
          tension: 165,
          useNativeDriver: true,
        }),
      ]),
      Animated.spring(themeIconSpin, {
        toValue: 0,
        friction: 6,
        tension: 140,
        useNativeDriver: true,
      }),
    ]).start();
  }, [isDark, themeIconScale, themeIconSpin]);

  const themeRotate = themeIconSpin.interpolate({
    inputRange: [-1, 0],
    outputRange: ['-40deg', '0deg'],
  });

  useEffect(() => {
    if (isRefreshing) {
      const spinLoop = Animated.loop(
        Animated.timing(spinAnim, {
          toValue: 1,
          duration: 750,
          easing: Easing.linear,
          useNativeDriver: true,
        })
      );
      spinLoop.start();
      return () => {
        spinLoop.stop();
        spinAnim.setValue(0);
      };
    } else {
      spinAnim.setValue(0);
    }
  }, [isRefreshing, spinAnim]);

  const spin = spinAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  return (
    <View style={[styles.outerWrapper, { paddingTop: Math.max(insets.top + 4, 12) }]}>
      <View style={styles.barRow}>
        {/* Left: Minimal Brand Mark & Name */}
        <View style={styles.leftBrandGroup}>
          <LogoIcon size={24} variant="adaptive" />
          <Text style={[styles.brandTitle, { color: theme.text }]}>RUPYA</Text>
        </View>

        {/* Right: Floating Liquid Glass Control Pill */}
        <View
          style={[
            styles.glassToolbarPill,
            {
              borderColor: isDark ? theme.rim.hi : theme.rim.mid,
              backgroundColor:
                Platform.OS === 'android'
                  ? theme.card
                  : 'transparent',
            },
            !isDark && shadow.e1,
          ]}
        >
          {Platform.OS === 'ios' && (
            <BlurView
              intensity={28}
              tint={isDark ? 'dark' : 'light'}
              style={StyleSheet.absoluteFill}
            />
          )}
          {Platform.OS === 'web' && (
            <View
              style={[
                StyleSheet.absoluteFill,
                {
                  backgroundColor: theme.glass.frost,
                  // @ts-ignore
                  backdropFilter: 'blur(20px) saturate(180%)',
                },
              ]}
            />
          )}

          <View style={styles.toolbarInner}>
            <LiquidSegmentControl
              items={[
                { key: 'IDR', label: 'Rp' },
                { key: 'USD', label: '$' },
              ]}
              activeKey={currency}
              onSelect={() => toggleCurrency()}
              height={32}
              fontSize={12}
              compact
              style={styles.currencySegment}
            />

            <Pressable
              onPress={(event) => {
                triggerHaptic('medium');
                const ne = event?.nativeEvent as { pageX?: number; pageY?: number; clientX?: number; clientY?: number } | undefined;
                const x = ne?.clientX ?? ne?.pageX;
                const y = ne?.clientY ?? ne?.pageY;
                toggleTheme(typeof x === 'number' && typeof y === 'number' ? { x, y } : undefined);
              }}
              hitSlop={10}
              accessibilityLabel={isDark ? 'Beralih ke tema terang' : 'Beralih ke tema gelap'}
              accessibilityRole="button"
              style={styles.iconBtn}
            >
              <Animated.View style={{ transform: [{ scale: themeIconScale }, { rotate: themeRotate }] }}>
                <Icon
                  name={isDark ? 'Sun' : 'Moon'}
                  size={16}
                  color={theme.text}
                />
              </Animated.View>
            </Pressable>

            <Pressable
              onPress={() => {
                triggerHaptic('light');
                refreshMarketPrices();
              }}
              disabled={isRefreshing}
              hitSlop={10}
              accessibilityLabel="Segarkan harga pasar"
              accessibilityRole="button"
              style={styles.iconBtn}
            >
              <Animated.View style={{ transform: [{ rotate: spin }] }}>
                <Icon
                  name="RefreshCw"
                  size={15}
                  color={isRefreshing ? theme.tint : theme.text}
                />
              </Animated.View>
            </Pressable>

            <Pressable
              onPress={() => {
                triggerHaptic('medium');
                togglePrivacy();
              }}
              hitSlop={10}
              accessibilityLabel={privacyMode ? 'Tampilkan saldo' : 'Sembunyikan saldo'}
              accessibilityRole="button"
              style={[
                styles.iconBtn,
                privacyMode && { backgroundColor: theme.tintSoft },
              ]}
            >
              <Icon
                name={privacyMode ? 'EyeOff' : 'Eye'}
                size={16}
                color={privacyMode ? theme.tint : theme.text}
              />
            </Pressable>
          </View>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  outerWrapper: {
    paddingHorizontal: space.lg,
    paddingBottom: 6,
    zIndex: 20,
  },
  barRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 44,
  },
  leftBrandGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  brandTitle: {
    fontFamily: fontDisplay,
    fontSize: 17,
    lineHeight: 19,
    letterSpacing: -0.3,
  },
  glassToolbarPill: {
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  toolbarInner: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 5,
    paddingVertical: 4,
    gap: 4,
  },
  currencySegment: {
    width: 66,
  },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
