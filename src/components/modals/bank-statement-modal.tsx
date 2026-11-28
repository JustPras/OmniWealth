import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  ScrollView,
  Pressable,
  TextInput,
  Platform,
} from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { Icon } from '../common/icon';
import { GlassCard } from '../common/glass-card';
import { LogoSpinner } from '../common/logo-loader';
import { LiquidSegmentControl } from '../common/liquid-segment-control';
import { useWealth } from '../../store/wealth-context';
import { BankStatementParserService } from '../../services/bank-statement-parser-service';
import { BankStatementReconciliationService } from '../../services/bank-statement-reconciliation-service';
import { PDFExtractorService } from '../../services/pdf-extractor';
import {
  BankStatementParseResult,
  BankStatementMutation,
} from '../../types';
import { formatCurrency } from '../../utils/format';
import { triggerHaptic } from '../../utils/haptics';
import { useTheme, space, radius, font } from '../../theme/tokens';

export const STATEMENT_DEMO_PRESETS = [
  {
    id: 'preset-bca-sep',
    title: 'BCA Tahapan (e-Statement Sep 2026)',
    bank: 'BCA Tahapan',
    badge: '5 Transaksi • Seimbang',
    text: `
REKENING TAHAPAN BCA
NO. REKENING : 1234567890
PERIODE : SEPTEMBER 2026
SALDO AWAL : 10,500,000.00
02/09 TRSF E-BANKING CR 500,000.00 11,000,000.00
05/09 QRIS KOPI KENANGAN DB 48,500.00 10,951,500.00
12/09 BI-FAST DARI JAGO CR 1,000,000.00 11,951,500.00
30/09 BIAYA ADM DB 15,000.00 11,936,500.00
30/09 BUNGA TABUNGAN CR 2,500.00 11,939,000.00
SALDO AKHIR : 11,939,000.00
    `.trim(),
  },
  {
    id: 'preset-jago-kantong',
    title: 'Bank Jago (Kantong Utama Sep 2026)',
    bank: 'Bank Jago',
    badge: '4 Transaksi • Seimbang',
    text: `
Laporan Rekening Bank Jago
Nomor Kantong : 504012345678
Kantong : Kantong Utama
Periode : 1 Sep 2026 - 30 Sep 2026
Saldo Awal : Rp 2.500.000
02 Sep Uang Masuk dari BCA BI-FAST Rp 1.000.000 Rp 3.500.000
08 Sep Pembayaran QRIS F&B Rp 62.000 Rp 3.438.000
25 Sep Bunga Kantong Rp 15.200 Rp 3.453.200
28 Sep Top up RDN Stockbit Rp 1.000.000 Rp 2.453.200
Saldo Akhir : Rp 2.453.200
    `.trim(),
  },
  {
    id: 'preset-mandiri-livin',
    title: 'Mandiri Livin (e-Statement Sep 2026)',
    bank: "Mandiri Livin'",
    badge: '3 Transaksi • Seimbang',
    text: `
REKENING MANDIRI TABUNGAN
No. Rekening : 1370001234567
Saldo Awal : 5,000,000.00
04/09 TRF BI-FAST KE REK BCA 500,000.00 D 4,500,000.00
10/09 GAJI PT KARYA DIGITAL 6,000,000.00 K 10,500,000.00
30/09 BIAYA ADM BULANAN 12,500.00 D 10,487,500.00
Saldo Akhir : 10,487,500.00
    `.trim(),
  },
];

interface BankStatementModalProps {
  visible: boolean;
  onClose: () => void;
  defaultAccountId?: string;
}

type TabMode = 'PREVIEW' | 'INPUT_TEXT' | 'PRESETS';

