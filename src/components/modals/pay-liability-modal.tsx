import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TextInput,
  Pressable,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { Icon } from '../common/icon';
import { GlassCard } from '../common/glass-card';
import { Liability } from '../../types';
import { useWealth } from '../../store/wealth-context';
import { triggerHaptic } from '../../utils/haptics';
import { formatIDR } from '../../utils/format';
import { useTheme, space, radius, font } from '../../theme/tokens';

interface PayLiabilityModalProps {
  visible: boolean;
  onClose: () => void;
  liability: Liability | null;
}

export const PayLiabilityModal: React.FC<PayLiabilityModalProps> = ({
  visible,
  onClose,
  liability,
}) => {
  const theme = useTheme();
  const { accounts, payLiability } = useWealth();

  const [amountStr, setAmountStr] = useState('');
  const [selectedAccountId, setSelectedAccountId] = useState<string>('');
  const [notes, setNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Filter accounts that have money and are not crypto
  const eligibleAccounts = useMemo(() => {
    return accounts.filter((a) => a.type !== 'CRYPTO_WALLET');
  }, [accounts]);

  const selectedAccount = useMemo(() => {
    return eligibleAccounts.find((a) => a.id === selectedAccountId) || eligibleAccounts[0];
  }, [eligibleAccounts, selectedAccountId]);

  useEffect(() => {
    if (liability) {
      // Default to full amount
      setAmountStr(String(liability.outstandingAmount));
      setErrorMessage(null);
      if (eligibleAccounts.length > 0) {
        setSelectedAccountId(eligibleAccounts[0].id);
      }
    }
  }, [liability, eligibleAccounts, visible]);

  if (!liability) return null;

  const paymentAmount = parseFloat(amountStr.replace(/\D/g, '')) || 0;
  const isBalanceSufficient = selectedAccount ? selectedAccount.balance >= paymentAmount : false;
  const newLiabilityBalance = Math.max(0, liability.outstandingAmount - paymentAmount);
  const newAccountBalance = selectedAccount ? selectedAccount.balance - paymentAmount : 0;

  const minPaymentAmount = liability.minimumPayment || Math.round(liability.outstandingAmount * 0.1);

  const handleSetFullPayment = () => {
    triggerHaptic('selection');
    setAmountStr(String(liability.outstandingAmount));
  };

  const handleSetMinPayment = () => {
    triggerHaptic('selection');
    setAmountStr(String(minPaymentAmount));
  };

  const handleConfirmPayment = async () => {
    if (!selectedAccount) return;
    if (paymentAmount <= 0) {
      setErrorMessage('Masukkan nominal pembayaran yang valid.');
      return;
    }
    if (!isBalanceSufficient) {
      setErrorMessage(`Saldo ${selectedAccount.name} tidak cukup.`);
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      await payLiability(liability.id, paymentAmount, selectedAccount.id, notes);
      triggerHaptic('success');
      onClose();
    } catch (err: any) {
      setErrorMessage(err.message || 'Gagal memproses pembayaran tagihan.');
      triggerHaptic('warning');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={[
          styles.overlay,
          { backgroundColor: theme.id === 'dark' ? 'rgba(0, 0, 0, 0.72)' : 'rgba(0, 0, 0, 0.36)' },
        ]}
      >
        <View style={styles.modalContent}>
          <GlassCard level="raised" style={styles.cardContainer}>
            {/* Header */}
            <View style={[styles.header, { borderBottomColor: theme.hairline }]}>
              <View style={styles.headerTitleRow}>
                <View style={[styles.headerIconCircle, { backgroundColor: theme.tintSoft }]}>
                  <Icon name="CreditCard" size={16} color={theme.tint} />
                </View>
                <View>
                  <Text style={[styles.title, { color: theme.text }]}>Pelunasan / Bayar Tagihan</Text>
                  <Text style={[styles.subTitle, { color: theme.textMuted }]}>{liability.name}</Text>
                </View>
              </View>
              <Pressable
                accessibilityLabel="Tutup modal"
                accessibilityRole="button"
                onPress={() => {
                  triggerHaptic('light');
                  onClose();
                }}
                hitSlop={10}
                style={[styles.closeBtn, { backgroundColor: theme.segBg }]}
              >
                <Icon name="X" size={18} color={theme.textMuted} />
              </Pressable>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollBody}>
              {/* Liability Summary Card */}
              <View
                style={[
                  styles.summaryBox,
                  { backgroundColor: theme.lossBg, borderColor: theme.loss },
                ]}
              >
                <View style={styles.summaryRow}>
                  <Text style={[styles.summaryLabel, { color: theme.textMuted }]}>
                    Total Tagihan Berjalan
                  </Text>
                  <Text style={[styles.summaryValue, { color: theme.loss }]}>
                    {formatIDR(liability.outstandingAmount)}
                  </Text>
                </View>
                {liability.dueDate && (
                  <View style={[styles.summaryRow, { marginTop: 4 }]}>
                    <Text style={[styles.summarySubLabel, { color: theme.textFaint }]}>
                      Jatuh Tempo
                    </Text>
                    <Text style={[styles.summarySubValue, { color: theme.textMuted }]}>
                      Tanggal {liability.dueDate} tiap bulan
                    </Text>
                  </View>
                )}
              </View>

              {/* Amount Shortcuts */}
              <Text style={[styles.inputLabel, { color: theme.textMuted }]}>Pilih Nominal Pembayaran</Text>
              <View style={styles.shortcutRow}>
                <Pressable
                  onPress={handleSetFullPayment}
                  style={[
                    styles.shortcutBtn,
                    {
                      backgroundColor:
                        paymentAmount === liability.outstandingAmount
                          ? theme.tintSoft
                          : theme.cardElevated,
                      borderColor:
                        paymentAmount === liability.outstandingAmount
                          ? theme.tint
                          : theme.hairline,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.shortcutBtnText,
                      {
                        color:
                          paymentAmount === liability.outstandingAmount
                            ? theme.tint
                            : theme.textMuted,
                        fontWeight: paymentAmount === liability.outstandingAmount ? '600' : '500',
                      },
                    ]}
                  >
                    Bayar Penuh (100%)
                  </Text>
                </Pressable>

                <Pressable
                  onPress={handleSetMinPayment}
                  style={[
                    styles.shortcutBtn,
                    {
                      backgroundColor:
                        paymentAmount === minPaymentAmount
                          ? theme.tintSoft
                          : theme.cardElevated,
                      borderColor:
                        paymentAmount === minPaymentAmount
                          ? theme.tint
                          : theme.hairline,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.shortcutBtnText,
                      {
                        color:
                          paymentAmount === minPaymentAmount
                            ? theme.tint
                            : theme.textMuted,
                        fontWeight: paymentAmount === minPaymentAmount ? '600' : '500',
                      },
                    ]}
                  >
                    Bayar Min (10%)
                  </Text>
                </Pressable>
              </View>

              {/* Custom Amount Input */}
              <TextInput
                style={[
                  styles.input,
                  styles.amountInput,
                  {
                    color: theme.gain,
                    backgroundColor: theme.gainBg,
                    borderColor: theme.gain,
                  },
                ]}
                placeholder="0"
                placeholderTextColor={theme.textFaint}
                keyboardType="numeric"
                value={paymentAmount ? paymentAmount.toLocaleString('id-ID') : ''}
                onChangeText={(t) => setAmountStr(t.replace(/\D/g, ''))}
              />

              {/* Source Account Selector */}
              <Text style={[styles.inputLabel, { color: theme.textMuted }]}>
                Pilih Rekening Sumber Pembayaran
              </Text>
              <View style={styles.accountList}>
                {eligibleAccounts.map((acc) => {
                  const isSelected = selectedAccount?.id === acc.id;
                  const isEnough = acc.balance >= paymentAmount;
                  return (
                    <Pressable
                      key={acc.id}
                      onPress={() => {
                        triggerHaptic('selection');
                        setSelectedAccountId(acc.id);
                      }}
                      style={[
                        styles.accountItem,
                        {
                          backgroundColor: isSelected ? theme.tintSoft : theme.cardElevated,
                          borderColor: isSelected ? theme.tint : theme.hairline,
                        },
                      ]}
                    >
                      <View style={styles.accountItemLeft}>
                        <View
                          style={[
                            styles.accountDot,
                            { backgroundColor: acc.color || theme.tint },
                          ]}
                        />
                        <View>
                          <Text style={[styles.accountName, { color: theme.text }]}>{acc.name}</Text>
                          <Text style={[styles.accountBal, { color: theme.textMuted }]}>
                            Saldo: {formatIDR(acc.balance)}{' '}
                            {!isEnough && paymentAmount > 0 ? '(Kurang)' : ''}
                          </Text>
                        </View>
                      </View>
                      {isSelected && <Icon name="Check" size={16} color={theme.tint} />}
                    </Pressable>
                  );
                })}
              </View>

              {/* Transaction Simulation Preview */}
              <View
                style={[
                  styles.previewCard,
                  { backgroundColor: theme.cardElevated, borderColor: theme.hairline },
                ]}
              >
                <Text style={[styles.previewTitle, { color: theme.textMuted }]}>
                  Simulasi Dampak Pembayaran:
                </Text>
                <View style={styles.previewRow}>
                  <Text style={[styles.previewLabel, { color: theme.textFaint }]}>
                    Sisa Tagihan {liability.name}:
                  </Text>
                  <Text
                    style={[
                      styles.previewValue,
                      { color: newLiabilityBalance === 0 ? theme.gain : theme.loss },
                    ]}
                  >
                    {formatIDR(newLiabilityBalance)} {newLiabilityBalance === 0 ? '✓ Lunas' : ''}
                  </Text>
                </View>
                {selectedAccount && (
                  <View style={styles.previewRow}>
                    <Text style={[styles.previewLabel, { color: theme.textFaint }]}>
                      Sisa Saldo {selectedAccount.name}:
                    </Text>
                    <Text
                      style={[
                        styles.previewValue,
                        { color: isBalanceSufficient ? theme.text : theme.loss },
                      ]}
                    >
                      {formatIDR(newAccountBalance)}
                    </Text>
                  </View>
                )}
              </View>

              {/* Error Alert */}
              {errorMessage && (
                <View
                  style={[
                    styles.errorAlert,
                    { backgroundColor: theme.lossBg, borderColor: theme.loss },
                  ]}
                >
                  <Icon name="AlertCircle" size={14} color={theme.loss} />
                  <Text style={[styles.errorAlertText, { color: theme.loss }]}>{errorMessage}</Text>
                </View>
              )}

              {/* Notes Input */}
              <Text style={[styles.inputLabel, { color: theme.textMuted }]}>
                Catatan Tambahan (opsional)
              </Text>
              <TextInput
                style={[
                  styles.input,
                  {
                    backgroundColor: theme.cardElevated,
                    borderColor: theme.hairline,
                    color: theme.text,
                  },
                ]}
                placeholder="misal: Pembayaran via m-BCA / Transfer BI-FAST"
                placeholderTextColor={theme.textFaint}
                value={notes}
                onChangeText={setNotes}
              />

              {/* Submit Action */}
              <Pressable
                onPress={handleConfirmPayment}
                disabled={isSubmitting || paymentAmount <= 0 || !isBalanceSufficient}
                style={[
                  styles.confirmBtn,
                  { backgroundColor: theme.gain },
                  (isSubmitting || paymentAmount <= 0 || !isBalanceSufficient) &&
                    styles.confirmBtnDisabled,
                ]}
              >
                <Icon name="Check" size={16} color={theme.onTint} />
                <Text style={[styles.confirmBtnText, { color: theme.onTint }]}>
                  {isSubmitting
                    ? 'Memproses...'
                    : `Konfirmasi Bayar ${formatIDR(paymentAmount)}`}
                </Text>
              </Pressable>
            </ScrollView>
          </GlassCard>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  modalContent: {
    maxHeight: '92%',
    width: '100%',
    maxWidth: 540,
    alignSelf: 'center',
    paddingHorizontal: Platform.OS === 'web' ? space.md : 0,
    paddingBottom: Platform.OS === 'web' ? space.lg : 0,
  },
  cardContainer: {
    padding: space.lg,
    borderBottomLeftRadius: Platform.OS === 'web' ? radius.xl : 0,
    borderBottomRightRadius: Platform.OS === 'web' ? radius.xl : 0,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: space.md,
    paddingBottom: space.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  headerIconCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 17,
    fontFamily: font.uiBold,
    fontWeight: '700',
  },
  subTitle: {
    fontSize: 12,
    fontFamily: font.ui,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollBody: {
    gap: 10,
    paddingBottom: space.xl,
  },
  summaryBox: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.lg,
    padding: space.md,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  summaryLabel: {
    fontSize: 13,
    fontFamily: font.ui,
  },
  summaryValue: {
    fontSize: 17,
    fontFamily: font.num,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  summarySubLabel: {
    fontSize: 12,
    fontFamily: font.ui,
  },
  summarySubValue: {
    fontSize: 12,
    fontFamily: font.uiSemi,
    fontWeight: '600',
  },
  inputLabel: {
    fontSize: 12,
    fontFamily: font.uiSemi,
    fontWeight: '600',
    marginTop: 4,
  },
  shortcutRow: {
    flexDirection: 'row',
    gap: 8,
  },
  shortcutBtn: {
    flex: 1,
    minHeight: 40,
    borderRadius: radius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shortcutBtnText: {
    fontSize: 12,
    fontFamily: font.ui,
  },
  input: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.md,
    padding: space.md,
    fontSize: 14,
    fontFamily: font.ui,
  },
  amountInput: {
    fontSize: 19,
    fontFamily: font.num,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  accountList: {
    gap: 6,
  },
  accountItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: space.md,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  accountItemLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  accountDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  accountName: {
    fontSize: 14,
    fontFamily: font.uiSemi,
    fontWeight: '600',
  },
  accountBal: {
    fontSize: 12,
    fontFamily: font.ui,
    marginTop: 1,
    fontVariant: ['tabular-nums'],
  },
  previewCard: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.md,
    padding: space.md,
    gap: 6,
  },
  previewTitle: {
    fontSize: 12,
    fontFamily: font.uiBold,
    fontWeight: '600',
    marginBottom: 2,
  },
  previewRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  previewLabel: {
    fontSize: 12,
    fontFamily: font.ui,
  },
  previewValue: {
    fontSize: 13,
    fontFamily: font.num,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  errorAlert: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.md,
    padding: space.sm,
  },
  errorAlertText: {
    fontSize: 12,
    fontFamily: font.ui,
    flex: 1,
  },
  confirmBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 48,
    borderRadius: radius.pill,
    marginTop: 8,
  },
  confirmBtnDisabled: {
    opacity: 0.45,
  },
  confirmBtnText: {
    fontSize: 15,
    fontFamily: font.uiBold,
    fontWeight: '600',
  },
});
