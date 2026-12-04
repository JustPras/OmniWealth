import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Modal,
  View,
  Text,
  Pressable,
  StyleSheet,
  Platform,
  Animated,
  Easing,
  PanResponder,
} from 'react-native';
import { BlurView } from 'expo-blur';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from '../common/icon';
import { Transaction } from '../../types';
import { formatIDR, formatDate } from '../../utils/format';
import { useReduceMotion } from '../../utils/use-reduce-motion';
import {
  useTheme,
  isDarkTheme,
  radius,
  space,
  shadow,
  fontSansSemiBold,
  fontSansExtraBold,
} from '../../theme/tokens';

export interface TransactionActionSheetProps {
  visible: boolean;
  transaction: Transaction | null;
  bulkCount?: number;
  onConfirmDelete: () => void;
  onClose: () => void;
}

interface CachedSheetContent {
  transaction: Transaction | null;
  bulkCount: number;
}

function describeBalanceImpact(tx: Transaction): string {
  const amt = Math.abs(Number(tx.amount) || 0);
  if (amt === 0) return 'Saldo rekening tidak berubah.';

  const accountName = tx.accountName || 'Rekening';
  const isTransfer = tx.type === 'TRANSFER' || Boolean(tx.isInternalTransfer);

  if (isTransfer) {
    const dest = tx.destinationAccountName || 'rekening tujuan';
    return `${formatIDR(amt)} dikembalikan ke ${accountName} dan dikurangi dari ${dest}.`;
  }
  if (tx.type === 'INCOME') {
    return `${formatIDR(amt)} dikurangi kembali dari saldo ${accountName}.`;
  }
  return `${formatIDR(amt)} dikembalikan ke saldo ${accountName}.`;
}

/**
 * Animated Apple HIG Action Sheet for deleting 1 or N transactions.
 * - Stage 2 motion: soft backdrop fade + spring primary card + 45ms staggered Cancel pill + interactive drag-to-dismiss.
 * - Platform surface discipline (`liquid-glass.md > React Native`): opaque elevated card on Android so background
 *   ledger rows never bleed through; BlurView + translucent fill on iOS and Web.
 */
