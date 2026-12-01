import React, { useState, useRef, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  TextInput,
  useWindowDimensions,
  Switch,
} from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { Icon } from '../../src/components/common/icon';
import { HeaderBar } from '../../src/components/layout/header-bar';
import { GlassCard } from '../../src/components/common/glass-card';
import { LogoLoader } from '../../src/components/common/logo-loader';
import { LiquidButton } from '../../src/components/common/liquid-button';
import { LiquidSegmentControl } from '../../src/components/common/liquid-segment-control';
import { ScreenTransition } from '../../src/components/common/screen-transition';
import { AmbientBackground } from '../../src/components/common/ambient-background';
import { PrivacyValue } from '../../src/components/common/privacy-value';
import { useWealth } from '../../src/store/wealth-context';
import { formatIDR } from '../../src/utils/format';
import { triggerHaptic } from '../../src/utils/haptics';
import { AIParserService } from '../../src/services/ai-parser';
import { PDFExtractorService } from '../../src/services/pdf-extractor';
import { BankStatementModal } from '../../src/components/modals/bank-statement-modal';
import { space, radius, font, fontDisplay, useTheme } from '../../src/theme/tokens';
import { IngestionPayload } from '../../src/types/rdn-pipeline';

const SIMULATION_PRESETS = [
  {
    id: 'sim1',
    title: 'Stockbit Statement of Account (T+2)',
    desc: 'Top-up Rp 10.000.000, beli 10 lot BBRI @ Rp 4.750',
    broker: 'PT Stockbit Sekuritas Digital',
    rawText: `
STATEMENT OF ACCOUNT
PT Stockbit Sekuritas Digital
Client 12345678 INVESTOR NASABAH
Bank RDN: JAGO 1029384756
Saldo Awal: 0
2026-10-15 TOP UP RDN 10,000,000 CR 10,000,000
2026-10-16 BUY 10 lot BBRI @ 4750 4,757,125 DB 5,242,875
Saldo Akhir: 5,242,875
    `,
  },
  {
    id: 'sim2',
    title: 'Ajaib Trade Confirmation (T+0)',
    desc: 'Beli 20 lot TLKM @ Rp 2.950 & 10 lot BBRI @ Rp 4.750',
    broker: 'Ajaib Sekuritas',
    rawText: `
TRADE CONFIRMATION
Ajaib Sekuritas
Trade Date: 2026-10-21
TLKM BUY 20 lot 2950
BBRI BUY 10 lot 4750
    `,
  },
];

