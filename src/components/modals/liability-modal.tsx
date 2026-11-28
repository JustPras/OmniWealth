import React, { useState, useEffect } from 'react';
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
import { Liability, LiabilityType } from '../../types';
import { useWealth } from '../../store/wealth-context';
import { triggerHaptic } from '../../utils/haptics';
import { useTheme, space, radius, font } from '../../theme/tokens';

interface LiabilityModalProps {
  visible: boolean;
  onClose: () => void;
  liability?: Liability | null;
}

const POPULAR_PRESETS: {
  name: string;
  type: LiabilityType;
  institution: string;
  defaultLimit: number;
  dueDate: number;
}[] = [
  { name: 'BCA Everyday Card', type: 'CREDIT_CARD', institution: 'BCA', defaultLimit: 20000000, dueDate: 20 },
  { name: 'Mandiri Visa Signature', type: 'CREDIT_CARD', institution: 'Mandiri', defaultLimit: 30000000, dueDate: 15 },
  { name: 'Shopee PayLater', type: 'PAYLATER', institution: 'Shopee', defaultLimit: 5000000, dueDate: 5 },
  { name: 'GoPay Later', type: 'PAYLATER', institution: 'GoPay', defaultLimit: 3000000, dueDate: 1 },
  { name: 'Kredivo', type: 'PAYLATER', institution: 'Kredivo', defaultLimit: 10000000, dueDate: 28 },
  { name: 'Cicilan Gadget 0%', type: 'LOAN', institution: 'Bank', defaultLimit: 0, dueDate: 10 },
  { name: 'KPR Rumah', type: 'LOAN', institution: 'Bank', defaultLimit: 0, dueDate: 8 },
];

