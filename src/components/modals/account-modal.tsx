import React, { useMemo, useState } from 'react';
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
import { InstitutionLogo } from '../common/institution-logo';
import { INSTITUTION_CATALOG, InstitutionSpec } from '../../constants/institutions';
import { AccountType } from '../../types';
import { useWealth } from '../../store/wealth-context';
import { triggerHaptic } from '../../utils/haptics';
import { useTheme, space, radius, font, fontSansSemiBold, fontSansExtraBold } from '../../theme/tokens';

interface AccountModalProps {
  visible: boolean;
  onClose: () => void;
}

const CUSTOM_OPTION_ID = '__custom__';

export const AccountModal: React.FC<AccountModalProps> = ({ visible, onClose }) => {
  const theme = useTheme();
  const { addAccount } = useWealth();

  const [type, setType] = useState<AccountType>('BANK');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [customName, setCustomName] = useState('');
  const [showCustomRename, setShowCustomRename] = useState(false);
  const [accountNumber, setAccountNumber] = useState('');
  const [balance, setBalance] = useState('');

  const filteredInstitutions = useMemo(
    () => INSTITUTION_CATALOG.filter((item) => item.type === type),
    [type]
  );

  const selectedInstitution: InstitutionSpec | undefined = useMemo(
    () => filteredInstitutions.find((item) => item.id === selectedId),
    [filteredInstitutions, selectedId]
  );

  const isCustomMode = selectedId === CUSTOM_OPTION_ID;
  const resolvedAccountName = isCustomMode
    ? customName.trim()
    : showCustomRename && customName.trim()
      ? customName.trim()
      : selectedInstitution?.defaultAccountName || '';

  const canSubmit = Boolean(resolvedAccountName);

  const resetForm = () => {
    setType('BANK');
    setSelectedId(null);
    setCustomName('');
    setShowCustomRename(false);
    setAccountNumber('');
    setBalance('');
  };

  const handleClose = () => {
    triggerHaptic('light');
    onClose();
  };

  const handleSelectType = (nextType: AccountType) => {
    triggerHaptic('selection');
    setType(nextType);
    setSelectedId(null);
    setCustomName('');
    setShowCustomRename(false);
  };

  const handleSelectInstitution = (item: InstitutionSpec) => {
    triggerHaptic('selection');
    setSelectedId(item.id);
    if (!showCustomRename) {
      setCustomName(item.defaultAccountName);
    }
  };

  const handleSelectCustom = () => {
    triggerHaptic('selection');
    setSelectedId(CUSTOM_OPTION_ID);
    setCustomName('');
    setShowCustomRename(false);
  };

  const handleSubmit = async () => {
    if (!canSubmit) return;
    const numBalance = parseFloat(balance.replace(/\D/g, '')) || 0;

    await addAccount({
      name: resolvedAccountName,
      type,
      accountNumber: accountNumber.trim() || undefined,
      balance: numBalance,
      color:
        selectedInstitution?.bgColor ||
        (type === 'BANK' ? theme.asset.stock : type === 'RDN' ? theme.gain : theme.asset.crypto),
      icon: type === 'BANK' ? 'landmark' : type === 'RDN' ? 'trending-up' : 'smartphone',
    });

    triggerHaptic('success');
    resetForm();
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={handleClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={[
          styles.overlay,
          { backgroundColor: theme.id === 'dark' ? 'rgba(0, 0, 0, 0.76)' : 'rgba(0, 0, 0, 0.42)' },
        ]}
      >
        <Pressable style={StyleSheet.absoluteFill} onPress={handleClose} />

        <View style={styles.modalContent}>
          <GlassCard level="raised" style={styles.cardContainer}>
            {/* Header */}
            <View style={[styles.header, { borderBottomColor: theme.hairline }]}>
              <Text style={[styles.title, { color: theme.text }]}>Tambah Rekening Baru</Text>
              <Pressable
                accessibilityLabel="Tutup modal"
                accessibilityRole="button"
                onPress={handleClose}
                hitSlop={10}
                style={[styles.closeBtn, { backgroundColor: theme.segBg }]}
              >
                <Icon name="X" size={18} color={theme.textMuted} />
              </Pressable>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.scrollBody}
            >
              {/* 1. Account Type Tabs */}
              <Text style={[styles.inputLabel, { color: theme.textMuted }]}>Tipe akun</Text>
              <View style={styles.typeRow}>
                {(['BANK', 'RDN', 'E-WALLET'] as AccountType[]).map((t) => {
                  const isActive = type === t;
                  const label = t === 'BANK' ? 'Bank' : t === 'RDN' ? 'RDN' : 'E-Wallet';
                  return (
                    <Pressable
                      key={t}
                      onPress={() => handleSelectType(t)}
                      accessibilityRole="button"
                      accessibilityState={{ selected: isActive }}
                      style={[
                        styles.typeButton,
                        {
                          backgroundColor: isActive ? theme.tintSoft : theme.cardElevated,
                          borderColor: isActive ? theme.tint : theme.hairline,
                        },
                      ]}
                    >
                      <Icon
                        name={t === 'BANK' ? 'Landmark' : t === 'RDN' ? 'TrendingUp' : 'Smartphone'}
                        size={15}
                        color={isActive ? theme.tintText : theme.textMuted}
                      />
                      <Text
                        style={[
                          styles.typeText,
                          {
                            color: isActive ? theme.tintText : theme.textMuted,
                            fontFamily: isActive ? fontSansSemiBold : font.ui,
                          },
                        ]}
                      >
                        {label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {/* 2. Institution Picker Grid with Logos (No typing needed!) */}
              <View style={styles.pickerHeaderRow}>
                <Text style={[styles.inputLabel, { color: theme.textMuted, marginTop: 0, marginBottom: 0 }]}>
                  Pilih {type === 'BANK' ? 'Bank' : type === 'RDN' ? 'Sekuritas / RDN' : 'E-Wallet'}
                </Text>
                {selectedInstitution ? (
                  <Pressable
                    onPress={() => {
                      triggerHaptic('selection');
                      setShowCustomRename((prev) => {
                        if (!prev) setCustomName(selectedInstitution.defaultAccountName);
                        return !prev;
                      });
                    }}
                    hitSlop={8}
                  >
                    <Text style={[styles.renameLink, { color: theme.tintText }]}>
                      {showCustomRename ? 'Pakai nama standar' : 'Ubah label'}
                    </Text>
                  </Pressable>
                ) : null}
              </View>

              <View style={styles.logoGrid}>
                {filteredInstitutions.map((item) => {
                  const isSelected = selectedId === item.id;
                  return (
                    <Pressable
                      key={item.id}
                      onPress={() => handleSelectInstitution(item)}
                      accessibilityRole="button"
                      accessibilityState={{ selected: isSelected }}
                      accessibilityLabel={`Pilih ${item.defaultAccountName}`}
                      style={({ pressed }) => [
                        styles.institutionCard,
                        {
                          backgroundColor: isSelected ? theme.tintSoft : theme.cardElevated,
                          borderColor: isSelected ? theme.tint : theme.hairline,
                          opacity: pressed ? 0.8 : 1,
                        },
                      ]}
                    >
                      <InstitutionLogo institution={item} size={34} />
                      <Text
                        style={[
                          styles.institutionLabel,
                          {
                            color: isSelected ? theme.tintText : theme.text,
                            fontFamily: isSelected ? fontSansSemiBold : font.ui,
                          },
                        ]}
                        numberOfLines={2}
                      >
                        {item.shortName}
                      </Text>
                    </Pressable>
                  );
                })}

                {/* Custom / Other institution option */}
                <Pressable
                  onPress={handleSelectCustom}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isCustomMode }}
                  accessibilityLabel="Pilih bank atau rekening lainnya"
                  style={({ pressed }) => [
                    styles.institutionCard,
                    {
                      backgroundColor: isCustomMode ? theme.tintSoft : theme.cardElevated,
                      borderColor: isCustomMode ? theme.tint : theme.hairline,
                      opacity: pressed ? 0.8 : 1,
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.customPlusBadge,
                      { backgroundColor: theme.segBg },
                    ]}
                  >
                    <Icon
                      name="Plus"
                      size={16}
                      color={isCustomMode ? theme.tintText : theme.textMuted}
                    />
                  </View>
                  <Text
                    style={[
                      styles.institutionLabel,
                      {
                        color: isCustomMode ? theme.tintText : theme.textMuted,
                        fontFamily: isCustomMode ? fontSansSemiBold : font.ui,
                      },
                    ]}
                    numberOfLines={2}
                  >
                    Lainnya
                  </Text>
                </Pressable>
              </View>

              {/* Manual input shown ONLY for 'Lainnya' or when user explicitly clicks 'Ubah label' */}
              {(isCustomMode || showCustomRename) && (
                <>
                  <Text style={[styles.inputLabel, { color: theme.textMuted }]}>
                    {isCustomMode ? 'Nama rekening' : 'Label khusus rekening (opsional)'}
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
                    placeholder="Contoh: Bank Syariah Indonesia, BRI Gaji"
                    placeholderTextColor={theme.textFaint}
                    value={customName}
                    onChangeText={setCustomName}
                  />
                </>
              )}

              {/* Account Number */}
              <Text style={[styles.inputLabel, { color: theme.textMuted }]}>
                Nomor rekening (opsional, cukup 4 digit terakhir)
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
                placeholder="Contoh: 8509 atau 8220194821"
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
                disabled={!canSubmit}
                accessibilityRole="button"
                accessibilityLabel={
                  canSubmit ? `Simpan rekening ${resolvedAccountName}` : 'Pilih bank terlebih dahulu'
                }
                style={[
                  styles.submitBtn,
                  { backgroundColor: theme.tint, opacity: canSubmit ? 1 : 0.45 },
                ]}
              >
                <Text style={[styles.submitText, { color: theme.onTint }]}>
                  {canSubmit ? `Simpan ${resolvedAccountName}` : 'Pilih Bank / Institusi Dahulu'}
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
    width: '100%',
    maxWidth: 540,
    maxHeight: '88%',
    alignSelf: 'center',
    paddingHorizontal: Platform.OS === 'web' ? space.md : 0,
    paddingBottom: Platform.OS === 'web' ? space.lg : 0,
  },
  cardContainer: {
    padding: space.lg,
    paddingBottom: 24,
    borderBottomLeftRadius: Platform.OS === 'web' ? radius.xl : 0,
    borderBottomRightRadius: Platform.OS === 'web' ? radius.xl : 0,
  },
  scrollBody: {
    paddingBottom: 12,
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
    fontFamily: fontSansExtraBold,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inputLabel: {
    fontSize: 13,
    fontFamily: fontSansSemiBold,
    marginBottom: 6,
    marginTop: space.sm,
  },
  pickerHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: space.md,
    marginBottom: 8,
  },
  renameLink: {
    fontSize: 13,
    fontFamily: fontSansSemiBold,
  },
  typeRow: {
    flexDirection: 'row',
    gap: space.sm,
  },
  typeButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 44,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  typeText: {
    fontSize: 13,
  },
  logoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  institutionCard: {
    width: '31.5%',
    minHeight: 78,
    paddingHorizontal: 8,
    paddingVertical: 10,
    borderRadius: radius.md,
    borderWidth: 1.25,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  institutionLabel: {
    fontSize: 12,
    textAlign: 'center',
    lineHeight: 15,
  },
  customPlusBadge: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  input: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    fontFamily: font.ui,
  },
  submitBtn: {
    minHeight: 50,
    borderRadius: radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: space.lg,
    paddingHorizontal: space.md,
  },
  submitText: {
    fontSize: 15,
    fontFamily: fontSansSemiBold,
  },
});