export default function SyncScreen() {
  const { width } = useWindowDimensions();
  const isSmall = width < 375;
  const theme = useTheme();

  const {
    accounts,
    processRDNIngestion,
    activeStagingBatch,
    commitRDNStagingBatch,
    discardRDNStagingBatch,
    toggleAccountAutoCommit,
  } = useWealth();

  const [pdfPassword, setPdfPassword] = useState('');
  const [pastedText, setPastedText] = useState('');
  const [showPasteBox, setShowPasteBox] = useState(false);
  const [selectedFileName, setSelectedFileName] = useState<string | null>(null);
  const [isEncryptedPdf, setIsEncryptedPdf] = useState(false);
  const [isExtracting, setIsExtracting] = useState(false);
  const [confirmationNotice, setConfirmationNotice] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'MANUAL' | 'EMAIL_WEBHOOK'>('MANUAL');
  const [webhookSender, setWebhookSender] = useState('statement@stockbit.com');
  const [bankStatementModalVisible, setBankStatementModalVisible] = useState(false);

  const scrollViewRef = useRef<ScrollView>(null);

  const rdnAccount = useMemo(() => {
    return accounts.find((a) => a.type === 'RDN') || accounts[0];
  }, [accounts]);

  const handleRunPipelineIngestion = async (
    contentText: string,
    fileName: string,
    source: IngestionPayload['source'] = 'MANUAL_UPLOAD',
    senderEmail?: string
  ) => {
    setIsExtracting(true);
    setConfirmationNotice(null);
    try {
      const batch = await processRDNIngestion({
        source,
        account_id: rdnAccount?.id || accounts[0]?.id || 'rdn-acc',
        file_name: fileName,
        content_text: contentText,
        pdf_password: pdfPassword || undefined,
        sender_email: senderEmail,
      });

      triggerHaptic(batch.status === 'VERIFIED' ? 'success' : 'warning');
      setSelectedFileName(fileName);
      if (batch.status === 'COMMITTED') {
        setConfirmationNotice(
          `Batch ${batch.institution} dari Email Webhook terverifikasi seimbang dan disimpan otomatis.`
        );
      }
    } catch (e: any) {
      setConfirmationNotice(e.message || 'Gagal memproses dokumen.');
      triggerHaptic('warning');
    } finally {
      setIsExtracting(false);
    }
  };

  const handlePickDocument = async () => {
    try {
      triggerHaptic('light');
      const result = await DocumentPicker.getDocumentAsync({
        type: ['application/pdf', 'image/*', 'text/*'],
        copyToCacheDirectory: true,
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        const file = result.assets[0];
        setSelectedFileName(file.name);
        setConfirmationNotice(null);
        setIsExtracting(true);

        const isPdf = file.name.toLowerCase().endsWith('.pdf');

        try {
          const extractedText = await PDFExtractorService.extractTextFromFile(file);

          if (extractedText && extractedText.trim().length > 30) {
            await handleRunPipelineIngestion(extractedText, file.name, 'MANUAL_UPLOAD');
            return;
          }

          try {
            const parsed = await AIParserService.parseDocumentFile(file);
            await handleRunPipelineIngestion(
              parsed.rawText || JSON.stringify(parsed),
              file.name,
              'MANUAL_UPLOAD'
            );
          } catch {
            if (isPdf) {
              setIsEncryptedPdf(true);
            }
            setShowPasteBox(true);
            setConfirmationNotice(
              `Dokumen "${file.name}" tidak memuat teks tabel transaksi langsung. Jika diproteksi sandi, masukkan PIN atau tempel teks dari pembaca PDF Anda.`
            );
            triggerHaptic('warning');
          }
        } catch {
          setShowPasteBox(true);
          setConfirmationNotice(
            `Gagal memproses berkas "${file.name}". Anda dapat menyalin teks dari PDF dan menempelkannya di kolom teks di bawah.`
          );
          triggerHaptic('warning');
        } finally {
          setIsExtracting(false);
        }
      }
    } catch {
      setIsExtracting(false);
    }
  };

  const handleExtractPastedText = async () => {
    if (!pastedText.trim()) return;
    triggerHaptic('selection');
    await handleRunPipelineIngestion(
      pastedText,
      'Teks Salinan Statement.txt',
      activeTab === 'EMAIL_WEBHOOK' ? 'EMAIL_WEBHOOK' : 'MANUAL_UPLOAD',
      activeTab === 'EMAIL_WEBHOOK' ? webhookSender : undefined
    );
  };

  const handleCommitCurrentBatch = async () => {
    if (!activeStagingBatch) return;
    try {
      setIsExtracting(true);
      const res = await commitRDNStagingBatch(activeStagingBatch.id);
      setConfirmationNotice(res.message);
      setSelectedFileName(null);
      setIsEncryptedPdf(false);
      setPdfPassword('');
      scrollViewRef.current?.scrollTo({ y: 0, animated: true });
    } catch (err: any) {
      setConfirmationNotice(err.message || 'Gagal menyimpan transaksi ke buku besar.');
      scrollViewRef.current?.scrollTo({ y: 0, animated: true });
    } finally {
      setIsExtracting(false);
    }
  };

  const handleDiscardCurrentBatch = async () => {
    if (!activeStagingBatch) return;
    triggerHaptic('medium');
    await discardRDNStagingBatch(activeStagingBatch.id);
    setConfirmationNotice('Draft staging dokumen dihapus.');
    scrollViewRef.current?.scrollTo({ y: 0, animated: true });
  };

  return (
    <ScreenTransition style={[styles.screenContainer, { backgroundColor: theme.canvas }]}>
      <AmbientBackground />
      <HeaderBar />

      <ScrollView
        ref={scrollViewRef}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingHorizontal: isSmall ? space.md : space.lg },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* Apple HIG Large Title */}
        <Text style={[styles.largeTitle, { color: theme.text }]}>Sinkronisasi</Text>

        {/* 1. QUICK DOCUMENT IMPORT ACTIONS (Inset Grouped List) */}
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: theme.textMuted }]}>
            Impor Dokumen Keuangan
          </Text>
        </View>

        <GlassCard level="base" noPadding style={styles.sectionCard}>
          <Pressable
            onPress={() => {
              triggerHaptic('medium');
              setBankStatementModalVisible(true);
            }}
            style={styles.groupedRow}
          >
            <View style={styles.rowLeading}>
              <Icon name="Landmark" size={20} color={theme.tint} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.rowPrimary, { color: theme.text }]}>
                  Rekening Koran Bank (e-Statement)
                </Text>
                <Text style={[styles.rowSecondary, { color: theme.textMuted }]}>
                  BCA, Mandiri, BRI, dan Bank Jago (PDF / CSV)
                </Text>
              </View>
            </View>
            <Icon name="ChevronRight" size={16} color={theme.textFaint} />
          </Pressable>

          <View style={[styles.separator, { backgroundColor: theme.hairline, marginLeft: 48 }]} />

          <Pressable
            onPress={handlePickDocument}
            style={styles.groupedRow}
          >
            <View style={styles.rowLeading}>
              <Icon name="FileText" size={20} color={theme.asset.stock} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.rowPrimary, { color: theme.text }]}>
                  {isExtracting ? 'Memproses Dokumen...' : 'Statement & Trade Confirm Broker'}
                </Text>
                <Text style={[styles.rowSecondary, { color: theme.textMuted }]}>
                  Stockbit, IPOT, Ajaib, Mirae (Ekstraksi lokal di RAM)
                </Text>
              </View>
            </View>
            <Icon name="ChevronRight" size={16} color={theme.textFaint} />
          </Pressable>
        </GlassCard>

        {/* 2. CONNECTED RDN ACCOUNT & AUTO-COMMIT FORM */}
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: theme.textMuted }]}>
            Pengaturan RDN &amp; Otomatisasi
          </Text>
        </View>

        <GlassCard level="base" noPadding style={styles.sectionCard}>
          <View style={styles.groupedRow}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.rowPrimary, { color: theme.text }]}>
                {rdnAccount?.name || 'Rekening RDN'}
              </Text>
              <Text style={[styles.rowSecondary, { color: theme.textMuted }]}>
                Saldo kas RDN aktif saat ini
              </Text>
            </View>
            <PrivacyValue
              value={rdnAccount?.balance || 0}
              style={[styles.rdnBalance, { color: theme.text }]}
            />
          </View>

          {rdnAccount && (
            <>
              <View style={[styles.separator, { backgroundColor: theme.hairline }]} />
              <View style={styles.groupedRow}>
                <View style={{ flex: 1, paddingRight: 12 }}>
                  <Text style={[styles.rowPrimary, { color: theme.text }]}>
                    Auto-Commit Email Terverifikasi
                  </Text>
                  <Text style={[styles.rowSecondary, { color: theme.textMuted }]}>
                    Otomatis catat jika selisih rekonsiliasi saldo Rp 0
                  </Text>
                </View>
                <Switch
                  value={Boolean(rdnAccount.autoCommitVerifiedEmail)}
                  onValueChange={() => toggleAccountAutoCommit(rdnAccount.id)}
                  trackColor={{ false: theme.segBg, true: theme.gain }}
                  thumbColor="#FFFFFF"
                />
              </View>
            </>
          )}
        </GlassCard>

        {/* 3. FILE / TEXT INPUT AREA */}
        <LiquidSegmentControl<'MANUAL' | 'EMAIL_WEBHOOK'>
          items={[
            { key: 'MANUAL', label: 'Impor PDF / Teks' },
            { key: 'EMAIL_WEBHOOK', label: 'Simulasi (Lanjutan)' },
          ]}
          activeKey={activeTab}
          onSelect={setActiveTab}
          height={34}
          fontSize={13}
          style={{ marginBottom: 12 }}
        />

        <GlassCard level="base" style={styles.sectionCard}>
          {activeTab === 'MANUAL' ? (
            <>
              <Text style={[styles.cardHeading, { color: theme.text }]}>
                Pilih Berkas Statement PDF
              </Text>
              <Text style={[styles.cardDesc, { color: theme.textMuted }]}>
                Mendukung dokumen resmi dari sekuritas Indonesia. Semua pembacaan dilakukan 100% secara lokal tanpa ekspor data keluar.
              </Text>

              <LiquidButton
                title={selectedFileName ? `Ganti Berkas (${selectedFileName})` : 'Pilih File PDF'}
                icon="UploadCloud"
                variant="azure"
                size="md"
                loading={isExtracting}
                disabled={isExtracting}
                onPress={handlePickDocument}
                style={{ width: '100%', marginVertical: space.sm }}
              />

              {isEncryptedPdf && (
                <View
                  style={[
                    styles.inputRow,
                    { backgroundColor: theme.cardElevated, borderColor: theme.hairline },
                  ]}
                >
                  <Icon name="Lock" size={15} color={theme.textMuted} />
                  <TextInput
                    style={[styles.singleInput, { color: theme.text }]}
                    placeholder="Kata sandi PDF (misal: DDMMYYYY)"
                    placeholderTextColor={theme.textFaint}
                    secureTextEntry
                    value={pdfPassword}
                    onChangeText={setPdfPassword}
                  />
                </View>
              )}
            </>
          ) : (
            <>
              <Text style={[styles.cardHeading, { color: theme.text }]}>
                Simulasi Email Forwarding Sekuritas
              </Text>
              <Text style={[styles.cardDesc, { color: theme.textMuted }]}>
                Uji validasi payload statement yang diteruskan dari domain sekuritas resmi.
              </Text>
              <View
                style={[
                  styles.inputRow,
                  { backgroundColor: theme.cardElevated, borderColor: theme.hairline, marginTop: space.sm },
                ]}
              >
                <TextInput
                  style={[styles.singleInput, { color: theme.text }]}
                  value={webhookSender}
                  onChangeText={setWebhookSender}
                  placeholder="statement@stockbit.com"
                  placeholderTextColor={theme.textFaint}
                />
              </View>
            </>
          )}

          <Pressable
            onPress={() => {
              triggerHaptic('light');
              setShowPasteBox(!showPasteBox);
            }}
            hitSlop={8}
            style={styles.pasteLinkBtn}
          >
            <Text style={[styles.pasteLinkText, { color: theme.tint }]}>
              {showPasteBox ? 'Sembunyikan kolom teks' : 'Atau tempel teks statement langsung'}
            </Text>
          </Pressable>

          {showPasteBox && (
            <View style={{ marginTop: 10 }}>
              <TextInput
                style={[
                  styles.textArea,
                  {
                    backgroundColor: theme.cardElevated,
                    color: theme.text,
                    borderColor: theme.hairline,
                  },
                ]}
                placeholder="Tempel teks statement RDN atau trade confirmation di sini..."
                placeholderTextColor={theme.textFaint}
                multiline
                numberOfLines={5}
                value={pastedText}
                onChangeText={setPastedText}
              />
              <LiquidButton
                title="Proses ke Staging Rekonsiliasi"
                variant="azure"
                size="md"
                loading={isExtracting}
                disabled={isExtracting || !pastedText.trim()}
                onPress={handleExtractPastedText}
                style={{ width: '100%', marginTop: space.sm }}
              />
            </View>
          )}
        </GlassCard>

        {/* NOTICE MESSAGE */}
        {confirmationNotice && (
          <GlassCard
            level="base"
            style={[
              styles.sectionCard,
              {
                backgroundColor: confirmationNotice.toLowerCase().includes('gagal')
                  ? theme.lossBg
                  : theme.gainBg,
              },
            ]}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Icon
                name={confirmationNotice.toLowerCase().includes('gagal') ? 'AlertCircle' : 'CheckCircle2'}
                size={18}
                color={confirmationNotice.toLowerCase().includes('gagal') ? theme.loss : theme.gain}
              />
              <Text style={[styles.noticeText, { color: theme.text }]}>{confirmationNotice}</Text>
            </View>
          </GlassCard>
        )}

        {/* ACTIVE LOADER */}
        {isExtracting && (
          <GlassCard level="base" style={{ paddingVertical: 24, alignItems: 'center', marginBottom: 16 }}>
            <LogoLoader size={48} />
          </GlassCard>
        )}

        {/* 4. REAL AUDIT PREVIEW FOR ACTIVE STAGING BATCH */}
        {activeStagingBatch && (
          <>
            <View style={styles.sectionHeader}>
              <Text style={[styles.sectionTitle, { color: theme.textMuted }]}>
                Hasil Rekonsiliasi ({activeStagingBatch.institution})
              </Text>
            </View>

            <GlassCard level="base" noPadding style={styles.sectionCard}>
              {/* Real computed guardrail counts */}
              <View style={styles.auditMetricsGrid}>
                <View style={styles.auditMetricBox}>
                  <Text style={[styles.auditMetricLabel, { color: theme.textMuted }]}>Item Baru</Text>
                  <Text style={[styles.auditMetricVal, { color: theme.text }]}>
                    {activeStagingBatch.new_items_count}
                  </Text>
                </View>
                <View style={styles.auditMetricBox}>
                  <Text style={[styles.auditMetricLabel, { color: theme.textMuted }]}>Duplikat</Text>
                  <Text style={[styles.auditMetricVal, { color: theme.text }]}>
                    {activeStagingBatch.duplicate_skipped_count}
                  </Text>
                </View>
                <View style={styles.auditMetricBox}>
                  <Text style={[styles.auditMetricLabel, { color: theme.textMuted }]}>Transfer</Text>
                  <Text style={[styles.auditMetricVal, { color: theme.text }]}>
                    {activeStagingBatch.internal_transfers_count}
                  </Text>
                </View>
                <View style={styles.auditMetricBox}>
                  <Text style={[styles.auditMetricLabel, { color: theme.textMuted }]}>Selisih</Text>
                  <Text
                    style={[
                      styles.auditMetricVal,
                      {
                        color:
                          activeStagingBatch.reconciliation.discrepancy_amount === 0
                            ? theme.gain
                            : theme.warning,
                      },
                    ]}
                  >
                    {activeStagingBatch.reconciliation.discrepancy_amount === 0
                      ? 'Rp 0'
                      : formatIDR(activeStagingBatch.reconciliation.discrepancy_amount)}
                  </Text>
                </View>
              </View>

              <View style={[styles.separator, { backgroundColor: theme.hairline, marginLeft: 0 }]} />

              {activeStagingBatch.items.map((it, idx) => {
                const rec = it.record;
                const isDividend = rec.category === 'DIVIDEND' || rec.category === 'COUPON' || rec.category === 'INTEREST';
                const isLast = idx === activeStagingBatch.items.length - 1;

                return (
                  <View key={it.id}>
                    <View style={styles.groupedRow}>
                      <View style={{ flex: 1, paddingRight: 10 }}>
                        <Text style={[styles.rowPrimary, { color: theme.text }]} numberOfLines={1}>
                          {rec.ticker ? `${rec.category} ${rec.ticker.replace('.JK', '')} · ${rec.lot} lot` : rec.raw_description}
                        </Text>
                        <Text style={[styles.rowSecondary, { color: theme.textMuted }]}>
                          {rec.transaction_date} · {rec.category}
                        </Text>
                      </View>
                      <Text
                        style={[
                          styles.auditItemAmt,
                          { color: isDividend || rec.net_amount >= 0 ? theme.gain : theme.text },
                        ]}
                      >
                        {rec.net_amount >= 0 ? '+' : '−'}
                        {formatIDR(Math.abs(rec.net_amount))}
                      </Text>
                    </View>
                    {!isLast && <View style={[styles.separator, { backgroundColor: theme.hairline }]} />}
                  </View>
                );
              })}

              <View style={[styles.batchActionsBar, { borderTopColor: theme.hairline }]}>
                <LiquidButton
                  title="Batal"
                  variant="clear"
                  size="md"
                  onPress={handleDiscardCurrentBatch}
                  style={{ flex: 1 }}
                />
                <LiquidButton
                  title="Simpan ke Buku Kas"
                  variant="azure"
                  size="md"
                  loading={isExtracting}
                  onPress={handleCommitCurrentBatch}
                  style={{ flex: 2 }}
                />
              </View>
            </GlassCard>
          </>
        )}

        {/* 5. PIPELINE SIMULATION PRESETS */}
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: theme.textMuted }]}>
            Simulasi Contoh Statement
          </Text>
        </View>

        <GlassCard level="base" noPadding style={styles.sectionCard}>
          {SIMULATION_PRESETS.map((sim, index) => {
            const isLast = index === SIMULATION_PRESETS.length - 1;
            return (
              <View key={sim.id}>
                <Pressable
                  onPress={() => handleRunPipelineIngestion(sim.rawText, `${sim.broker}_Simulasi.txt`)}
                  style={styles.groupedRow}
                >
                  <View style={{ flex: 1, paddingRight: 12 }}>
                    <Text style={[styles.rowPrimary, { color: theme.text }]}>{sim.title}</Text>
                    <Text style={[styles.rowSecondary, { color: theme.textMuted }]}>{sim.desc}</Text>
                  </View>
                  <LiquidButton
                    title="Uji"
                    variant="clear"
                    size="sm"
                    onPress={() => handleRunPipelineIngestion(sim.rawText, `${sim.broker}_Simulasi.txt`)}
                  />
                </Pressable>
                {!isLast && <View style={[styles.separator, { backgroundColor: theme.hairline }]} />}
              </View>
            );
          })}
        </GlassCard>
      </ScrollView>

      <BankStatementModal
        visible={bankStatementModalVisible}
        onClose={() => setBankStatementModalVisible(false)}
      />
    </ScreenTransition>
  );
}

