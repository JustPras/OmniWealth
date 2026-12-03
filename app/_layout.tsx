import React, { useState, useEffect, useRef, useCallback } from 'react';
import { View, StyleSheet, Animated, Easing, AppState } from 'react-native';
import { Stack } from 'expo-router';
import { useFonts } from 'expo-font';
import { Fraunces_500Medium, Fraunces_600SemiBold } from '@expo-google-fonts/fraunces';
import {
  PlusJakartaSans_400Regular,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_800ExtraBold,
} from '@expo-google-fonts/plus-jakarta-sans';
import { SpaceMono_400Regular, SpaceMono_700Bold } from '@expo-google-fonts/space-mono';
import * as Linking from 'expo-linking';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { DarkTheme, DefaultTheme, ThemeProvider } from '@react-navigation/native';
import { WealthProvider, useWealth } from '../src/store/wealth-context';
import { AmbientBackground } from '../src/components/common/ambient-background';
import { LuxuryLoader } from '../src/components/common/luxury-loader';
import { NotificationToast } from '../src/components/common/notification-toast';
import { ThemeBlurOverlay } from '../src/components/common/theme-blur-overlay';
import { NotificationSyncService } from '../src/services/notification-sync-service';
import { NativeNotificationListener } from '../src/services/native-notification-listener';
import { color, motion, AppThemeProvider, useThemeController } from '../src/theme/tokens';

