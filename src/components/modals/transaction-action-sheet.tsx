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
    return `${formatIDR(amt)} dikurangi kembali dari ${accountName}.`;
  }
  return `${formatIDR(amt)} dikembalikan ke saldo ${accountName}.`;
}

/**
 * Apple HIG Action Sheet for deleting 1 or N transactions.
 * Uses Liquid Glass solely on this floating functional surface (`liquid-glass.md`),
 * places the destructive action at the top (`action-sheets.md`),
 * pairs color with an icon (`accessibility.md`), and separates Cancel at the bottom.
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
  const isTransfer = Boolean(transaction && (transaction.type === 'TRANSFER' || transaction.isInternalTransfer));
  const formattedAmount = transaction
    ? `${isTransfer ? '⇄ ' : isInc ? '+' : '−'}${formatIDR(Math.abs(transaction.amount))}`
    : null;

  const sheetSurfaceStyle = {
    backgroundColor: Platform.OS === 'web' ? theme.glass.frost : undefined,
    borderColor: theme.rim.mid,
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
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
          {/* Primary Action Group (Floating Liquid Glass Functional Layer) */}
          <View style={[styles.groupCard, sheetSurfaceStyle]}>
            {Platform.OS !== 'web' && (
              <BlurView
                intensity={isDark ? 65 : 75}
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
                  numberOfLines={2}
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
                <View style={[styles.impactPill, { backgroundColor: theme.tintSoft }]}>
                  <Icon name="RefreshCw" size={13} color={theme.tintText} />
                  <Text style={[styles.impactText, { color: theme.tintText }]}>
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
              {
                backgroundColor: theme.card,
                borderColor: theme.rim.mid,
                opacity: pressed ? 0.82 : 1,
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
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    justifyContent: 'flex-end',
  },
  sheetContainer: {
    paddingHorizontal: space.md,
    gap: 10,
  },
  groupCard: {
    borderRadius: radius.xl,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  grabberWrap: {
    alignItems: 'center',
    paddingTop: 10,
    paddingBottom: 4,
  },
  grabber: {
    width: 36,
    height: 5,
    borderRadius: 999,
    opacity: 0.45,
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
    marginTop: 4,
  },
  impactPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: radius.sm,
  },
  impactText: {
    flex: 1,
    fontSize: 12,
    fontFamily: fontSansSemiBold,
    lineHeight: 16,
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
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelLabel: {
    fontSize: 17,
    fontFamily: fontSansExtraBold,
  },
});