const styles = StyleSheet.create({
  screenContainer: {
    flex: 1,
  },
  scrollContent: {
    paddingTop: 6,
    paddingBottom: 112,
  },
  largeTitle: {
    fontFamily: fontDisplay,
    fontSize: 34,
    lineHeight: 38,
    letterSpacing: -0.5,
    marginBottom: 14,
    paddingHorizontal: 2,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    paddingHorizontal: 12,
    marginTop: 6,
    marginBottom: 8,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '600',
  },
  sectionCard: {
    marginBottom: 16,
  },
  groupedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 13,
    minHeight: 56,
  },
  rowLeading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
    minWidth: 0,
    paddingRight: 8,
  },
  rowPrimary: {
    fontSize: 15,
    fontWeight: '500',
  },
  rowSecondary: {
    fontSize: 13,
    marginTop: 2,
  },
  rdnBalance: {
    fontSize: 16,
    fontWeight: '600',
  },
  separator: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 16,
  },
  cardHeading: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 4,
  },
  cardDesc: {
    fontSize: 13,
    lineHeight: 19,
    marginBottom: 8,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    height: 44,
    marginTop: 6,
  },
  singleInput: {
    flex: 1,
    fontSize: 14,
  },
  pasteLinkBtn: {
    alignSelf: 'center',
    paddingVertical: 8,
    marginTop: 4,
  },
  pasteLinkText: {
    fontSize: 13,
    fontWeight: '500',
  },
  textArea: {
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 12,
    fontSize: 14,
    minHeight: 96,
    textAlignVertical: 'top',
  },
  noticeText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 19,
  },
  auditMetricsGrid: {
    flexDirection: 'row',
    paddingVertical: 14,
    paddingHorizontal: 12,
  },
  auditMetricBox: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  auditMetricLabel: {
    fontSize: 11,
    fontWeight: '500',
  },
  auditMetricVal: {
    fontSize: 15,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  auditItemAmt: {
    fontSize: 14,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  batchActionsBar: {
    flexDirection: 'row',
    gap: 10,
    padding: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