function RootContent({ fontsReady }: { fontsReady: boolean }) {
  const { isHydrated, processIncomingNotification, notificationConfig } = useWealth();
  const { theme, isDark } = useThemeController();
  const [showSplash, setShowSplash] = useState(true);
  const [sweepDone, setSweepDone] = useState(false);
  const splashDismissedRef = useRef(false);

  // Dynamic Navigation Theme matching active dark/light palette
  const navigationTheme = {
    ...(isDark ? DarkTheme : DefaultTheme),
    colors: {
      ...(isDark ? DarkTheme.colors : DefaultTheme.colors),
      background: 'transparent',
      card: 'transparent',
      text: theme.text,
      border: theme.hairline,
    },
  };

  // Cinematic exit transition values
  const splashFadeAnim = useRef(new Animated.Value(1)).current;
  const splashScaleAnim = useRef(new Animated.Value(1)).current;

  // Optional Deep Link Inbound Listener (protected with anti-replay token/nonce)
  useEffect(() => {
    const handleUrl = (event: { url: string }) => {
      try {
        const parsed = Linking.parse(event.url);
        if (
          parsed.scheme === 'omniwealth' &&
          (parsed.hostname === 'notification' || parsed.path === 'notification')
        ) {
          // Security Validation (Feature enabled, Token handshake match, Payload format)
          const validation = NotificationSyncService.validateDeepLink(
            parsed.queryParams,
            notificationConfig
          );

          if (!validation.isValid) {
            console.warn('[Security] Unauthorized deep link rejected:', validation.reason);
            return;
          }

          const text = parsed.queryParams?.text as string;
          const app = parsed.queryParams?.app as string;
          processIncomingNotification(text, app);
        }
      } catch (e) {
        console.warn('Failed to parse incoming deep link url:', e);
      }
    };

    Linking.getInitialURL().then((url) => {
      if (url) handleUrl({ url });
    });

    const subscription = Linking.addEventListener('url', handleUrl);
    return () => subscription.remove();
  }, [processIncomingNotification, notificationConfig]);

  // Native Android NotificationListenerService sync (1-click, no third-party app)
  const isDrainingNativeQueueRef = useRef(false);
  const drainNativeNotificationQueue = useCallback(async () => {
    if (!isHydrated || !notificationConfig.enabled || isDrainingNativeQueueRef.current) {
      return;
    }
    if (!NativeNotificationListener.isSupported()) {
      return;
    }

    isDrainingNativeQueueRef.current = true;
    try {
      const pending = await NativeNotificationListener.consumePendingNotifications();
      for (const item of pending) {
        await processIncomingNotification(item.text, item.packageName);
      }
    } finally {
      isDrainingNativeQueueRef.current = false;
    }
  }, [isHydrated, notificationConfig.enabled, processIncomingNotification]);

  useEffect(() => {
    if (!isHydrated || !NativeNotificationListener.isSupported()) return;

    const monitoredPackages = NotificationSyncService.resolveMonitoredPackages(
      notificationConfig.monitoredApps
    );
    NativeNotificationListener.setSyncEnabled(notificationConfig.enabled);
    NativeNotificationListener.setMonitoredPackages(monitoredPackages);

    if (notificationConfig.enabled) {
      drainNativeNotificationQueue();
    }

    const pendingSub = NativeNotificationListener.subscribePending(() => {
      drainNativeNotificationQueue();
    });

    const appStateSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        drainNativeNotificationQueue();
      }
    });

    return () => {
      pendingSub();
      appStateSub.remove();
    };
  }, [
    isHydrated,
    notificationConfig.enabled,
    notificationConfig.monitoredApps,
    drainNativeNotificationQueue,
  ]);

  // Smooth splash exit transition once BOTH logo sweep & fonts/storage hydration complete
  const handleSweepComplete = useCallback(() => {
    setSweepDone(true);
  }, []);

  useEffect(() => {
    if (!sweepDone || !isHydrated || !fontsReady || splashDismissedRef.current) {
      return;
    }
    splashDismissedRef.current = true;
    Animated.parallel([
      Animated.timing(splashFadeAnim, {
        toValue: 0,
        duration: 240,
        easing: Easing.inOut(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(splashScaleAnim, {
        toValue: 1.04,
        duration: 240,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start(() => {
      setShowSplash(false);
    });
  }, [sweepDone, isHydrated, fontsReady, splashFadeAnim, splashScaleAnim]);

  const appReady = isHydrated && fontsReady;

  return (
    <ThemeProvider value={navigationTheme}>
      <View style={[styles.container, { backgroundColor: theme.canvas }]}>
        <StatusBar
          style={isDark ? 'light' : 'dark'}
          translucent
          backgroundColor="transparent"
        />
        <AmbientBackground />

        {/* Defer mounting navigation stack until fonts & first splash frame paint */}
        <View style={styles.contentWrapper}>
          {fontsReady ? (
            <Stack
              screenOptions={{
                headerShown: false,
                contentStyle: { backgroundColor: theme.canvas },
                animation: 'fade',
              }}
            >
              <Stack.Screen name="index" options={{ headerShown: false }} />
              <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
            </Stack>
          ) : null}
        </View>

        {/* Global Floating Auto-Sync Notification Toast */}
        <NotificationToast />

        {/* Native Blur-Circle Theme Switch Transition */}
        <ThemeBlurOverlay />

        {/* Clean Cold Start Loader (renders from Frame 0 without waiting for fonts) */}
        {showSplash && (
          <Animated.View
            style={[
              StyleSheet.absoluteFill,
              styles.splashOverlay,
              {
                opacity: splashFadeAnim,
                transform: [{ scale: splashScaleAnim }],
                backgroundColor: theme.canvas,
              },
            ]}
            pointerEvents={appReady ? 'none' : 'auto'}
          >
            <LuxuryLoader
              fullscreen
              isHydrated={appReady}
              onFinish={handleSweepComplete}
            />
          </Animated.View>
        )}
      </View>
    </ThemeProvider>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Fraunces_500Medium,
    Fraunces_600SemiBold,
    PlusJakartaSans_400Regular,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_800ExtraBold,
    SpaceMono_400Regular,
    SpaceMono_700Bold,
  });

  const fontsReady = Boolean(fontsLoaded || fontError);

  return (
    <AppThemeProvider>
      <SafeAreaProvider style={styles.safeArea}>
        <WealthProvider>
          <RootContent fontsReady={fontsReady} />
        </WealthProvider>
      </SafeAreaProvider>
    </AppThemeProvider>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  container: {
    flex: 1,
  },
  contentWrapper: {
    flex: 1,
  },
  splashOverlay: {
    zIndex: 9999,
  },
});
