import React, { useEffect, useMemo, useRef } from 'react';
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  Animated,
  PanResponder,
} from 'react-native';
import { Icon } from '../common/icon';
import { Transaction } from '../../types';
import { formatIDR, formatDate } from '../../utils/format';
import { triggerHaptic } from '../../utils/haptics';
import { useReduceMotion } from '../../utils/use-reduce-motion';
import { useTheme, motion, fontSansSemiBold } from '../../theme/tokens';

const SWIPE_ACTION_WIDTH = 86;

export interface TransactionLedgerRowProps {
  tx: Transaction;
  isLast: boolean;
  isEditing: boolean;
  isSelected: boolean;
  isSwipedOpen: boolean;
  isDeleting: boolean;
  isRestored: boolean;
  onPressRow: (tx: Transaction) => void;
  onLongPressRow: (tx: Transaction) => void;
  onSwipeOpen: (txId: string) => void;
  onSwipeClose: () => void;
  onSwipeDelete: (tx: Transaction) => void;
}

/**
 * Animated ledger row with:
 * - Stage 1 tactile press scale (`motion.spring.press`)
 * - Smooth Edit Mode checkbox reveal (`checkboxProgress`)
 * - Horizontal swipe-to-reveal `Hapus` action (`PanResponder`)
 * - Exit slide + opacity fade (`isDeleting`) & restore highlight flash (`isRestored`)
 */