export const TransactionActionSheet: React.FC<TransactionActionSheetProps> = ({
  visible,
  transaction,
  bulkCount = 0,
  onConfirmDelete,
  onClose,
}) => {
  const theme = useTheme();
  const isDark = isDarkTheme(theme);
  const insets = useSafeAreaInsets();
  const reduceMotion = useReduceMotion();

  const [rendered, setRendered] = useState(visible);
  const cachedContentRef = useRef<CachedSheetContent>({ transaction, bulkCount });
  if (visible && (transaction || bulkCount > 0)) {
    cachedContentRef.current = { transaction, bulkCount };
  }

  const backdropOpacity = useRef(new Animated.Value(0)).current;
  const sheetTranslateY = useRef(new Animated.Value(280)).current;
  const sheetScale = useRef(new Animated.Value(0.97)).current;
  const cancelTranslateY = useRef(new Animated.Value(300)).current;
  const cancelOpacity = useRef(new Animated.Value(0)).current;

  const animateIn = useRef(() => {});
  animateIn.current = () => {
    if (reduceMotion) {
      sheetTranslateY.setValue(0);
      sheetScale.setValue(1);
      cancelTranslateY.setValue(0);
      Animated.parallel([
        Animated.timing(backdropOpacity, {
          toValue: 1,
          duration: 100,
          useNativeDriver: true,
        }),
        Animated.timing(cancelOpacity, {
          toValue: 1,
          duration: 100,
          useNativeDriver: true,
        }),
      ]).start();
      return;
    }

    backdropOpacity.setValue(0);
    sheetTranslateY.setValue(280);
    sheetScale.setValue(0.97);
    cancelTranslateY.setValue(300);
    cancelOpacity.setValue(0);

    Animated.parallel([
      Animated.timing(backdropOpacity, {
        toValue: 1,
        duration: 220,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.spring(sheetTranslateY, {
        toValue: 0,
        damping: 24,
        stiffness: 300,
        mass: 0.88,
        useNativeDriver: true,
      }),
      Animated.spring(sheetScale, {
        toValue: 1,
        damping: 24,
        stiffness: 300,
        mass: 0.88,
        useNativeDriver: true,
      }),
      Animated.sequence([
        Animated.delay(45),
        Animated.parallel([
          Animated.timing(cancelOpacity, {
            toValue: 1,
            duration: 180,
            useNativeDriver: true,
          }),
          Animated.spring(cancelTranslateY, {
            toValue: 0,
            damping: 24,
            stiffness: 290,
            mass: 0.9,
            useNativeDriver: true,
          }),
        ]),
      ]),
    ]).start();
  };

  const animateOut = useRef((done: () => void) => {
    done();
  });
  animateOut.current = (done: () => void) => {
    if (reduceMotion) {
      Animated.timing(backdropOpacity, {
        toValue: 0,
        duration: 90,
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (finished) done();
      });
      return;
    }

    Animated.parallel([
      Animated.timing(backdropOpacity, {
        toValue: 0,
        duration: 190,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(sheetTranslateY, {
        toValue: 260,
        duration: 200,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(cancelTranslateY, {
        toValue: 280,
        duration: 190,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(cancelOpacity, {
        toValue: 0,
        duration: 150,
        useNativeDriver: true,
      }),
    ]).start(() => done());
  };

  useEffect(() => {
    if (visible && (transaction || bulkCount > 0)) {
      setRendered(true);
      requestAnimationFrame(() => animateIn.current());
    } else if (rendered) {
      animateOut.current(() => setRendered(false));
    }
  }, [visible, transaction, bulkCount, rendered]);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, gs) =>
          !reduceMotion && gs.dy > 8 && Math.abs(gs.dy) > Math.abs(gs.dx) * 1.4,
        onPanResponderMove: (_, gs) => {
          if (gs.dy > 0) {
            sheetTranslateY.setValue(gs.dy);
            cancelTranslateY.setValue(gs.dy * 0.85);
            const dimRatio = Math.max(0.2, 1 - gs.dy / 320);
            backdropOpacity.setValue(dimRatio);
          }
        },
        onPanResponderRelease: (_, gs) => {
          if (gs.dy > 88 || gs.vy > 0.65) {
            onClose();
            return;
          }
          Animated.parallel([
            Animated.timing(backdropOpacity, {
              toValue: 1,
              duration: 150,
              useNativeDriver: true,
            }),
            Animated.spring(sheetTranslateY, {
              toValue: 0,
              damping: 22,
              stiffness: 300,
              useNativeDriver: true,
            }),
            Animated.spring(cancelTranslateY, {
              toValue: 0,
              damping: 22,
              stiffness: 300,
              useNativeDriver: true,
            }),
          ]).start();
        },
      }),
    [reduceMotion, onClose, sheetTranslateY, cancelTranslateY, backdropOpacity]
  );

  const activeContent =
    visible && (transaction || bulkCount > 0)
      ? { transaction, bulkCount }
      : cachedContentRef.current;

  if (!rendered || (!activeContent.transaction && activeContent.bulkCount <= 0)) {
    return null;
  }

  const isBulk = activeContent.bulkCount > 0;
  const activeTx = activeContent.transaction;

  const destructiveTitle = isBulk
    ? `Hapus ${activeContent.bulkCount} Mutasi`
    : 'Hapus Mutasi Ini';
  const headerTitle = isBulk
    ? `Hapus ${activeContent.bulkCount} mutasi terpilih?`
    : activeTx?.description || 'Detail Mutasi';
  const headerSubtitle = isBulk
    ? 'Semua saldo rekening terkait akan disesuaikan kembali.'
    : activeTx
      ? `${formatDate(activeTx.transactionDate)} · ${activeTx.accountName || 'Kas'}${
          activeTx.destinationAccountName ? ` → ${activeTx.destinationAccountName}` : ''
        }`
      : '';
  const impactNote = !isBulk && activeTx ? describeBalanceImpact(activeTx) : null;

  const isInc = activeTx?.type === 'INCOME';
  const isTransfer = Boolean(
    activeTx && (activeTx.type === 'TRANSFER' || activeTx.isInternalTransfer)
  );
  const formattedAmount = activeTx
    ? `${isTransfer ? '⇄ ' : isInc ? '+' : '−'}${formatIDR(Math.abs(activeTx.amount))}`
    : null;

  const backdropColor = isDark ? 'rgba(0, 0, 0, 0.76)' : 'rgba(0, 0, 0, 0.42)';
  const resolvedSheetBg =
    Platform.OS === 'ios'
      ? isDark
        ? 'rgba(30, 30, 32, 0.88)'
        : 'rgba(255, 255, 255, 0.90)'
      : Platform.OS === 'web'
        ? theme.glass.frost
        : isDark
          ? '#242426'
          : '#FFFFFF';
  const insetBoxBg = isDark ? theme.card : theme.cardElevated;
  const cancelBg =
    Platform.OS === 'ios'
      ? resolvedSheetBg
      : isDark
        ? '#242426'
        : '#FFFFFF';
  const borderCol = isDark ? 'rgba(255, 255, 255, 0.12)' : theme.cardBorder;

  return (
    <Modal
      visible={rendered}
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <Animated.View
        style={[
          styles.backdrop,
          { backgroundColor: backdropColor, opacity: backdropOpacity },
        ]}
      >
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Tutup lembar aksi"
        />

        <View
          style={[
            styles.sheetContainer,
            { paddingBottom: Math.max(insets.bottom, 16) + 8 },
          ]}
          {...panResponder.panHandlers}
        >
          {/* Primary Action Card */}
          <Animated.View
            style={[
              styles.groupCard,
              shadow.e2,
              {
                backgroundColor: resolvedSheetBg,
                borderColor: borderCol,
                transform: [{ translateY: sheetTranslateY }, { scale: sheetScale }],
              },
            ]}
          >
            {Platform.OS === 'ios' && (
              <BlurView
                intensity={isDark ? 70 : 80}
                tint={isDark ? 'dark' : 'light'}
                style={StyleSheet.absoluteFill}
              />
            )}

            <View style={styles.grabberWrap}>
              <View style={[styles.grabber, { backgroundColor: theme.textFaint }]} />
            </View>

            <View style={styles.headerBlock}>
              <View style={styles.headerTopRow}>
                <Text
                  style={[styles.title, { color: theme.text }]}
                  numberOfLines={3}
                >
                  {headerTitle}
                </Text>
                {formattedAmount ? (
                  <Text
                    style={[
                      styles.amount,
                      {
                        color: isTransfer ? theme.textMuted : isInc ? theme.gain : theme.text,
                      },
                    ]}
                  >
                    {formattedAmount}
                  </Text>
                ) : null}
              </View>

              {headerSubtitle ? (
                <Text style={[styles.subtitle, { color: theme.textMuted }]} numberOfLines={2}>
                  {headerSubtitle}
                </Text>
              ) : null}

              {impactNote ? (
                <View
                  style={[
                    styles.impactPill,
                    {
                      backgroundColor: insetBoxBg,
                      borderColor: theme.hairline,
                    },
                  ]}
                >
                  <Icon name="RefreshCw" size={14} color={theme.tintText} />
                  <Text style={[styles.impactText, { color: theme.text }]}>
                    {impactNote}
                  </Text>
                </View>
              ) : null}
            </View>

            <View style={[styles.divider, { backgroundColor: theme.hairline }]} />

            <Pressable
              onPress={onConfirmDelete}
              accessibilityRole="button"
              accessibilityLabel={destructiveTitle}
              style={({ pressed }) => [
                styles.actionRow,
                pressed && { backgroundColor: theme.lossBg },
              ]}
            >
              <Icon name="Trash2" size={18} color={theme.loss} />
              <Text style={[styles.destructiveLabel, { color: theme.loss }]}>
                {destructiveTitle}
              </Text>
            </Pressable>
          </Animated.View>

          {/* Separate Staggered Cancel Pill */}
          <Animated.View
            style={{
              opacity: cancelOpacity,
              transform: [{ translateY: cancelTranslateY }],
            }}
          >
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Batal"
              style={({ pressed }) => [
                styles.cancelCard,
                shadow.e2,
                {
                  backgroundColor: cancelBg,
                  borderColor: borderCol,
                  opacity: pressed ? 0.85 : 1,
                },
              ]}
            >
              {Platform.OS === 'ios' && (
                <BlurView
                  intensity={isDark ? 70 : 80}
                  tint={isDark ? 'dark' : 'light'}
                  style={StyleSheet.absoluteFill}
                />
              )}
              <Text style={[styles.cancelLabel, { color: theme.tintText }]}>Batal</Text>
            </Pressable>
          </Animated.View>
        </View>
      </Animated.View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheetContainer: {
    paddingHorizontal: space.md,
    gap: 10,
  },
  groupCard: {
    borderRadius: radius.xl,
    borderWidth: 1,
    overflow: 'hidden',
    elevation: 18,
  },
  grabberWrap: {
    alignItems: 'center',
    paddingTop: 10,
    paddingBottom: 4,
  },
  grabber: {
    width: 36,
    height: 4,
    borderRadius: 999,
    opacity: 0.5,
  },
  headerBlock: {
    paddingHorizontal: space.lg,
    paddingTop: 8,
    paddingBottom: 14,
  },
  headerTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  title: {
    flex: 1,
    fontSize: 16,
    fontFamily: fontSansExtraBold,
    lineHeight: 22,
  },
  amount: {
    fontSize: 16,
    fontFamily: fontSansExtraBold,
    fontVariant: ['tabular-nums'],
    lineHeight: 22,
  },
  subtitle: {
    fontSize: 13,
    lineHeight: 18,
    marginTop: 5,
  },
  impactPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  impactText: {
    flex: 1,
    fontSize: 13,
    fontFamily: fontSansSemiBold,
    lineHeight: 18,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
  },
  actionRow: {
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: space.lg,
  },
  destructiveLabel: {
    fontSize: 17,
    fontFamily: fontSansSemiBold,
  },
  cancelCard: {
    minHeight: 54,
    borderRadius: radius.xl,
    borderWidth: 1,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 16,
  },
  cancelLabel: {
    fontSize: 17,
    fontFamily: fontSansExtraBold,
  },
});
