import React, { useState } from 'react';
import { View, Text, StyleSheet, Modal, TextInput, Pressable, Platform } from 'react-native';
import { Icon } from '../common/icon';
import { GlassCard } from '../common/glass-card';
import { LogoSpinner } from '../common/logo-loader';
import { useWealth } from '../../store/wealth-context';
import { formatIDR } from '../../utils/format';
import { triggerHaptic } from '../../utils/haptics';
import { BankMutationResult } from '../../types';
import { useTheme, space, radius, font } from '../../theme/tokens';

interface NotificationSimulatorModalProps {
  visible: boolean;
  onClose: () => void;
}

const PRESETS = [
  {
    id: 'p1',
    title: 'QRIS Kopi',
    text: 'Transaksi QRIS Rp 48.500 di Kopi Kenangan berhasil dari rekening BCA Tahapan',
  },
  {
    id: 'p2',
    title: 'Gaji Bulanan',
    text: 'Transfer masuk BI-FAST Rp 2.500.000 dari PT Karya Digital ke Mandiri Livin',
  },
  {
    id: 'p3',
    title: 'Top Up RDN',
    text: 'Top up RDN Stockbit BCA sebesar Rp 1.000.000 dari BCA Tahapan berhasil',
  },
];

export const NotificationSimulatorModal: React.FC<NotificationSimulatorModalProps> = ({
  visible,
  onClose,
}) => {
  const theme = useTheme();
  const { applyMutationText } = useWealth();
  const [inputText, setInputText] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [lastResult, setLastResult] = useState<BankMutationResult | null>(null);

  const handleProcess = async () => {
    if (!inputText.trim()) return;
    setIsProcessing(true);
    triggerHaptic('medium');

    try {
      const result = await applyMutationText(inputText);
      setLastResult(result);
      triggerHaptic('success');
    } catch {
      triggerHaptic('warning');
    } finally {
      setIsProcessing(false);
    }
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
            <View style={[styles.header, { borderBottomColor: theme.hairline }]}>
              <Text style={[styles.title, { color: theme.text }]}>Simulasi Notifikasi Mutasi</Text>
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

            <Text style={[styles.label, { color: theme.textMuted }]}>
              Pilih preset simulasi notifikasi SMS/QRIS:
            </Text>
            <View style={styles.presetRow}>
              {PRESETS.map((p) => (
                <Pressable
                  key={p.id}
                  onPress={() => {
                    triggerHaptic('selection');
                    setInputText(p.text);
                  }}
                  style={[
                    styles.presetChip,
                    { backgroundColor: theme.segBg, borderColor: theme.hairline },
                  ]}
                >
                  <Text style={[styles.presetChipText, { color: theme.text }]} numberOfLines={1}>
                    {p.title}
                  </Text>
                </Pressable>
              ))}
            </View>

            <TextInput
              style={[
                styles.input,
                {
                  backgroundColor: theme.cardElevated,
                  borderColor: theme.hairline,
                  color: theme.text,
                },
              ]}
              placeholder="Ketik atau tempel teks notifikasi..."
              placeholderTextColor={theme.textFaint}
              multiline
              numberOfLines={3}
              value={inputText}
              onChangeText={setInputText}
            />

            {lastResult && (
              <View
                style={[
                  styles.resultBox,
                  { backgroundColor: theme.gainBg, borderColor: theme.gain },
                ]}
              >
                <Text style={[styles.resultTitle, { color: theme.gain }]}>
                  {lastResult.type}: {formatIDR(lastResult.amount)}
                </Text>
                <Text style={[styles.resultSubtitle, { color: theme.textMuted }]}>
                  {lastResult.bankName} • {lastResult.category}
                </Text>
              </View>
            )}

            <Pressable
              onPress={handleProcess}
              disabled={isProcessing || !inputText.trim()}
              style={[
                styles.submitBtn,
                { backgroundColor: theme.tint },
                (!inputText.trim() || isProcessing) && styles.disabledBtn,
              ]}
            >
              {isProcessing ? (
                <LogoSpinner color={theme.onTint} size={20} />
              ) : (
                <Text style={[styles.submitText, { color: theme.onTint }]}>Proses Notifikasi</Text>
              )}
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
    marginBottom: space.md,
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
  label: {
    fontSize: 13,
    fontFamily: font.uiSemi,
    fontWeight: '600',
    marginBottom: space.xs,
  },
  presetRow: {
    flexDirection: 'row',
    gap: space.sm,
    marginBottom: space.md,
  },
  presetChip: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  presetChipText: {
    fontSize: 12,
    fontFamily: font.uiSemi,
    fontWeight: '600',
  },
  input: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.md,
    paddingHorizontal: space.md,
    paddingVertical: 12,
    fontSize: 14,
    fontFamily: font.ui,
    minHeight: 80,
    textAlignVertical: 'top',
    marginBottom: space.md,
  },
  resultBox: {
    padding: space.md,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: space.md,
  },
  resultTitle: {
    fontSize: 14,
    fontFamily: font.uiBold,
    fontWeight: '600',
  },
  resultSubtitle: {
    fontSize: 12,
    fontFamily: font.ui,
    marginTop: 2,
  },
  submitBtn: {
    borderRadius: radius.pill,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabledBtn: {
    opacity: 0.45,
  },
  submitText: {
    fontFamily: font.uiBold,
    fontWeight: '600',
    fontSize: 15,
  },
});
