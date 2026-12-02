import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TextInput,
  Pressable,
  ScrollView,
  Platform,
} from 'react-native';
import { Icon } from '../common/icon';
import { GlassCard } from '../common/glass-card';
import { LogoSpinner } from '../common/logo-loader';
import { CryptoNetworkType, CryptoWalletToken } from '../../types';
import { useWealth } from '../../store/wealth-context';
import { CryptoWalletService } from '../../services/crypto-wallet-service';
import { triggerHaptic } from '../../utils/haptics';
import { formatCurrency } from '../../utils/format';
import { useTheme, space, radius, font } from '../../theme/tokens';

interface CryptoWalletModalProps {
  visible: boolean;
  onClose: () => void;
}

export const CryptoWalletModal: React.FC<CryptoWalletModalProps> = ({ visible, onClose }) => {
  const theme = useTheme();
  const { addCryptoWallet, currency, usdRate } = useWealth();

  const [importMode, setImportMode] = useState<'SINGLE' | 'BATCH'>('BATCH');
  const [batchText, setBatchText] = useState('');
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [networkType, setNetworkType] = useState<CryptoNetworkType>('EVM');
  const [isScanning, setIsScanning] = useState(false);
  const [scanResult, setScanResult] = useState<{
    chains: string[];
    tokens: CryptoWalletToken[];
    totalBalanceIdr: number;
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Extracted addresses from batch text
  const detectedAddresses = React.useMemo(() => {
    return CryptoWalletService.extractAddresses(batchText);
  }, [batchText]);

  // Reset modal state on open/close
  React.useEffect(() => {
    if (visible) {
      setName('');
      setAddress('');
      setBatchText('');
      setImportMode('BATCH');
      setNetworkType('EVM');
      setScanResult(null);
      setErrorMsg(null);
      setIsScanning(false);
      setIsSubmitting(false);
    }
  }, [visible]);

  // Handle address change & auto-detect network
  const handleAddressChange = (text: string) => {
    const trimmed = text.trim();
    setAddress(trimmed);
    setErrorMsg(null);
    setScanResult(null);

    const detected = CryptoWalletService.detectNetworkType(trimmed);
    if (detected && detected !== networkType) {
      setNetworkType(detected);
    }
  };

  // Perform live on-chain scan for single address
  const handleScanPreview = async () => {
    const clean = address.trim();
    if (!clean) {
      setErrorMsg('Masukkan alamat publik terlebih dahulu');
      triggerHaptic('warning');
      return;
    }

    if (!CryptoWalletService.isValidAddress(clean, networkType)) {
      setErrorMsg(`Format alamat ${networkType} tidak valid`);
      triggerHaptic('warning');
      return;
    }

    setIsScanning(true);
    setErrorMsg(null);
    triggerHaptic('light');

    try {
      const res = await CryptoWalletService.scanWallet(clean, networkType);
      setScanResult({
        chains: res.chains,
        tokens: res.tokens,
        totalBalanceIdr: res.totalBalanceIdr,
      });
      triggerHaptic('success');
    } catch (e: any) {
      setErrorMsg(e?.message || 'Gagal memindai blockchain. Periksa koneksi.');
      triggerHaptic('warning');
    } finally {
      setIsScanning(false);
    }
  };

  // Submit single wallet
  const handleSingleSubmit = async () => {
    const clean = address.trim();
    if (!clean) {
      setErrorMsg('Alamat publik wajib diisi');
      triggerHaptic('warning');
      return;
    }

    if (!CryptoWalletService.isValidAddress(clean, networkType)) {
      setErrorMsg(`Format alamat ${networkType} tidak valid`);
      triggerHaptic('warning');
      return;
    }

    setIsSubmitting(true);
    triggerHaptic('medium');

    try {
      await addCryptoWallet(
        name.trim() || `Dompet ${networkType}`,
        clean,
        networkType
      );
      triggerHaptic('success');
      onClose();
    } catch (e: any) {
      setErrorMsg(e?.message || 'Gagal menambahkan dompet Web3.');
      triggerHaptic('warning');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Submit batch multi-addresses at once
  const handleBatchSubmit = async () => {
    if (detectedAddresses.length === 0) {
      setErrorMsg('Tidak ada alamat valid yang terdeteksi dari teks.');
      triggerHaptic('warning');
      return;
    }

    setIsSubmitting(true);
    triggerHaptic('medium');

    try {
      for (const item of detectedAddresses) {
        await addCryptoWallet(
          `Dompet ${item.networkType}`,
          item.address,
          item.networkType
        );
      }
      triggerHaptic('success');
      onClose();
    } catch (e: any) {
      setErrorMsg(e?.message || 'Gagal menambahkan beberapa dompet.');
      triggerHaptic('warning');
    } finally {
      setIsSubmitting(false);
    }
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
              <View>
                <View style={styles.badgeRow}>
                  <View style={[styles.liveDot, { backgroundColor: theme.gain }]} />
                  <Text style={[styles.badgeText, { color: theme.gain }]}>Auto-Sync On-Chain</Text>
                </View>
                <Text style={[styles.title, { color: theme.text }]}>Hubungkan Dompet Web3</Text>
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

            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.scrollContent}
              keyboardShouldPersistTaps="handled"
            >
              {/* Import Mode Switcher */}
              <View style={styles.modeRow}>
                <Pressable
                  onPress={() => {
                    triggerHaptic('selection');
                    setImportMode('BATCH');
                    setErrorMsg(null);
                  }}
                  style={[
                    styles.modeTab,
                    {
                      backgroundColor: importMode === 'BATCH' ? theme.tintSoft : theme.cardElevated,
                      borderColor: importMode === 'BATCH' ? theme.tint : theme.hairline,
                    },
                  ]}
                >
                  <View style={styles.batchTagRow}>
                    <Icon
                      name="Zap"
                      size={13}
                      color={importMode === 'BATCH' ? theme.tint : theme.textMuted}
                    />
                    <Text
                      style={[
                        styles.modeTabText,
                        {
                          color: importMode === 'BATCH' ? theme.tint : theme.textMuted,
                          fontWeight: importMode === 'BATCH' ? '600' : '500',
                        },
                      ]}
                    >
                      Tempel Sekaligus
                    </Text>
                    <View style={[styles.quickBadge, { backgroundColor: theme.gainBg }]}>
                      <Text style={[styles.quickBadgeText, { color: theme.gain }]}>Utama</Text>
                    </View>
                  </View>
                </Pressable>

                <Pressable
                  onPress={() => {
                    triggerHaptic('selection');
                    setImportMode('SINGLE');
                    setErrorMsg(null);
                  }}
                  style={[
                    styles.modeTab,
                    {
                      backgroundColor: importMode === 'SINGLE' ? theme.tintSoft : theme.cardElevated,
                      borderColor: importMode === 'SINGLE' ? theme.tint : theme.hairline,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.modeTabText,
                      {
                        color: importMode === 'SINGLE' ? theme.tint : theme.textMuted,
                        fontWeight: importMode === 'SINGLE' ? '600' : '500',
                      },
                    ]}
                  >
                    Input Tunggal
                  </Text>
                </Pressable>
              </View>

              {importMode === 'BATCH' ? (
                /* BATCH MODE: PASTE ALL AT ONCE */
                <View style={styles.batchContainer}>
                  <View style={styles.labelRow}>
                    <Text style={[styles.inputLabel, { color: theme.textMuted }]}>
                      Tempel Daftar Alamat Publik
                    </Text>
                    <View style={[styles.readOnlyTagPill, { backgroundColor: theme.tintSoft }]}>
                      <Text style={[styles.readOnlyTag, { color: theme.tint }]}>
                        Deteksi Multi-Chain
                      </Text>
                    </View>
                  </View>
                  <TextInput
                    style={[
                      styles.batchInput,
                      {
                        backgroundColor: theme.cardElevated,
                        borderColor: theme.hairline,
                        color: theme.text,
                      },
                    ]}
                    placeholder={`Tempel satu atau beberapa alamat publik di sini.\nBisa dipisah baris, koma, spasi, atau teks bebas.\nContoh:\n0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045\nvines1vzrYbzLMRdu58sy5XTSEPbEK9aZXgHG7xXt21\nbc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq`}
                    placeholderTextColor={theme.textFaint}
                    multiline
                    numberOfLines={5}
                    value={batchText}
                    onChangeText={(t) => {
                      setBatchText(t);
                      setErrorMsg(null);
                    }}
                    autoCapitalize="none"
                    autoCorrect={false}
                  />

                  {/* Detected Address Chips */}
                  <View
                    style={[
                      styles.detectedSummaryBox,
                      { backgroundColor: theme.cardElevated, borderColor: theme.hairline },
                    ]}
                  >
                    <Text style={[styles.detectedSummaryTitle, { color: theme.textMuted }]}>
                      {detectedAddresses.length > 0
                        ? `Terdeteksi ${detectedAddresses.length} Alamat Blockchain Valid:`
                        : 'Tempel alamat publik untuk mendeteksi otomatis'}
                    </Text>
                    {detectedAddresses.length > 0 && (
                      <View style={styles.detectedPillsRow}>
                        {detectedAddresses.map((item, idx) => (
                          <View
                            key={`${item.address}-${idx}`}
                            style={[
                              styles.detectedPill,
                              { backgroundColor: theme.tintSoft, borderColor: theme.tint },
                            ]}
                          >
                            <View style={[styles.chainPillDot, { backgroundColor: theme.tint }]} />
                            <Text style={[styles.detectedPillNetwork, { color: theme.tint }]}>
                              {item.networkType === 'EVM' ? 'EVM (11 Chain)' : item.networkType}
                            </Text>
                            <Text style={[styles.detectedPillAddress, { color: theme.textMuted }]}>
                              {CryptoWalletService.truncateAddress(item.address, 5, 4)}
                            </Text>
                          </View>
                        ))}
                      </View>
                    )}
                  </View>

                  {/* Submit Batch Button */}
                  <Pressable
                    onPress={handleBatchSubmit}
                    disabled={isSubmitting || detectedAddresses.length === 0}
                    style={[
                      styles.submitBtn,
                      { backgroundColor: theme.tint },
                      (detectedAddresses.length === 0 || isSubmitting) && styles.disabledSubmitBtn,
                    ]}
                  >
                    {isSubmitting ? (
                      <LogoSpinner size={20} color={theme.onTint} />
                    ) : (
                      <>
                        <Icon name="Link2" size={16} color={theme.onTint} />
                        <Text style={[styles.submitBtnText, { color: theme.onTint }]}>
                          {detectedAddresses.length > 0
                            ? `Hubungkan ${detectedAddresses.length} Dompet Sekaligus`
                            : 'Tempel Alamat Terlebih Dahulu'}
                        </Text>
                      </>
                    )}
                  </Pressable>
                </View>
              ) : (
                /* SINGLE MODE: ONE BY ONE */
                <View>
                  {/* Network Selector Tabs */}
                  <Text style={[styles.inputLabel, { color: theme.textMuted }]}>
                    Pilih Jaringan Blockchain
                  </Text>
                  <View style={styles.networkRow}>
                    {(['EVM', 'SOLANA', 'BITCOIN', 'SUI', 'TRON', 'TON'] as CryptoNetworkType[]).map((net) => {
                      const isActive = networkType === net;
                      const label =
                        net === 'EVM'
                          ? 'EVM (11)'
                          : net === 'SOLANA'
                          ? 'Solana'
                          : net === 'BITCOIN'
                          ? 'Bitcoin'
                          : net === 'SUI'
                          ? 'Sui'
                          : net === 'TRON'
                          ? 'TRON'
                          : 'TON';
                      return (
                        <Pressable
                          key={net}
                          onPress={() => {
                            triggerHaptic('selection');
                            setNetworkType(net);
                            setScanResult(null);
                            setErrorMsg(null);
                          }}
                          style={[
                            styles.networkTab,
                            {
                              backgroundColor: isActive ? theme.tintSoft : theme.cardElevated,
                              borderColor: isActive ? theme.tint : theme.hairline,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.networkTabText,
                              {
                                color: isActive ? theme.tint : theme.textMuted,
                                fontWeight: isActive ? '600' : '500',
                              },
                            ]}
                          >
                            {label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>

                  {networkType === 'EVM' && (
                    <View style={styles.networkSubNote}>
                      <Text style={[styles.networkSubNoteText, { color: theme.textFaint }]}>
                        Memindai 11 chain sekaligus: Ethereum, BSC, Polygon, Arbitrum, Base, HyperEVM, Optimism, Avalanche, Berachain, Sonic &amp; Linea
                      </Text>
                    </View>
                  )}

                  {/* Wallet Name */}
                  <Text style={[styles.inputLabel, { color: theme.textMuted }]}>
                    Nama Dompet (Opsional)
                  </Text>
                  <TextInput
                    style={inputStyle}
                    placeholder="Contoh: Metamask Utama, Ledger Cold, Phantom"
                    placeholderTextColor={theme.textFaint}
                    value={name}
                    onChangeText={setName}
                    maxLength={40}
                  />

                  {/* Public Address */}
                  <View style={styles.labelRow}>
                    <Text style={[styles.inputLabel, { color: theme.textMuted }]}>Alamat Publik</Text>
                    <View style={[styles.readOnlyTagPill, { backgroundColor: theme.tintSoft }]}>
                      <Text style={[styles.readOnlyTag, { color: theme.tint }]}>Read-Only</Text>
                    </View>
                  </View>
                  <View style={styles.addressInputContainer}>
                    <TextInput
                      style={[...inputStyle, styles.addressInput]}
                      placeholder={
                        networkType === 'EVM'
                          ? '0x... (40 hex)'
                          : networkType === 'SOLANA'
                          ? 'Alamat Solana Base58...'
                          : networkType === 'BITCOIN'
                          ? 'bc1... atau 1... atau 3...'
                          : networkType === 'SUI'
                          ? '0x... (64 hex)'
                          : networkType === 'TRON'
                          ? 'T... (34 karakter TRC-20)'
                          : 'EQ... atau UQ... (TON)'
                      }
                      placeholderTextColor={theme.textFaint}
                      value={address}
                      onChangeText={handleAddressChange}
                      autoCapitalize="none"
                      autoCorrect={false}
                      multiline={false}
                    />
                  </View>

                  {/* Scan Trigger Button */}
                  <Pressable
                    onPress={handleScanPreview}
                    disabled={isScanning || !address.trim()}
                    style={[
                      styles.scanPreviewBtn,
                      { backgroundColor: theme.tintSoft, borderColor: theme.tint },
                      (!address.trim() || isScanning) && styles.disabledBtn,
                    ]}
                  >
                    {isScanning ? (
                      <LogoSpinner size={18} color={theme.tint} />
                    ) : (
                      <>
                        <Icon name="RefreshCw" size={14} color={theme.tint} />
                        <Text style={[styles.scanPreviewBtnText, { color: theme.tint }]}>
                          Pindai Saldo On-Chain
                        </Text>
                      </>
                    )}
                  </Pressable>

                  {/* Live Scan Result Preview */}
                  {scanResult && (
                    <View
                      style={[
                        styles.scanResultContainer,
                        { backgroundColor: theme.cardElevated, borderColor: theme.hairline },
                      ]}
                    >
                      <View style={styles.scanHeader}>
                        <Text style={[styles.scanResultTitle, { color: theme.textMuted }]}>
                          Hasil Pindaian On-Chain
                        </Text>
                        <Text style={[styles.scanTotalValue, { color: theme.gain }]}>
                          {formatCurrency(scanResult.totalBalanceIdr, currency, usdRate)}
                        </Text>
                      </View>

                      {/* Chains detected */}
                      <View style={styles.chainPillRow}>
                        {scanResult.chains.map((c) => (
                          <View
                            key={c}
                            style={[
                              styles.chainPill,
                              { backgroundColor: theme.tintSoft, borderColor: theme.tint },
                            ]}
                          >
                            <View style={[styles.chainPillDot, { backgroundColor: theme.tint }]} />
                            <Text style={[styles.chainPillText, { color: theme.tint }]}>{c}</Text>
                          </View>
                        ))}
                      </View>

                      {/* Tokens detected */}
                      {scanResult.tokens.length > 0 ? (
                        <View style={styles.tokensList}>
                          {scanResult.tokens.map((t, idx) => (
                            <View
                              key={`${t.chain}-${t.symbol}-${idx}`}
                              style={[styles.tokenRow, { borderBottomColor: theme.hairline }]}
                            >
                              <View style={styles.tokenLeft}>
                                <View style={[styles.tokenIconBadge, { backgroundColor: theme.segBg }]}>
                                  <Text style={[styles.tokenIconText, { color: theme.textMuted }]}>
                                    {t.symbol.slice(0, 3)}
                                  </Text>
                                </View>
                                <View>
                                  <Text style={[styles.tokenSymbol, { color: theme.text }]}>
                                    {t.symbol}
                                  </Text>
                                  <Text style={[styles.tokenChain, { color: theme.textFaint }]}>
                                    {t.chain}
                                  </Text>
                                </View>
                              </View>
                              <View style={styles.tokenRight}>
                                <Text style={[styles.tokenAmount, { color: theme.text }]}>
                                  {t.balance < 0.001 ? t.balance.toFixed(6) : t.balance.toFixed(4)}
                                </Text>
                                <Text style={[styles.tokenValue, { color: theme.textMuted }]}>
                                  {formatCurrency(t.valueIdr, currency, usdRate)}
                                </Text>
                              </View>
                            </View>
                          ))}
                        </View>
                      ) : (
                        <View style={styles.emptyTokens}>
                          <Text style={[styles.emptyTokensText, { color: theme.textMuted }]}>
                            Tidak ditemukan saldo aktif pada alamat ini. Anda tetap dapat menghubungkannya untuk pemantauan masa depan.
                          </Text>
                        </View>
                      )}
                    </View>
                  )}

                  {/* Submit Single Button */}
                  <Pressable
                    onPress={handleSingleSubmit}
                    disabled={isSubmitting || !address.trim()}
                    style={[
                      styles.submitBtn,
                      { backgroundColor: theme.tint },
                      (!address.trim() || isSubmitting) && styles.disabledSubmitBtn,
                    ]}
                  >
                    {isSubmitting ? (
                      <LogoSpinner size={20} color={theme.onTint} />
                    ) : (
                      <>
                        <Icon name="Link2" size={16} color={theme.onTint} />
                        <Text style={[styles.submitBtnText, { color: theme.onTint }]}>
                          Simpan & Aktifkan Auto-Sync
                        </Text>
                      </>
                    )}
                  </Pressable>
                </View>
              )}

              {/* Error Message */}
              {errorMsg && (
                <View style={[styles.errorBox, { backgroundColor: theme.lossBg }]}>
                  <Icon name="AlertCircle" size={14} color={theme.loss} />
                  <Text style={[styles.errorText, { color: theme.loss }]}>{errorMsg}</Text>
                </View>
              )}

              {/* Non-Custodial Security Notice Card */}
              <View
                style={[
                  styles.securityCard,
                  { backgroundColor: theme.gainBg, borderColor: theme.gain },
                ]}
              >
                <Icon name="ShieldCheck" size={18} color={theme.gain} />
                <View style={styles.securityTextContainer}>
                  <Text style={[styles.securityTitle, { color: theme.gain }]}>
                    Non-Custodial & Read-Only
                  </Text>
                  <Text style={[styles.securityDesc, { color: theme.textMuted }]}>
                    Rupya hanya membaca data publik on-chain. Kami tidak pernah meminta,
                    menyimpan, atau memerlukan Private Key atau Seed Phrase Anda.
                  </Text>
                </View>
              </View>
            </ScrollView>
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
    maxHeight: '92%',
    width: '100%',
    maxWidth: 540,
    alignSelf: 'center',
    paddingHorizontal: Platform.OS === 'web' ? space.md : 0,
    paddingBottom: Platform.OS === 'web' ? space.lg : 0,
  },
  cardContainer: {
    padding: space.lg,
    paddingBottom: space.xl,
    borderBottomLeftRadius: Platform.OS === 'web' ? radius.xl : 0,
    borderBottomRightRadius: Platform.OS === 'web' ? radius.xl : 0,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingBottom: space.sm,
    marginBottom: space.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  badgeText: {
    fontSize: 12,
    fontFamily: font.uiSemi,
    fontWeight: '600',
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
  scrollContent: {
    paddingBottom: space.xl,
  },
  modeRow: {
    flexDirection: 'row',
    gap: space.sm,
    marginBottom: space.md,
  },
  modeTab: {
    flex: 1,
    minHeight: 42,
    paddingHorizontal: space.xs,
    borderRadius: radius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modeTabText: {
    fontSize: 13,
    fontFamily: font.uiSemi,
  },
  batchTagRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  quickBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: radius.pill,
  },
  quickBadgeText: {
    fontSize: 11,
    fontFamily: font.uiSemi,
    fontWeight: '600',
  },
  batchContainer: {
    gap: space.xs,
  },
  batchInput: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.md,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    fontSize: 13,
    fontFamily: font.mono,
    minHeight: 100,
    textAlignVertical: 'top',
  },
  detectedSummaryBox: {
    marginTop: space.sm,
    padding: space.sm,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  detectedSummaryTitle: {
    fontSize: 12,
    fontFamily: font.uiSemi,
    fontWeight: '600',
    marginBottom: 6,
  },
  detectedPillsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  detectedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },
  detectedPillNetwork: {
    fontSize: 11,
    fontFamily: font.uiSemi,
    fontWeight: '600',
  },
  detectedPillAddress: {
    fontSize: 11,
    fontFamily: font.mono,
  },
  inputLabel: {
    fontSize: 13,
    fontFamily: font.uiSemi,
    fontWeight: '600',
    marginBottom: space.xs,
    marginTop: space.sm,
  },
  labelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  readOnlyTagPill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radius.sm,
  },
  readOnlyTag: {
    fontSize: 11,
    fontFamily: font.uiSemi,
    fontWeight: '600',
  },
  networkRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.xs,
    marginBottom: space.xs,
  },
  networkTab: {
    minWidth: '30%',
    flexGrow: 1,
    flexBasis: '30%',
    minHeight: 40,
    paddingHorizontal: space.xs,
    borderRadius: radius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  networkTabText: {
    fontSize: 12,
    fontFamily: font.uiSemi,
  },
  networkSubNote: {
    marginBottom: space.xs,
  },
  networkSubNoteText: {
    fontSize: 12,
    fontFamily: font.ui,
  },
  input: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.md,
    paddingHorizontal: space.md,
    paddingVertical: 11,
    fontSize: 14,
    fontFamily: font.ui,
  },
  addressInputContainer: {
    marginBottom: space.sm,
  },
  addressInput: {
    fontFamily: font.mono,
    fontSize: 13,
  },
  scanPreviewBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 44,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    marginVertical: space.xs,
  },
  scanPreviewBtnText: {
    fontSize: 13,
    fontFamily: font.uiSemi,
    fontWeight: '600',
  },
  disabledBtn: {
    opacity: 0.45,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    padding: space.sm,
    borderRadius: radius.md,
    marginTop: space.xs,
  },
  errorText: {
    fontSize: 12,
    fontFamily: font.uiSemi,
    fontWeight: '600',
    flex: 1,
  },
  scanResultContainer: {
    marginTop: space.md,
    padding: space.md,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
  },
  scanHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: space.xs,
  },
  scanResultTitle: {
    fontSize: 12,
    fontFamily: font.uiSemi,
    fontWeight: '600',
  },
  scanTotalValue: {
    fontSize: 16,
    fontFamily: font.num,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  chainPillRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginVertical: space.xs,
  },
  chainPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },
  chainPillDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
  },
  chainPillText: {
    fontSize: 11,
    fontFamily: font.uiSemi,
    fontWeight: '600',
  },
  tokensList: {
    marginTop: space.xs,
    gap: 6,
  },
  tokenRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  tokenLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  tokenIconBadge: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tokenIconText: {
    fontSize: 11,
    fontFamily: font.uiBold,
    fontWeight: '700',
  },
  tokenSymbol: {
    fontSize: 14,
    fontFamily: font.uiBold,
    fontWeight: '600',
  },
  tokenChain: {
    fontSize: 11,
    fontFamily: font.ui,
  },
  tokenRight: {
    alignItems: 'flex-end',
  },
  tokenAmount: {
    fontSize: 13,
    fontFamily: font.num,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  tokenValue: {
    fontSize: 11,
    fontFamily: font.ui,
    fontVariant: ['tabular-nums'],
  },
  emptyTokens: {
    paddingVertical: space.sm,
  },
  emptyTokensText: {
    fontSize: 12,
    fontFamily: font.ui,
    lineHeight: 18,
  },
  securityCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space.sm,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.md,
    padding: space.sm,
    marginTop: space.md,
  },
  securityTextContainer: {
    flex: 1,
  },
  securityTitle: {
    fontSize: 13,
    fontFamily: font.uiSemi,
    fontWeight: '600',
    marginBottom: 2,
  },
  securityDesc: {
    fontSize: 12,
    fontFamily: font.ui,
    lineHeight: 17,
  },
  submitBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 48,
    borderRadius: radius.pill,
    marginTop: space.lg,
  },
  submitBtnText: {
    fontSize: 15,
    fontFamily: font.uiBold,
    fontWeight: '600',
  },
  disabledSubmitBtn: {
    opacity: 0.45,
  },
});
