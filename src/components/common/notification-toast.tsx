import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Animated,
  Pressable,
  Easing,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from './icon';
import { NotificationSyncService } from '../../services/notification-sync-service';
import { BankMutationResult, CapturedNotificationLog } from '../../types';
import { formatCurrency } from '../../utils/format';
import { useWealth } from '../../store/wealth-context';
import { triggerHaptic } from '../../utils/haptics';
import { space, radius, shadow, useTheme, isDarkTheme } from '../../theme/tokens';

/**
 * Apple HIG Functional Notification Banner
 * Appears transiently at top of viewport when a banking mutation notification commits.
 */
export const NotificationToast: React.FC = () => {
  const insets = useSafeAreaInsets();
  const theme = useTheme();
  const isDark = isDarkTheme(theme);
  const { currency, usdRate } = useWealth();

  const [activeItem, setActiveItem] = useState<{
    result: BankMutationResult;
    log: CapturedNotificationLog;
  } | null>(null);

  const translateY = useRef(new Animated.Value(-160)).current;
  const opacity = useRef(new Animated.Value(0)).current;
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  const hideToast = () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    Animated.parallel([
      Animated.timing(translateY, {
        toValue: -160,
        duration: 240,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(opacity, {
        toValue: 0,
        duration: 180,
        useNativeDriver: true,
      }),
    ]).start(() => {
      setActiveItem(null);
    });
  };

  useEffect(() => {
    const unsubscribe = NotificationSyncService.subscribe(({ result, log }) => {
      if (timerRef.current) clearTimeout(timerRef.current);

      setActiveItem({ result, log });
      triggerHaptic('success');

      translateY.setValue(-160);
      opacity.setValue(0);

      Animated.parallel([
        Animated.spring(translateY, {
          toValue: 0,
          tension: 190,
          friction: 16,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 1,
          duration: 200,
          useNativeDriver: true,
        }),
      ]).start();

      timerRef.current = setTimeout(() => {
        hideToast();
      }, 4500);
    });

    return () => {
      unsubscribe();
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [translateY, opacity]);

  if (!activeItem) return null;

  const { result } = activeItem;
  const isIncome = result.type === 'INCOME';
  const isTransfer = result.type === 'TRANSFER';
  const formattedAmount = formatCurrency(result.amount, currency, usdRate);

  const iconColor = isIncome ? theme.gain : isTransfer ? theme.tint : theme.loss;
  const iconBg = isIncome ? theme.gainBg : isTransfer ? theme.tintSoft : theme.lossBg;

  return (
    <Animated.View
      pointerEvents="box-none"
      style={[
        styles.overlayContainer,
        {
          top: insets.top > 0 ? insets.top + 8 : 14,
          transform: [{ translateY }],
          opacity,
        },
      ]}
    >
      <Pressable onPress={hideToast} style={styles.pressableWrapper}>
        <View
          style={[
            styles.toastCard,
            {
              backgroundColor: theme.card,
              borderColor: isDark ? theme.hairline : 'rgba(0,0,0,0.08)',
            },
            shadow.e2,
          ]}
        >
          <View style={styles.innerContent}>
            <View style={[styles.iconBadge, { backgroundColor: iconBg }]}>
              <Icon
                name={isIncome ? 'ArrowDownLeft' : isTransfer ? 'Repeat' : 'ArrowUpRight'}
                size={16}
                color={iconColor}
              />
            </View>

            <View style={styles.textColumn}>
              <View style={styles.headerRow}>
                <Text style={[styles.bankTitle, { color: theme.text }]} numberOfLines={1}>
                  {result.bankName}
                </Text>
                <Text style={[styles.categoryDot, { color: theme.textFaint }]}>•</Text>
                <Text style={[styles.statusSub, { color: theme.textMuted }]}>
                  {isTransfer ? 'Transfer Internal' : 'Tercatat Otomatis'}
                </Text>
              </View>

              <Text style={[styles.descText, { color: theme.textMuted }]} numberOfLines={1}>
                {isTransfer && result.destinationHint
                  ? `Ke ${result.destinationHint}`
                  : result.merchantOrSender
                  ? result.merchantOrSender
                  : result.category}
              </Text>
            </View>

            <View style={styles.valueColumn}>
              <Text
                style={[
                  styles.amountText,
                  {
                    color: isIncome ? theme.gain : isTransfer ? theme.text : theme.text,
                  },
                ]}
              >
                {isIncome ? `+${formattedAmount}` : isTransfer ? `⇄ ${formattedAmount}` : `-${formattedAmount}`}
              </Text>
              <Text style={[styles.categorySub, { color: theme.textMuted }]}>
                {result.category}
              </Text>
            </View>
          </View>
        </View>
      </Pressable>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  overlayContainer: {
    position: 'absolute',
    left: space.lg,
    right: space.lg,
    zIndex: 999999,
    alignItems: 'center',
    elevation: 16,
  },
  pressableWrapper: {
    width: '100%',
    maxWidth: 480,
  },
  toastCard: {
    borderRadius: radius.xl,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  innerContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  iconBadge: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textColumn: {
    flex: 1,
    minWidth: 0,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: 2,
  },
  bankTitle: {
    fontSize: 13,
    fontWeight: '600',
  },
  categoryDot: {
    fontSize: 12,
  },
  statusSub: {
    fontSize: 12,
  },
  descText: {
    fontSize: 13,
  },
  valueColumn: {
    alignItems: 'flex-end',
  },
  amountText: {
    fontSize: 14,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  categorySub: {
    fontSize: 11,
    marginTop: 1,
  },
});