export const BankStatementModal: React.FC<BankStatementModalProps> = ({
  visible,
  onClose,
  defaultAccountId,
}) => {
  const theme = useTheme();
  const { accounts, transactions, commitBankStatement, currency, usdRate } = useWealth();

  const [activeTab, setActiveTab] = useState<TabMode>('PRESETS');
  const [rawText, setRawText] = useState('');
  const [selectedFileName, setSelectedFileName] = useState<string | null>(null);
  const [isExtracting, setIsExtracting] = useState(false);
  const [isCommitting, setIsCommitting] = useState(false);
  const [parseResult, setParseResult] = useState<BankStatementParseResult | null>(null);
  const [reconciledResult, setReconciledResult] = useState<{
    reconciledMutations: BankStatementMutation[];
    newCount: number;
    duplicateCount: number;
  } | null>(null);
  const [selectedAccountId, setSelectedAccountId] = useState<string>(
    defaultAccountId || accounts.find((a) => a.type === 'BANK')?.id || accounts[0]?.id || ''
  );
  const [commitSummary, setCommitSummary] = useState<string | null>(null);

  // Pick PDF file
  const handlePickDocument = async () => {
    try {
      triggerHaptic('selection');
      const res = await DocumentPicker.getDocumentAsync({
        type: ['application/pdf', 'text/plain'],
        copyToCacheDirectory: true,
      });

      if (!res.canceled && res.assets && res.assets[0]) {
        const file = res.assets[0];
        setSelectedFileName(file.name);
        setIsExtracting(true);

        const extractedText = await PDFExtractorService.extractTextFromFile({
          uri: file.uri,
          name: file.name,
          mimeType: file.mimeType,
        });

        setIsExtracting(false);
        if (extractedText && extractedText.trim()) {
          setRawText(extractedText);
          processStatementText(extractedText);
        }
      }
    } catch (err: any) {
      console.warn('Error picking document:', err);
      setIsExtracting(false);
    }
  };

  // Process text with BankStatementParserService
  const processStatementText = (text: string) => {
    if (!text.trim()) return;
    triggerHaptic('medium');

    const parsed = BankStatementParserService.parseBankStatement(text);
    setParseResult(parsed);

    const matchedAcc =
      accounts.find((a) => a.id === selectedAccountId) ||
      accounts.find((a) => a.name.toLowerCase().includes(parsed.bankName.toLowerCase())) ||
      accounts.find((a) => a.type === 'BANK') ||
      accounts[0];

    if (matchedAcc) {
      setSelectedAccountId(matchedAcc.id);
      const reconciled = BankStatementReconciliationService.reconcileWithLedger(
        parsed.mutations,
        matchedAcc,
        transactions
      );
      setReconciledResult(reconciled);
    }

    setActiveTab('PREVIEW');
  };

  const handleApplyPreset = (presetText: string) => {
    triggerHaptic('selection');
    setRawText(presetText);
    setSelectedFileName('Demo-Statement.pdf');
    processStatementText(presetText);
  };

  const handleCommit = async () => {
    if (!parseResult) return;
    setIsCommitting(true);
    triggerHaptic('medium');

    try {
      const res = await commitBankStatement(parseResult, selectedAccountId);
      setCommitSummary(res.summary);
      triggerHaptic('success');
    } catch (err: any) {
      console.warn('Failed to commit statement:', err);
    } finally {
      setIsCommitting(false);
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
          <GlassCard level="raised" style={styles.cardContainer} noPadding>
            {/* Header */}
            <View style={[styles.header, { borderBottomColor: theme.hairline }]}>
              <View style={{ flex: 1, paddingRight: space.sm }}>
                <View style={styles.headerTitleRow}>
                  <View style={[styles.headerIconCircle, { backgroundColor: theme.tintSoft }]}>
                    <Icon name="FileText" size={16} color={theme.tint} />
                  </View>
                  <Text style={[styles.headerTitle, { color: theme.text }]}>Import Rekening Koran</Text>
                  <View
                    style={[
                      styles.pilarBadge,
                      { backgroundColor: theme.tintSoft, borderColor: theme.tint },
                    ]}
                  >
                    <Text style={[styles.pilarBadgeText, { color: theme.tint }]}>Pilar 3</Text>
                  </View>
                </View>
                <Text style={[styles.headerSubtitle, { color: theme.textMuted }]}>
                  e-Statement PDF Bulanan • Rekonsiliasi Saldo & Anti-Duplikat
                </Text>
              </View>

              <Pressable
                accessibilityLabel="Tutup modal"
                accessibilityRole="button"
                hitSlop={10}
                onPress={onClose}
                style={[styles.closeBtn, { backgroundColor: theme.segBg }]}
              >
                <Icon name="X" size={18} color={theme.textMuted} />
              </Pressable>
            </View>

            {/* Apple Segmented Control */}
            <View style={styles.segmentWrapper}>
              <LiquidSegmentControl<TabMode>
                items={[
                  { key: 'PRESETS', label: 'Preset Demo' },
                  { key: 'INPUT_TEXT', label: 'Upload / Tempel' },
                  { key: 'PREVIEW', label: 'Hasil Rekonsiliasi' },
                ]}
                activeKey={activeTab}
                onSelect={(k) => {
                  triggerHaptic('light');
                  setActiveTab(k);
                }}
                height={34}
                fontSize={12}
              />
            </View>

            <ScrollView
              contentContainerStyle={styles.scrollBody}
              showsVerticalScrollIndicator={false}
            >
              {/* TAB 1: PRESETS */}
              {activeTab === 'PRESETS' && (
                <View style={styles.tabBody}>
                  <Text style={[styles.sectionHeader, { color: theme.text }]}>
                    Uji Langsung Rekening Koran Bank Nyata:
                  </Text>
                  <Text style={[styles.sectionSubDesc, { color: theme.textMuted }]}>
                    Sentuh salah satu preset untuk menguji parsing PDF, rekonsiliasi matematis, dan deteksi transaksi terlewat:
                  </Text>

                  <View style={styles.presetsList}>
                    {STATEMENT_DEMO_PRESETS.map((p) => (
                      <Pressable
                        key={p.id}
                        onPress={() => handleApplyPreset(p.text)}
                        style={[
                          styles.presetCard,
                          { backgroundColor: theme.cardElevated, borderColor: theme.hairline },
                        ]}
                      >
                        <View style={styles.presetCardHeader}>
                          <Text style={[styles.presetCardTitle, { color: theme.text }]}>{p.title}</Text>
                          <View style={[styles.presetBadge, { backgroundColor: theme.tintSoft }]}>
                            <Text style={[styles.presetBadgeText, { color: theme.tint }]}>
                              {p.badge}
                            </Text>
                          </View>
                        </View>
                        <Text
                          style={[
                            styles.presetSnippet,
                            {
                              color: theme.textMuted,
                              backgroundColor: theme.card,
                              borderColor: theme.hairline,
                            },
                          ]}
                          numberOfLines={3}
                        >
                          {p.text}
                        </Text>
                        <View style={styles.presetActionRow}>
                          <Text style={[styles.presetActionText, { color: theme.tint }]}>
                            Uji Rekonsiliasi e-Statement ➔
                          </Text>
                        </View>
                      </Pressable>
                    ))}
                  </View>
                </View>
              )}

              {/* TAB 2: UPLOAD / TEMPEL */}
              {activeTab === 'INPUT_TEXT' && (
                <View style={styles.tabBody}>
                  {/* Upload PDF Box */}
                  <Pressable
                    disabled={isExtracting}
                    onPress={handlePickDocument}
                    style={[
                      styles.uploadDropZone,
                      {
                        borderColor: theme.tint,
                        backgroundColor: theme.tintSoft,
                      },
                    ]}
                  >
                    {isExtracting ? (
                      <LogoSpinner color={theme.tint} size={24} />
                    ) : (
                      <>
                        <View style={[styles.uploadIconCircle, { backgroundColor: theme.card }]}>
                          <Icon name="UploadCloud" size={20} color={theme.tint} />
                        </View>
                        <Text style={[styles.uploadTitle, { color: theme.text }]}>
                          {selectedFileName
                            ? `Berkas: ${selectedFileName}`
                            : 'Pilih Berkas e-Statement PDF'}
                        </Text>
                        <Text style={[styles.uploadSub, { color: theme.textMuted }]}>
                          Mendukung PDF resmi m-BCA, Mandiri Livin, BRImo, dan Bank Jago
                        </Text>
                      </>
                    )}
                  </Pressable>

                  <Text style={[styles.sectionDividerText, { color: theme.textFaint }]}>
                    Atau tempel teks mutasi
                  </Text>

                  <TextInput
                    style={[
                      styles.textInputBox,
                      {
                        backgroundColor: theme.cardElevated,
                        borderColor: theme.hairline,
                        color: theme.text,
                      },
                    ]}
                    placeholder="Salin dan tempel tabel mutasi dari pembaca PDF di sini..."
                    placeholderTextColor={theme.textFaint}
                    multiline
                    numberOfLines={6}
                    value={rawText}
                    onChangeText={setRawText}
                  />

                  <Pressable
                    disabled={!rawText.trim()}
                    onPress={() => processStatementText(rawText)}
                    style={[
                      styles.processBtn,
                      { backgroundColor: theme.tint },
                      !rawText.trim() && styles.disabledButton,
                    ]}
                  >
                    <Icon name="Check" size={14} color={theme.onTint} />
                    <Text style={[styles.processBtnText, { color: theme.onTint }]}>
                      Mulai Rekonsiliasi Statement
                    </Text>
                  </Pressable>
                </View>
              )}

              {/* TAB 3: PREVIEW & RECONCILIATION RESULT */}
              {activeTab === 'PREVIEW' && (
                <View style={styles.tabBody}>
                  {!parseResult ? (
                    <View style={styles.emptyPreviewBox}>
                      <Icon name="FileText" size={28} color={theme.textMuted} />
                      <Text style={[styles.emptyPreviewTitle, { color: theme.textMuted }]}>
                        Belum Ada Statement Diproses
                      </Text>
                      <Text style={[styles.emptyPreviewDesc, { color: theme.textFaint }]}>
                        Silakan pilih salah satu preset di tab "Preset Demo" atau upload berkas PDF rekening koran Anda.
                      </Text>
                    </View>
                  ) : (
                    <>
                      {/* Statement Header Card */}
                      <View
                        style={[
                          styles.resultHeaderCard,
                          { backgroundColor: theme.cardElevated, borderColor: theme.hairline },
                        ]}
                      >
                        <View style={styles.bankTagRow}>
                          <View style={[styles.bankBadge, { backgroundColor: theme.tintSoft }]}>
                            <Text style={[styles.bankBadgeText, { color: theme.tint }]}>
                              {parseResult.bankName}
                            </Text>
                          </View>
                          <View
                            style={[
                              styles.statusBadge,
                              {
                                backgroundColor:
                                  parseResult.status === 'VERIFIED'
                                    ? theme.gainBg
                                    : theme.warningBg,
                              },
                            ]}
                          >
                            <Icon
                              name={parseResult.status === 'VERIFIED' ? 'Check' : 'AlertCircle'}
                              size={12}
                              color={
                                parseResult.status === 'VERIFIED' ? theme.gain : theme.warning
                              }
                            />
                            <Text
                              style={[
                                styles.statusBadgeText,
                                {
                                  color:
                                    parseResult.status === 'VERIFIED'
                                      ? theme.gain
                                      : theme.warning,
                                },
                              ]}
                            >
                              {parseResult.status === 'VERIFIED'
                                ? '✓ Rekonsiliasi Seimbang'
                                : 'Perlu Ditinjau'}
                            </Text>
                          </View>
                        </View>

                        <Text style={[styles.periodText, { color: theme.textMuted }]}>
                          Periode: {parseResult.periodStart || 'Bulan Ini'}{' '}
                          {parseResult.periodEnd ? `- ${parseResult.periodEnd}` : ''} • Rek:{' '}
                          {parseResult.accountNumber}
                        </Text>

                        {/* Balance Metrics Grid */}
                        <View style={[styles.metricGrid, { borderTopColor: theme.hairline }]}>
                          <View style={styles.metricItem}>
                            <Text style={[styles.metricLabel, { color: theme.textFaint }]}>
                              Saldo Awal
                            </Text>
                            <Text style={[styles.metricVal, { color: theme.text }]}>
                              {formatCurrency(parseResult.openingBalance, currency, usdRate)}
                            </Text>
                          </View>

                          <View style={styles.metricItem}>
                            <Text style={[styles.metricLabel, { color: theme.textFaint }]}>
                              Total Masuk
                            </Text>
                            <Text style={[styles.metricVal, { color: theme.gain }]}>
                              +{formatCurrency(parseResult.totalInflow, currency, usdRate)}
                            </Text>
                          </View>

                          <View style={styles.metricItem}>
                            <Text style={[styles.metricLabel, { color: theme.textFaint }]}>
                              Total Keluar
                            </Text>
                            <Text style={[styles.metricVal, { color: theme.loss }]}>
                              -{formatCurrency(parseResult.totalOutflow, currency, usdRate)}
                            </Text>
                          </View>

                          <View style={styles.metricItem}>
                            <Text style={[styles.metricLabel, { color: theme.textFaint }]}>
                              Saldo Akhir
                            </Text>
                            <Text style={[styles.metricVal, { color: theme.tint }]}>
                              {formatCurrency(parseResult.closingBalance, currency, usdRate)}
                            </Text>
                          </View>
                        </View>
                      </View>

                      {/* Deduplication Summary Bar */}
                      {reconciledResult && (
                        <View style={styles.dedupBar}>
                          <View style={[styles.dedupPillNew, { backgroundColor: theme.tintSoft }]}>
                            <Text style={[styles.dedupTextNew, { color: theme.tint }]}>
                              ● {reconciledResult.newCount} Mutasi Baru
                            </Text>
                          </View>
                          <View style={[styles.dedupPillDup, { backgroundColor: theme.segBg }]}>
                            <Text style={[styles.dedupTextDup, { color: theme.textMuted }]}>
                              ○ {reconciledResult.duplicateCount} Duplikat Dilewati
                            </Text>
                          </View>
                        </View>
                      )}

                      {/* Account Target Selector */}
                      <Text style={[styles.sectionHeader, { color: theme.text }]}>
                        Rekening Target di OmniWealth:
                      </Text>
                      <ScrollView
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        style={styles.accChipScroll}
                      >
                        {accounts.map((acc) => {
                          const isSelected = acc.id === selectedAccountId;
                          return (
                            <Pressable
                              key={acc.id}
                              onPress={() => {
                                triggerHaptic('selection');
                                setSelectedAccountId(acc.id);
                                if (parseResult) {
                                  const r = BankStatementReconciliationService.reconcileWithLedger(
                                    parseResult.mutations,
                                    acc,
                                    transactions
                                  );
                                  setReconciledResult(r);
                                }
                              }}
                              style={[
                                styles.accChip,
                                {
                                  backgroundColor: isSelected
                                    ? theme.tintSoft
                                    : theme.cardElevated,
                                  borderColor: isSelected ? theme.tint : theme.hairline,
                                },
                              ]}
                            >
                              <View
                                style={[
                                  styles.accDot,
                                  { backgroundColor: acc.color || theme.tint },
                                ]}
                              />
                              <Text
                                style={[
                                  styles.accChipText,
                                  {
                                    color: isSelected ? theme.tint : theme.textMuted,
                                    fontWeight: isSelected ? '600' : '500',
                                  },
                                ]}
                              >
                                {acc.name}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </ScrollView>

                      {/* Mutations List */}
                      <Text style={[styles.sectionHeader, { color: theme.text }]}>
                        Rincian Baris Mutasi ({parseResult.mutations.length}):
                      </Text>

                      <View style={styles.mutationList}>
                        {(reconciledResult
                          ? reconciledResult.reconciledMutations
                          : parseResult.mutations
                        ).map((m) => {
                          const isInc = m.type === 'INCOME';
                          const isDup = m.status === 'DUPLICATE_SKIPPED';
                          return (
                            <View
                              key={m.id}
                              style={[
                                styles.mutRow,
                                {
                                  backgroundColor: theme.cardElevated,
                                  borderColor: theme.hairline,
                                },
                                isDup && styles.mutRowDuplicate,
                              ]}
                            >
                              <View style={styles.mutLeft}>
                                <View style={styles.mutTagRow}>
                                  <Text style={[styles.mutDate, { color: theme.textFaint }]}>
                                    {m.rawDate}
                                  </Text>
                                  <View style={[styles.mutCatBadge, { backgroundColor: theme.segBg }]}>
                                    <Text style={[styles.mutCatText, { color: theme.textMuted }]}>
                                      {m.category}
                                    </Text>
                                  </View>
                                  {isDup && (
                                    <View style={[styles.dupBadge, { backgroundColor: theme.warningBg }]}>
                                      <Text style={[styles.dupBadgeText, { color: theme.warning }]}>
                                        Duplikat
                                      </Text>
                                    </View>
                                  )}
                                </View>
                                <Text style={[styles.mutDesc, { color: theme.text }]}>
                                  {m.description}
                                </Text>
                              </View>

                              <View style={styles.mutRight}>
                                <Text
                                  style={[
                                    styles.mutAmount,
                                    {
                                      color: isDup
                                        ? theme.textFaint
                                        : isInc
                                        ? theme.gain
                                        : theme.loss,
                                    },
                                  ]}
                                >
                                  {isInc ? '+' : '-'}
                                  {formatCurrency(m.amount, currency, usdRate)}
                                </Text>
                                {m.balance !== undefined && (
                                  <Text style={[styles.mutBalanceSub, { color: theme.textFaint }]}>
                                    Saldo: {formatCurrency(m.balance, currency, usdRate)}
                                  </Text>
                                )}
                              </View>
                            </View>
                          );
                        })}
                      </View>

                      {/* Commit Success Summary Notice */}
                      {commitSummary && (
                        <View
                          style={[
                            styles.commitNotice,
                            { backgroundColor: theme.gainBg, borderColor: theme.gain },
                          ]}
                        >
                          <Icon name="Check" size={14} color={theme.gain} />
                          <Text style={[styles.commitNoticeText, { color: theme.gain }]}>
                            {commitSummary}
                          </Text>
                        </View>
                      )}

                      {/* Commit Button */}
                      <Pressable
                        disabled={isCommitting}
                        onPress={handleCommit}
                        style={[
                          styles.commitBtn,
                          { backgroundColor: theme.tint },
                          isCommitting && styles.disabledButton,
                        ]}
                      >
                        {isCommitting ? (
                          <LogoSpinner color={theme.onTint} size={20} />
                        ) : (
                          <>
                            <Icon name="Check" size={15} color={theme.onTint} />
                            <Text style={[styles.commitBtnText, { color: theme.onTint }]}>
                              Komit ke Buku Kas (
                              {reconciledResult
                                ? reconciledResult.newCount
                                : parseResult.mutations.length}{' '}
                              Mutasi Baru)
                            </Text>
                          </>
                        )}
                      </Pressable>
                    </>
                  )}
                </View>
              )}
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
    height: '90%',
    width: '100%',
    maxWidth: 540,
    alignSelf: 'center',
    paddingHorizontal: Platform.OS === 'web' ? space.md : 0,
    paddingBottom: Platform.OS === 'web' ? space.lg : 0,
  },
  cardContainer: {
    flex: 1,
    borderBottomLeftRadius: Platform.OS === 'web' ? radius.xl : 0,
    borderBottomRightRadius: Platform.OS === 'web' ? radius.xl : 0,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    padding: space.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 2,
  },
  headerIconCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 17,
    fontFamily: font.uiBold,
    fontWeight: '700',
  },
  pilarBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },
  pilarBadgeText: {
    fontSize: 11,
    fontFamily: font.uiSemi,
    fontWeight: '600',
  },
  headerSubtitle: {
    fontSize: 12,
    fontFamily: font.ui,
    marginTop: 2,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentWrapper: {
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
  },
  scrollBody: {
    padding: space.md,
    paddingBottom: space.xl,
  },
  tabBody: {
    gap: 12,
  },
  sectionHeader: {
    fontSize: 14,
    fontFamily: font.uiSemi,
    fontWeight: '600',
    marginTop: 4,
  },
  sectionSubDesc: {
    fontSize: 12,
    fontFamily: font.ui,
    lineHeight: 17,
  },
  presetsList: {
    gap: 10,
    marginTop: 4,
  },
  presetCard: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.lg,
    padding: space.md,
  },
  presetCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
    marginBottom: 6,
  },
  presetCardTitle: {
    fontSize: 14,
    fontFamily: font.uiSemi,
    fontWeight: '600',
    flex: 1,
  },
  presetBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radius.pill,
  },
  presetBadgeText: {
    fontSize: 11,
    fontFamily: font.uiSemi,
    fontWeight: '600',
  },
  presetSnippet: {
    fontSize: 12,
    fontFamily: font.mono,
    borderWidth: StyleSheet.hairlineWidth,
    padding: space.xs + 2,
    borderRadius: radius.sm,
    marginBottom: 8,
  },
  presetActionRow: {
    alignItems: 'flex-end',
  },
  presetActionText: {
    fontSize: 12,
    fontFamily: font.uiSemi,
    fontWeight: '600',
  },
  uploadDropZone: {
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderRadius: radius.xl,
    padding: space.xl,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  uploadIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  uploadTitle: {
    fontSize: 15,
    fontFamily: font.uiSemi,
    fontWeight: '600',
  },
  uploadSub: {
    fontSize: 12,
    fontFamily: font.ui,
    textAlign: 'center',
  },
  sectionDividerText: {
    fontSize: 12,
    fontFamily: font.uiSemi,
    fontWeight: '600',
    textAlign: 'center',
    marginVertical: 4,
  },
  textInputBox: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.md,
    padding: space.md,
    fontSize: 13,
    fontFamily: font.mono,
    minHeight: 120,
    textAlignVertical: 'top',
  },
  processBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 46,
    borderRadius: radius.pill,
    marginTop: 6,
  },
  processBtnText: {
    fontSize: 14,
    fontFamily: font.uiBold,
    fontWeight: '600',
  },
  disabledButton: {
    opacity: 0.45,
  },
  emptyPreviewBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: space.xl,
    gap: 8,
  },
  emptyPreviewTitle: {
    fontSize: 15,
    fontFamily: font.uiSemi,
    fontWeight: '600',
  },
  emptyPreviewDesc: {
    fontSize: 12,
    fontFamily: font.ui,
    textAlign: 'center',
    paddingHorizontal: space.lg,
    lineHeight: 17,
  },
  resultHeaderCard: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.lg,
    padding: space.md,
  },
  bankTagRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  bankBadge: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: radius.pill,
  },
  bankBadgeText: {
    fontSize: 12,
    fontFamily: font.uiSemi,
    fontWeight: '600',
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: radius.pill,
  },
  statusBadgeText: {
    fontSize: 11,
    fontFamily: font.uiSemi,
    fontWeight: '600',
  },
  periodText: {
    fontSize: 12,
    fontFamily: font.ui,
    marginBottom: 10,
  },
  metricGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  metricItem: {
    width: '48%',
  },
  metricLabel: {
    fontSize: 11,
    fontFamily: font.ui,
    marginBottom: 2,
  },
  metricVal: {
    fontSize: 14,
    fontFamily: font.num,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  dedupBar: {
    flexDirection: 'row',
    gap: 8,
  },
  dedupPillNew: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: radius.pill,
  },
  dedupTextNew: {
    fontSize: 11,
    fontFamily: font.uiSemi,
    fontWeight: '600',
  },
  dedupPillDup: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: radius.pill,
  },
  dedupTextDup: {
    fontSize: 11,
    fontFamily: font.ui,
  },
  accChipScroll: {
    flexDirection: 'row',
    marginVertical: 4,
  },
  accChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: radius.pill,
    borderWidth: 1,
    marginRight: 6,
  },
  accDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  accChipText: {
    fontSize: 12,
    fontFamily: font.ui,
  },
  mutationList: {
    gap: 8,
  },
  mutRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.md,
    padding: space.sm,
  },
  mutRowDuplicate: {
    opacity: 0.55,
  },
  mutLeft: {
    flex: 1,
    marginRight: 8,
  },
  mutTagRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 2,
  },
  mutDate: {
    fontSize: 11,
    fontFamily: font.mono,
  },
  mutCatBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: radius.pill,
  },
  mutCatText: {
    fontSize: 11,
    fontFamily: font.ui,
  },
  dupBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: radius.pill,
  },
  dupBadgeText: {
    fontSize: 11,
    fontFamily: font.uiSemi,
    fontWeight: '600',
  },
  mutDesc: {
    fontSize: 13,
    fontFamily: font.uiSemi,
    fontWeight: '600',
  },
  mutRight: {
    alignItems: 'flex-end',
  },
  mutAmount: {
    fontSize: 13,
    fontFamily: font.num,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  mutBalanceSub: {
    fontSize: 11,
    fontFamily: font.mono,
    fontVariant: ['tabular-nums'],
  },
  commitNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.md,
    padding: space.sm,
  },
  commitNoticeText: {
    fontSize: 12,
    fontFamily: font.ui,
    flex: 1,
  },
  commitBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 48,
    borderRadius: radius.pill,
    marginTop: 8,
  },
  commitBtnText: {
    fontSize: 14,
    fontFamily: font.uiBold,
    fontWeight: '600',
  },
});