export const LiabilityModal: React.FC<LiabilityModalProps> = ({
  visible,
  onClose,
  liability,
}) => {
  const theme = useTheme();
  const { addLiability, updateLiability, deleteLiability } = useWealth();

  const [name, setName] = useState('');
  const [type, setType] = useState<LiabilityType>('CREDIT_CARD');
  const [institution, setInstitution] = useState('');
  const [outstandingAmount, setOutstandingAmount] = useState('');
  const [creditLimit, setCreditLimit] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [monthlyInstallment, setMonthlyInstallment] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (liability) {
      setName(liability.name);
      setType(liability.type);
      setInstitution(liability.institution || '');
      setOutstandingAmount(liability.outstandingAmount ? String(liability.outstandingAmount) : '');
      setCreditLimit(liability.creditLimit ? String(liability.creditLimit) : '');
      setDueDate(liability.dueDate ? String(liability.dueDate) : '');
      setMonthlyInstallment(liability.monthlyInstallment ? String(liability.monthlyInstallment) : '');
      setAccountNumber(liability.accountNumber || '');
      setNotes(liability.notes || '');
    } else {
      setName('');
      setType('CREDIT_CARD');
      setInstitution('BCA');
      setOutstandingAmount('');
      setCreditLimit('');
      setDueDate('20');
      setMonthlyInstallment('');
      setAccountNumber('');
      setNotes('');
    }
  }, [liability, visible]);

  const handleApplyPreset = (p: (typeof POPULAR_PRESETS)[0]) => {
    triggerHaptic('selection');
    setName(p.name);
    setType(p.type);
    setInstitution(p.institution);
    if (p.defaultLimit > 0) {
      setCreditLimit(String(p.defaultLimit));
    }
    setDueDate(String(p.dueDate));
  };

  const handleSubmit = async () => {
    if (!name.trim()) return;

    const numOutstanding = parseFloat(outstandingAmount.replace(/\D/g, '')) || 0;
    const numLimit = creditLimit ? parseFloat(creditLimit.replace(/\D/g, '')) : undefined;
    const numDueDate = dueDate ? parseInt(dueDate.replace(/\D/g, ''), 10) : undefined;
    const numInstallment = monthlyInstallment ? parseFloat(monthlyInstallment.replace(/\D/g, '')) : undefined;

    const colorMap: Record<LiabilityType, string> = {
      CREDIT_CARD: '#3B82F6',
      PAYLATER: '#EE4D2D',
      LOAN: '#8B5CF6',
      OTHER: '#F59E0B',
    };

    if (liability) {
      await updateLiability(liability.id, {
        name: name.trim(),
        type,
        institution: institution.trim() || 'Bank',
        outstandingAmount: numOutstanding,
        creditLimit: numLimit,
        dueDate: numDueDate,
        monthlyInstallment: numInstallment,
        accountNumber: accountNumber.trim() || undefined,
        notes: notes.trim() || undefined,
      });
    } else {
      await addLiability({
        name: name.trim(),
        type,
        institution: institution.trim() || 'Bank',
        outstandingAmount: numOutstanding,
        creditLimit: numLimit,
        dueDate: numDueDate,
        monthlyInstallment: numInstallment,
        accountNumber: accountNumber.trim() || undefined,
        color: colorMap[type],
        icon: type === 'CREDIT_CARD' ? 'CreditCard' : type === 'PAYLATER' ? 'Smartphone' : 'Landmark',
        notes: notes.trim() || undefined,
      });
    }

    triggerHaptic('success');
    onClose();
  };

  const handleDelete = async () => {
    if (!liability) return;
    triggerHaptic('medium');
    await deleteLiability(liability.id);
    onClose();
  };

  const inputStyle = [
    styles.input,
    {
      backgroundColor: theme.cardElevated,
      borderColor: theme.hairline,
      color: theme.text,
    },
  ];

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
                <View style={[styles.headerIconCircle, { backgroundColor: theme.lossBg }]}>
                  <Icon name="CreditCard" size={16} color={theme.loss} />
                </View>
                <Text style={[styles.title, { color: theme.text }]}>
                  {liability ? 'Edit Liabilitas & Tagihan' : 'Tambah Utang & Tagihan'}
                </Text>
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
              {/* Type Selector */}
              <Text style={[styles.inputLabel, { color: theme.textMuted }]}>Tipe Liabilitas</Text>
              <View style={styles.typeGrid}>
                {[
                  { key: 'CREDIT_CARD' as LiabilityType, label: 'Kartu Kredit', icon: 'CreditCard' },
                  { key: 'PAYLATER' as LiabilityType, label: 'PayLater', icon: 'Smartphone' },
                  { key: 'LOAN' as LiabilityType, label: 'Cicilan / Pinjaman', icon: 'Landmark' },
                ].map((item) => {
                  const isActive = type === item.key;
                  return (
                    <Pressable
                      key={item.key}
                      onPress={() => {
                        triggerHaptic('selection');
                        setType(item.key);
                      }}
                      style={[
                        styles.typeBtn,
                        {
                          backgroundColor: isActive ? theme.lossBg : theme.cardElevated,
                          borderColor: isActive ? theme.loss : theme.hairline,
                        },
                      ]}
                    >
                      <Icon
                        name={item.icon as any}
                        size={14}
                        color={isActive ? theme.loss : theme.textMuted}
                      />
                      <Text
                        style={[
                          styles.typeBtnText,
                          {
                            color: isActive ? theme.loss : theme.textMuted,
                            fontWeight: isActive ? '600' : '500',
                          },
                        ]}
                        numberOfLines={1}
                      >
                        {item.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {/* Popular Presets */}
              {!liability && (
                <>
                  <Text style={[styles.inputLabel, { color: theme.textMuted }]}>
                    Pilih Cepat Tagihan Populer
                  </Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.presetScroll}>
                    {POPULAR_PRESETS.map((p, idx) => (
                      <Pressable
                        key={idx}
                        onPress={() => handleApplyPreset(p)}
                        style={[
                          styles.presetChip,
                          { backgroundColor: theme.segBg, borderColor: theme.hairline },
                        ]}
                      >
                        <Text style={[styles.presetChipText, { color: theme.text }]}>{p.name}</Text>
                      </Pressable>
                    ))}
                  </ScrollView>
                </>
              )}

              {/* Input Fields */}
              <Text style={[styles.inputLabel, { color: theme.textMuted }]}>Nama Tagihan / Kartu</Text>
              <TextInput
                style={inputStyle}
                placeholder="misal: BCA Everyday Card, Shopee PayLater"
                placeholderTextColor={theme.textFaint}
                value={name}
                onChangeText={setName}
              />

              <View style={styles.rowInputs}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.inputLabel, { color: theme.textMuted }]}>Institusi / Bank</Text>
                  <TextInput
                    style={inputStyle}
                    placeholder="BCA, Mandiri, Shopee"
                    placeholderTextColor={theme.textFaint}
                    value={institution}
                    onChangeText={setInstitution}
                  />
                </View>

                <View style={{ flex: 1 }}>
                  <Text style={[styles.inputLabel, { color: theme.textMuted }]}>No. Kartu (opsional)</Text>
                  <TextInput
                    style={inputStyle}
                    placeholder="misal: 4821"
                    placeholderTextColor={theme.textFaint}
                    keyboardType="number-pad"
                    maxLength={16}
                    value={accountNumber}
                    onChangeText={setAccountNumber}
                  />
                </View>
              </View>

              <Text style={[styles.inputLabel, { color: theme.textMuted }]}>Saldo Tagihan Berjalan (Rp)</Text>
              <TextInput
                style={[
                  styles.input,
                  styles.highlightInput,
                  {
                    backgroundColor: theme.lossBg,
                    borderColor: theme.loss,
                    color: theme.text,
                  },
                ]}
                placeholder="0"
                placeholderTextColor={theme.textFaint}
                keyboardType="numeric"
                value={
                  outstandingAmount
                    ? parseFloat(outstandingAmount.replace(/\D/g, '') || '0').toLocaleString('id-ID')
                    : ''
                }
                onChangeText={(text) => setOutstandingAmount(text.replace(/\D/g, ''))}
              />

              <View style={styles.rowInputs}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.inputLabel, { color: theme.textMuted }]}>
                    {type === 'LOAN' ? 'Cicilan / Bulan (Rp)' : 'Total Limit Kredit (Rp)'}
                  </Text>
                  <TextInput
                    style={inputStyle}
                    placeholder="0"
                    placeholderTextColor={theme.textFaint}
                    keyboardType="numeric"
                    value={
                      type === 'LOAN'
                        ? monthlyInstallment
                          ? parseFloat(monthlyInstallment.replace(/\D/g, '') || '0').toLocaleString('id-ID')
                          : ''
                        : creditLimit
                        ? parseFloat(creditLimit.replace(/\D/g, '') || '0').toLocaleString('id-ID')
                        : ''
                    }
                    onChangeText={(text) => {
                      if (type === 'LOAN') {
                        setMonthlyInstallment(text.replace(/\D/g, ''));
                      } else {
                        setCreditLimit(text.replace(/\D/g, ''));
                      }
                    }}
                  />
                </View>

                <View style={{ flex: 1 }}>
                  <Text style={[styles.inputLabel, { color: theme.textMuted }]}>Tgl Jatuh Tempo (1-31)</Text>
                  <TextInput
                    style={inputStyle}
                    placeholder="misal: 20"
                    placeholderTextColor={theme.textFaint}
                    keyboardType="number-pad"
                    maxLength={2}
                    value={dueDate}
                    onChangeText={setDueDate}
                  />
                </View>
              </View>

              <Text style={[styles.inputLabel, { color: theme.textMuted }]}>Catatan (opsional)</Text>
              <TextInput
                style={inputStyle}
                placeholder="misal: Belanja operasional kantor atau cicilan 0%"
                placeholderTextColor={theme.textFaint}
                value={notes}
                onChangeText={setNotes}
              />

              {/* Action Buttons */}
              <View style={styles.actionRow}>
                {liability && (
                  <Pressable
                    onPress={handleDelete}
                    style={[
                      styles.deleteBtn,
                      { backgroundColor: theme.lossBg, borderColor: theme.loss },
                    ]}
                  >
                    <Icon name="Trash2" size={16} color={theme.loss} />
                    <Text style={[styles.deleteBtnText, { color: theme.loss }]}>Hapus</Text>
                  </Pressable>
                )}

                <Pressable
                  onPress={handleSubmit}
                  disabled={!name.trim()}
                  style={[
                    styles.submitBtn,
                    { backgroundColor: theme.tint },
                    !name.trim() && styles.submitBtnDisabled,
                    liability ? { flex: 2 } : null,
                  ]}
                >
                  <Icon name="Check" size={16} color={theme.onTint} />
                  <Text style={[styles.submitBtnText, { color: theme.onTint }]}>
                    {liability ? 'Simpan Perubahan' : 'Simpan Liabilitas'}
                  </Text>
                </Pressable>
              </View>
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
    maxHeight: '90%',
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
  inputLabel: {
    fontSize: 12,
    fontFamily: font.uiSemi,
    fontWeight: '600',
    marginTop: 4,
  },
  typeGrid: {
    flexDirection: 'row',
    gap: 8,
  },
  typeBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 42,
    paddingHorizontal: 8,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  typeBtnText: {
    fontSize: 12,
    fontFamily: font.ui,
  },
  presetScroll: {
    flexDirection: 'row',
    marginVertical: 2,
  },
  presetChip: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 7,
    marginRight: 6,
  },
  presetChipText: {
    fontSize: 12,
    fontFamily: font.uiSemi,
    fontWeight: '500',
  },
  input: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.md,
    paddingHorizontal: space.md,
    paddingVertical: 12,
    fontSize: 15,
    fontFamily: font.ui,
    fontVariant: ['tabular-nums'],
  },
  highlightInput: {
    borderWidth: 1,
    fontSize: 17,
    fontFamily: font.num,
    fontWeight: '700',
  },
  rowInputs: {
    flexDirection: 'row',
    gap: 8,
  },
  actionRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 12,
  },
  deleteBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 48,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },
  deleteBtnText: {
    fontSize: 14,
    fontFamily: font.uiSemi,
    fontWeight: '600',
  },
  submitBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 48,
    borderRadius: radius.pill,
  },
  submitBtnDisabled: {
    opacity: 0.45,
  },
  submitBtnText: {
    fontSize: 15,
    fontFamily: font.uiBold,
    fontWeight: '600',
  },
});
