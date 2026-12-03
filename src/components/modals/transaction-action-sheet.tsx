import React from 'react';
import {
  Modal,
  View,
  Text,
  Pressable,
  StyleSheet,
  Platform,
} from 'react-native';
import { BlurView } from 'expo-blur';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from '../common/icon';
import { Transaction } from '../../types';
import { formatIDR, formatDate } from '../../utils/format';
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
 * Apple HIG Action Sheet for deleting 1 or N transactions.
 * - Per `liquid-glass.md > React Native`: real `BlurView` + translucent fill on iOS/Web,
 *   opaque elevated dark/light surface with high-contrast scrim on Android (avoids blur bleed-through).
 * - Per `accessibility.md > Vision`: >= 4.5:1 body contrast, 54pt hit targets, icon paired with red color.
 * - Per `action-sheets.md > Best practices`: destructive option at top, separate Cancel at bottom.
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

  const isBulk = bulkCount > 0;
  if (!visible || (!transaction && !isBulk)) return null;

  const destructiveTitle = isBulk ? `Hapus ${bulkCount} Mutasi` : 'Hapus Mutasi Ini';
  const headerTitle = isBulk
    ? `Hapus ${bulkCount} mutasi terpilih?`
    : transaction?.description || 'Detail Mutasi';
  const headerSubtitle = isBulk
    ? 'Semua saldo rekening terkait akan disesuaikan kembali.'
    : transaction
      ? `${formatDate(transaction.transactionDate)} · ${transaction.accountName || 'Kas'}${
          transaction.destinationAccountName ? ` → ${transaction.destinationAccountName}` : ''
        }`
      : '';
  const impactNote = !isBulk && transaction ? describeBalanceImpact(transaction) : null;

  const isInc = transaction?.type === 'INCOME';
  const isTransfer = Boolean(
    transaction && (transaction.type === 'TRANSFER' || transaction.isInternalTransfer)
  );
  const formattedAmount = transaction
    ? `${isTransfer ? '⇄ ' : isInc ? '+' : '−'}${formatIDR(Math.abs(transaction.amount))}`
    : null;

  // Solid opaque elevated surface on Android so underlying ledger text never bleeds through.
  // Regular translucent fill + BlurView on iOS/Web per `liquid-glass.md > React Native`.
  const backdropColor = isDark ? 'rgba(0, 0, 0, 0.76)' : 'rgba(0, 0, 0, 0.42)';
  const sheetBg =
    Platform.OS === 'ios'
      ? isDark
        ? 'rgba(30, 30, 32, 0.88)'
        : 'rgba(255, 255, 255, 0.90)'
      : Platform.OS === 'web'
        ? theme.glass.frost
        : theme.cardElevated; // #2C2C2E dark / #F2F2F7? Wait: use #FFFFFF in light so Android sheet pops crisply!
  const resolvedSheetBg =
    Platform.OS === 'android' ? (isDark ? '#242426' : '#FFFFFF') : sheetBg;
  const insetBoxBg = isDark ? theme.card : theme.cardElevated;
  const cancelBg = isDark ? '#242426' : '#FFFFFF';
  const borderCol = isDark ? 'rgba(255, 255, 255, 0.12)' : theme.cardBorder;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={[styles.backdrop, { backgroundColor: backdropColor }]}>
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
        >
          {/* Primary Action Card */}
          <View
            style={[
              styles.groupCard,
              shadow.e2,
              {
                backgroundColor: resolvedSheetBg,
                borderColor: borderCol,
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
          </View>

          {/* Separate Cancel Pill (Apple HIG Action Sheet standard) */}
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
            <Text style={[styles.cancelLabel, { color: theme.tintText }]}>Batal</Text>
          </Pressable>
        </View>
      </View>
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
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 16,
  },
  cancelLabel: {
    fontSize: 17,
    fontFamily: fontSansExtraBold,
  },
});
