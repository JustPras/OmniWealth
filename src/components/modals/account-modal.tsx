import React, { useState } from 'react';
import { View, Text, StyleSheet, Modal, TextInput, Pressable, Platform } from 'react-native';
import { Icon } from '../common/icon';
import { GlassCard } from '../common/glass-card';
import { AccountType } from '../../types';
import { useWealth } from '../../store/wealth-context';
import { triggerHaptic } from '../../utils/haptics';
import { useTheme, space, radius, font } from '../../theme/tokens';

interface AccountModalProps {
  visible: boolean;
  onClose: () => void;
}

const POPULAR_PRESETS: { label: string; t: AccountType }[] = [
  { label: 'Bank Jago (Kantong Utama)', t: 'BANK' },
  { label: 'RDN Stockbit Jago', t: 'RDN' },
  { label: 'BCA Tahapan', t: 'BANK' },
  { label: "Mandiri Livin'", t: 'BANK' },
  { label: 'GoPay Utama', t: 'E-WALLET' },
];

export const AccountModal: React.FC<AccountModalProps> = ({ visible, onClose }) => {
  const theme = useTheme();
  const { addAccount } = useWealth();
  const [name, setName] = useState('');
  const [type, setType] = useState<AccountType>('BANK');
  const [accountNumber, setAccountNumber] = useState('');
  const [balance, setBalance] = useState('');

  const handleSubmit = async () => {
    if (!name.trim()) return;
    const numBalance = parseFloat(balance.replace(/\D/g, '')) || 0;

    await addAccount({
      name: name.trim(),
      type,
      accountNumber: accountNumber.trim() || undefined,
      balance: numBalance,
      color: type === 'BANK' ? theme.asset.stock : type === 'RDN' ? theme.gain : theme.asset.crypto,
      icon: type === 'BANK' ? 'landmark' : type === 'RDN' ? 'trending-up' : 'smartphone',
    });

    triggerHaptic('success');
    setName('');
    setAccountNumber('');
    setBalance('');
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View
        style={[
          styles.overlay,
          { backgroundColor: theme.id === 'dark' ? 'rgba(0, 0, 0, 0.72)' : 'rgba(0, 0, 0, 0.36)' },
        ]}
      >
        <View style={styles.modalContent}>
          <GlassCard level="raised" style={styles.cardContainer}>
            {/* Header */}
            <View style={[styles.header, { borderBottomColor: theme.hairline }]}>
              <Text style={[styles.title, { color: theme.text }]}>Tambah Rekening Baru</Text>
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

            {/* Type Selector */}
            <Text style={[styles.inputLabel, { color: theme.textMuted }]}>Tipe akun</Text>
            <View style={styles.typeRow}>
              {(['BANK', 'RDN', 'E-WALLET'] as AccountType[]).map((t) => {
                const isActive = type === t;
                const label = t === 'BANK' ? 'Bank' : t === 'RDN' ? 'RDN' : 'E-Wallet';
                return (
                  <Pressable
                    key={t}
                    onPress={() => {
                      triggerHaptic('selection');
                      setType(t);
                    }}
                    style={[
                      styles.typeButton,
                      {
                        backgroundColor: isActive ? theme.tintSoft : theme.cardElevated,
                        borderColor: isActive ? theme.tint : theme.hairline,
                      },
                    ]}
                  >
                    {t === 'BANK' && (
                      <Icon name="Landmark" size={15} color={isActive ? theme.tint : theme.textMuted} />
                    )}
                    {t === 'RDN' && (
                      <Icon name="TrendingUp" size={15} color={isActive ? theme.tint : theme.textMuted} />
                    )}
                    {t === 'E-WALLET' && (
                      <Icon name="Smartphone" size={15} color={isActive ? theme.tint : theme.textMuted} />
                    )}
                    <Text
                      style={[
                        styles.typeText,
                        { color: isActive ? theme.tint : theme.textMuted, fontWeight: isActive ? '600' : '500' },
                      ]}
                    >
                      {label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {/* Quick Presets */}
            <Text style={[styles.inputLabel, { color: theme.textMuted }]}>Pilih cepat rekening populer</Text>
            <View style={styles.quickPresetRow}>
              {POPULAR_PRESETS.map((p) => (
                <Pressable
                  key={p.label}
                  onPress={() => {
                    triggerHaptic('selection');
                    setName(p.label);
                    setType(p.t);
                  }}
                  style={[
                    styles.quickPresetChip,
                    { backgroundColor: theme.segBg, borderColor: theme.hairline },
                  ]}
                >
                  <Text style={[styles.quickPresetText, { color: theme.textMuted }]}>{p.label}</Text>
                </Pressable>
              ))}
            </View>

            {/* Account Name */}
            <Text style={[styles.inputLabel, { color: theme.textMuted }]}>Nama rekening</Text>
            <TextInput
              style={[
                styles.input,
                {
                  backgroundColor: theme.cardElevated,
                  borderColor: theme.hairline,
                  color: theme.text,
                },
              ]}
              placeholder="Contoh: BCA Tahapan, Mandiri RDN"
              placeholderTextColor={theme.textFaint}
              value={name}
              onChangeText={setName}
            />

            {/* Account Number */}
            <Text style={[styles.inputLabel, { color: theme.textMuted }]}>Nomor rekening (opsional)</Text>
            <TextInput
              style={[
                styles.input,
                {
                  backgroundColor: theme.cardElevated,
                  borderColor: theme.hairline,
                  color: theme.text,
                },
              ]}
              placeholder="Contoh: 8220194821"
              placeholderTextColor={theme.textFaint}
              keyboardType="number-pad"
              value={accountNumber}
              onChangeText={setAccountNumber}
            />

            {/* Initial Balance */}
            <Text style={[styles.inputLabel, { color: theme.textMuted }]}>Saldo awal (Rp)</Text>
            <TextInput
              style={[
                styles.input,
                {
                  backgroundColor: theme.cardElevated,
                  borderColor: theme.hairline,
                  color: theme.text,
                },
              ]}
              placeholder="0"
              placeholderTextColor={theme.textFaint}
              keyboardType="number-pad"
              value={balance}
              onChangeText={setBalance}
            />

            {/* Submit Button */}
            <Pressable
              onPress={handleSubmit}
              disabled={!name.trim()}
              style={[
                styles.submitBtn,
                { backgroundColor: theme.tint, opacity: name.trim() ? 1 : 0.45 },
              ]}
            >
              <Text style={[styles.submitText, { color: theme.onTint }]}>Simpan Rekening</Text>
            </Pressable>
          </GlassCard>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  modalContent: {
    width: '100%',
    maxWidth: 540,
    alignSelf: 'center',
    paddingHorizontal: Platform.OS === 'web' ? space.md : 0,
    paddingBottom: Platform.OS === 'web' ? space.lg : 0,
  },
  cardContainer: {
    padding: space.lg,
    paddingBottom: 34,
    borderBottomLeftRadius: Platform.OS === 'web' ? radius.xl : 0,
    borderBottomRightRadius: Platform.OS === 'web' ? radius.xl : 0,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: space.sm,
    marginBottom: space.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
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
  inputLabel: {
    fontSize: 13,
    fontFamily: font.uiSemi,
    fontWeight: '600',
    marginBottom: 6,
    marginTop: space.sm,
  },
  typeRow: {
    flexDirection: 'row',
    gap: space.sm,
    marginBottom: space.xs,
  },
  typeButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 42,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  typeText: {
    fontSize: 13,
    fontFamily: font.ui,
  },
  quickPresetRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: space.xs,
  },
  quickPresetChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },
  quickPresetText: {
    fontSize: 12,
    fontFamily: font.uiSemi,
    fontWeight: '600',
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
  submitBtn: {
    borderRadius: radius.pill,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: space.lg,
  },
  submitText: {
    fontFamily: font.uiBold,
    fontWeight: '600',
    fontSize: 15,
  },
});