export const TransactionLedgerRow: React.FC<TransactionLedgerRowProps> = ({
  tx,
  isLast,
  isEditing,
  isSelected,
  isSwipedOpen,
  isDeleting,
  isRestored,
  onPressRow,
  onLongPressRow,
  onSwipeOpen,
  onSwipeClose,
  onSwipeDelete,
}) => {
  const theme = useTheme();
  const reduceMotion = useReduceMotion();

  const pressScale = useRef(new Animated.Value(1)).current;
  const swipeX = useRef(new Animated.Value(0)).current;
  const exitOpacity = useRef(new Animated.Value(1)).current;
  const exitShiftX = useRef(new Animated.Value(0)).current;
  const checkboxProgress = useRef(new Animated.Value(isEditing ? 1 : 0)).current;
  const restoreFlash = useRef(new Animated.Value(0)).current;

  const currentSwipeOffset = useRef(0);

  // Sync external swipe open/close state (ensuring only 1 row stays swiped open)
  useEffect(() => {
    const target = isSwipedOpen && !isEditing ? -SWIPE_ACTION_WIDTH : 0;
    currentSwipeOffset.current = target;
    if (reduceMotion) {
      swipeX.setValue(target);
      return;
    }
    Animated.spring(swipeX, {
      toValue: target,
      damping: 24,
      stiffness: 300,
      mass: 0.85,
      useNativeDriver: true,
    }).start();
  }, [isSwipedOpen, isEditing, reduceMotion, swipeX]);

  // Animate checkbox container smoothly when toggling Atur/Selesai
  useEffect(() => {
    if (reduceMotion) {
      checkboxProgress.setValue(isEditing ? 1 : 0);
      return;
    }
    Animated.timing(checkboxProgress, {
      toValue: isEditing ? 1 : 0,
      duration: 210,
      useNativeDriver: false,
    }).start();
  }, [isEditing, reduceMotion, checkboxProgress]);

  // Animate exit before row leaves list
  useEffect(() => {
    if (!isDeleting) {
      exitOpacity.setValue(1);
      exitShiftX.setValue(0);
      return;
    }
    if (reduceMotion) {
      exitOpacity.setValue(0);
      return;
    }
    Animated.parallel([
      Animated.timing(exitOpacity, {
        toValue: 0,
        duration: 180,
        useNativeDriver: true,
      }),
      Animated.timing(exitShiftX, {
        toValue: -36,
        duration: 190,
        useNativeDriver: true,
      }),
    ]).start();
  }, [isDeleting, reduceMotion, exitOpacity, exitShiftX]);

  // Subtle highlight flash when restored via Urungkan (`undo-and-redo.md`)
  useEffect(() => {
    if (!isRestored) return;
    restoreFlash.setValue(1);
    Animated.timing(restoreFlash, {
      toValue: 0,
      duration: reduceMotion ? 200 : 700,
      useNativeDriver: false,
    }).start();
  }, [isRestored, reduceMotion, restoreFlash]);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, gs) =>
          !isEditing &&
          !isDeleting &&
          Math.abs(gs.dx) > 14 &&
          Math.abs(gs.dx) > Math.abs(gs.dy) * 1.8,
        onPanResponderGrant: () => {
          pressScale.setValue(1);
        },
        onPanResponderMove: (_, gs) => {
          const base = currentSwipeOffset.current;
          const next = Math.max(-SWIPE_ACTION_WIDTH - 14, Math.min(10, base + gs.dx));
          swipeX.setValue(next);
        },
        onPanResponderRelease: (_, gs) => {
          const base = currentSwipeOffset.current;
          const projected = base + gs.dx;
          const shouldOpen = projected < -SWIPE_ACTION_WIDTH * 0.45 || gs.vx < -0.5;
          const target = shouldOpen ? -SWIPE_ACTION_WIDTH : 0;
          currentSwipeOffset.current = target;

          if (shouldOpen) {
            triggerHaptic('selection');
            onSwipeOpen(tx.id);
          } else {
            onSwipeClose();
          }

          Animated.spring(swipeX, {
            toValue: target,
            damping: 22,
            stiffness: 290,
            useNativeDriver: true,
          }).start();
        },
        onPanResponderTerminate: () => {
          Animated.spring(swipeX, {
            toValue: currentSwipeOffset.current,
            damping: 22,
            stiffness: 290,
            useNativeDriver: true,
          }).start();
        },
      }),
    [isEditing, isDeleting, tx.id, onSwipeOpen, onSwipeClose, swipeX, pressScale]
  );

  const handlePressIn = () => {
    if (reduceMotion) return;
    Animated.spring(pressScale, {
      toValue: 0.978,
      tension: motion.spring.press.tension,
      friction: motion.spring.press.friction,
      useNativeDriver: true,
    }).start();
  };

  const handlePressOut = () => {
    if (reduceMotion) return;
    Animated.spring(pressScale, {
      toValue: 1,
      tension: motion.spring.settle.tension,
      friction: motion.spring.settle.friction,
      useNativeDriver: true,
    }).start();
  };

  const isInc = tx.type === 'INCOME';
  const isTransfer = tx.type === 'TRANSFER' || tx.isInternalTransfer;

  const checkboxWidth = checkboxProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 34],
  });

  const flashBg = restoreFlash.interpolate({
    inputRange: [0, 1],
    outputRange: ['rgba(10, 132, 255, 0)', theme.tintSoft],
  });

  return (
    <Animated.View
      style={[
        styles.wrapper,
        {
          opacity: exitOpacity,
          transform: [{ translateX: exitShiftX }],
        },
      ]}
    >
      {/* Hidden Trailing Swipe Delete Button */}
      {!isEditing ? (
        <View style={[styles.swipeBehind, { backgroundColor: theme.loss }]}>
          <Pressable
            onPress={() => onSwipeDelete(tx)}
            accessibilityRole="button"
            accessibilityLabel={`Hapus cepat ${tx.description}`}
            style={({ pressed }) => [
              styles.swipeActionBtn,
              { opacity: pressed ? 0.8 : 1 },
            ]}
          >
            <Icon name="Trash2" size={16} color="#FFFFFF" />
            <Text style={styles.swipeActionText}>Hapus</Text>
          </Pressable>
        </View>
      ) : null}

      {/* Foreground Sliding Row */}
      <Animated.View
        style={{
          backgroundColor: theme.card,
          transform: [{ translateX: swipeX }, { scale: pressScale }],
        }}
        {...panResponder.panHandlers}
      >
        <Animated.View style={{ backgroundColor: flashBg }}>
          <Pressable
            onPressIn={handlePressIn}
            onPressOut={handlePressOut}
            onPress={() => {
              if (isSwipedOpen) {
                onSwipeClose();
                return;
              }
              onPressRow(tx);
            }}
            onLongPress={() => {
              if (!isEditing && !isSwipedOpen) {
                onLongPressRow(tx);
              }
            }}
            accessibilityRole="button"
            accessibilityState={isEditing ? { selected: isSelected } : undefined}
            accessibilityLabel={
              isEditing
                ? `${isSelected ? 'Batal pilih' : 'Pilih'} ${tx.description}`
                : `${tx.description}, ${formatIDR(Math.abs(tx.amount))}`
            }
            accessibilityHint={
              isEditing
                ? 'Ketuk untuk memilih mutasi ini'
                : 'Ketuk untuk melihat opsi hapus, atau geser kiri untuk hapus cepat'
            }
            style={({ pressed }) => [
              styles.txRow,
              isSelected && { backgroundColor: theme.tintSoft },
              pressed && !isSelected && { backgroundColor: theme.cardElevated },
            ]}
          >
            <Animated.View
              style={[
                styles.checkboxSlot,
                { width: checkboxWidth, opacity: checkboxProgress },
              ]}
            >
              <View
                style={[
                  styles.txCheckbox,
                  {
                    borderColor: isSelected ? theme.tint : theme.textFaint,
                    backgroundColor: isSelected ? theme.tint : 'transparent',
                  },
                ]}
              >
                {isSelected ? <Icon name="Check" size={13} color={theme.onTint} /> : null}
              </View>
            </Animated.View>

            <View style={styles.txLeft}>
              <Text style={[styles.txDesc, { color: theme.text }]} numberOfLines={1}>
                {tx.description}
              </Text>
              <Text style={[styles.txMeta, { color: theme.textMuted }]} numberOfLines={1}>
                {formatDate(tx.transactionDate)} · {tx.accountName || 'Kas'}
                {tx.destinationAccountName ? ` → ${tx.destinationAccountName}` : ''}
              </Text>
            </View>

            <View style={styles.txRight}>
              <Text
                style={[
                  styles.txAmount,
                  {
                    color: isTransfer ? theme.textMuted : isInc ? theme.gain : theme.text,
                  },
                ]}
              >
                {isTransfer ? '⇄ ' : isInc ? '+' : '−'}
                {formatIDR(Math.abs(tx.amount))}
              </Text>
              {!isEditing ? (
                <Icon name="ChevronRight" size={14} color={theme.textFaint} />
              ) : null}
            </View>
          </Pressable>
        </Animated.View>
      </Animated.View>

      {!isLast && <View style={[styles.separator, { backgroundColor: theme.hairline }]} />}
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    position: 'relative',
    overflow: 'hidden',
  },
  swipeBehind: {
    position: 'absolute',
    right: 0,
    top: 0,
    bottom: 0,
    width: SWIPE_ACTION_WIDTH,
    justifyContent: 'center',
    alignItems: 'center',
  },
  swipeActionBtn: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  swipeActionText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontFamily: fontSansSemiBold,
  },
  txRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    minHeight: 58,
  },
  checkboxSlot: {
    overflow: 'hidden',
    justifyContent: 'center',
    alignItems: 'flex-start',
  },
  txCheckbox: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.75,
    alignItems: 'center',
    justifyContent: 'center',
  },
  txLeft: {
    flex: 1,
    minWidth: 0,
    paddingRight: 10,
  },
  txDesc: {
    fontSize: 15,
    fontWeight: '500',
  },
  txMeta: {
    fontSize: 12,
    marginTop: 2,
  },
  txRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  txAmount: {
    fontSize: 15,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  separator: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 16,
  },
});
