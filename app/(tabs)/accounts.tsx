import React, { useState, useMemo, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  TextInput,
  useWindowDimensions,
  AppState,
  Platform,
  Alert,
} from 'react-native';
import { Icon } from '../../src/components/common/icon';
import { HeaderBar } from '../../src/components/layout/header-bar';
import { GlassCard } from '../../src/components/common/glass-card';
import { LiquidButton } from '../../src/components/common/liquid-button';
import { LiquidSegmentControl } from '../../src/components/common/liquid-segment-control';
import { ScreenTransition } from '../../src/components/common/screen-transition';
import { AmbientBackground } from '../../src/components/common/ambient-background';
import { PrivacyValue } from '../../src/components/common/privacy-value';
import { AccountModal } from '../../src/components/modals/account-modal';
import { CashMutationModal } from '../../src/components/modals/cash-mutation-modal';
import { CryptoWalletModal } from '../../src/components/modals/crypto-wallet-modal';
import { BankAutoSyncModal } from '../../src/components/modals/bank-auto-sync-modal';
import { BankStatementModal } from '../../src/components/modals/bank-statement-modal';
import { LiabilityModal } from '../../src/components/modals/liability-modal';
import { PayLiabilityModal } from '../../src/components/modals/pay-liability-modal';
import { CryptoWalletService } from '../../src/services/crypto-wallet-service';
import { NativeNotificationListener } from '../../src/services/native-notification-listener';
import { useWealth } from '../../src/store/wealth-context';
import { formatIDR, formatDate } from '../../src/utils/format';
import { triggerHaptic } from '../../src/utils/haptics';
import { BankMutationResult, Liability } from '../../src/types';
import { space, radius, useTheme, font, fontDisplay, fontSansExtraBold } from '../../src/theme/tokens';

type TxFilter = 'ALL' | 'INCOME' | 'EXPENSE' | 'TRANSFER';
type CategoryFilter = 'ALL' | 'BANK' | 'RDN' | 'E-WALLET' | 'CRYPTO' | 'LIABILITIES';

const PRESETS = [
  {
    id: 'p1',
    title: 'QRIS Kopi Kenangan',
    amount: 'Rp 48.500',
    text: 'Transaksi QRIS Rp 48.500 di Kopi Kenangan berhasil dari rekening BCA Tahapan',
  },
  {
    id: 'p2',
    title: 'Gaji Bulanan',
    amount: 'Rp 2.500.000',
    text: 'Transfer masuk BI-FAST Rp 2.500.000 dari PT Karya Digital ke Mandiri Livin',
  },
  {
    id: 'p3',
    title: 'Top Up RDN',
    amount: 'Rp 1.000.000',
    text: 'Top up RDN Stockbit BCA sebesar Rp 1.000.000 dari BCA Tahapan berhasil',
  },
];

export default function AccountsScreen() {
  const { width } = useWindowDimensions();
  const isSmall = width < 375;
  const theme = useTheme();

  const {
    accounts,
    totalCash,
    liabilities,
    totalLiabilities,
    transactions,
    applyMutationText,
    cryptoWallets,
    syncCryptoWallet,
    deleteCryptoWallet,
    notificationConfig,
    processIncomingNotification,
  } = useWealth();

  const [accountModalVisible, setAccountModalVisible] = useState(false);
  const [walletModalVisible, setWalletModalVisible] = useState(false);
  const [autoSyncModalVisible, setAutoSyncModalVisible] = useState(false);
  const [bankStatementModalVisible, setBankStatementModalVisible] = useState(false);
  const [liabilityModalVisible, setLiabilityModalVisible] = useState(false);
  const [selectedLiabilityForEdit, setSelectedLiabilityForEdit] = useState<Liability | null>(null);
  const [payLiabilityModalVisible, setPayLiabilityModalVisible] = useState(false);
  const [selectedLiabilityForPay, setSelectedLiabilityForPay] = useState<Liability | null>(null);
  const [syncingWalletId, setSyncingWalletId] = useState<string | null>(null);
  const [mutationModalVisible, setMutationModalVisible] = useState(false);
  const [activeAccountForMutation, setActiveAccountForMutation] = useState<string | undefined>(undefined);
  const [mutationType, setMutationType] = useState<'INCOME' | 'EXPENSE'>('EXPENSE');

  const [selectedTxFilter, setSelectedTxFilter] = useState<TxFilter>('ALL');
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<CategoryFilter>('ALL');
  const [nativeNotifPermGranted, setNativeNotifPermGranted] = useState(false);

  const refreshNativePermission = useCallback(async () => {
    if (!NativeNotificationListener.isSupported()) return;
    const granted = await NativeNotificationListener.isNotificationAccessEnabled();
    setNativeNotifPermGranted(granted);
  }, []);

  useEffect(() => {
    refreshNativePermission();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        refreshNativePermission();
      }
    });
    return () => sub.remove();
  }, [refreshNativePermission, autoSyncModalVisible]);

  const [parserText, setParserText] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [parseResult, setParseResult] = useState<BankMutationResult | null>(null);

  const bankAccounts = useMemo(() => accounts.filter((a) => a.type === 'BANK'), [accounts]);
  const rdnAccounts = useMemo(() => accounts.filter((a) => a.type === 'RDN'), [accounts]);
  const ewalletAccounts = useMemo(() => accounts.filter((a) => a.type === 'E-WALLET'), [accounts]);

  const displayedAccounts = useMemo(() => {
    if (selectedCategoryFilter === 'ALL') return accounts;
    if (selectedCategoryFilter === 'CRYPTO' || selectedCategoryFilter === 'LIABILITIES') return [];
    return accounts.filter((a) => a.type === selectedCategoryFilter);
  }, [accounts, selectedCategoryFilter]);

  const filteredTransactions = useMemo(() => {
    if (selectedTxFilter === 'ALL') return transactions;
    if (selectedTxFilter === 'TRANSFER') {
      return transactions.filter((tx) => tx.type === 'TRANSFER' || tx.isInternalTransfer);
    }
    return transactions.filter((tx) => tx.type === selectedTxFilter && !tx.isInternalTransfer);
  }, [transactions, selectedTxFilter]);

  const handleProcessMutation = async (customText?: string) => {
    const textToProcess = customText || parserText;
    if (!textToProcess.trim()) return;

    setIsProcessing(true);
    triggerHaptic('medium');

    try {
      const result = await applyMutationText(textToProcess);
      setParseResult(result);
      triggerHaptic('success');
      if (!customText) {
        setParserText('');
      }
    } catch {
      triggerHaptic('warning');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleSimulateAndroidListener = async () => {
    triggerHaptic('medium');
    const merchants = ['Kopi Kenangan Senopati', 'Fore Coffee', 'Point Coffee', 'Alfamart Kemang'];
    const randomAmount = Math.floor(Math.random() * 45000) + 25000;
    const randomMerchant = merchants[Math.floor(Math.random() * merchants.length)];
    const text = `Transaksi QRIS Rp ${randomAmount.toLocaleString('id-ID')} di ${randomMerchant} berhasil dari rekening BCA Tahapan`;

    await processIncomingNotification(text, 'bca');
  };

  const openMutationModal = (accId: string, type: 'INCOME' | 'EXPENSE') => {
    triggerHaptic('light');
    setActiveAccountForMutation(accId);
    setMutationType(type);
    setMutationModalVisible(true);
  };

  const getAccountTypeLabel = (type: string) => {
    if (type === 'BANK') return 'Bank';
    if (type === 'RDN') return 'RDN Sekuritas';
    return 'E-Wallet';
  };

  const categoryTabs: { key: CategoryFilter; label: string }[] = [
    { key: 'ALL', label: `Semua (${accounts.length})` },
    { key: 'BANK', label: `Bank (${bankAccounts.length})` },
    { key: 'RDN', label: `RDN (${rdnAccounts.length})` },
    { key: 'E-WALLET', label: `E-Wallet (${ewalletAccounts.length})` },
    ...(cryptoWallets.length > 0 ? [{ key: 'CRYPTO' as CategoryFilter, label: `Web3 (${cryptoWallets.length})` }] : []),
    ...(liabilities.length > 0 ? [{ key: 'LIABILITIES' as CategoryFilter, label: `Tagihan (${liabilities.length})` }] : []),
  ];

  return (
    <ScreenTransition style={[styles.screenContainer, { backgroundColor: theme.canvas }]}>
      <AmbientBackground />
      <HeaderBar />

      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingHorizontal: isSmall ? space.md : space.lg },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* Apple HIG Large Title */}
        <View style={styles.titleRow}>
          <Text style={[styles.largeTitle, { color: theme.text }]}>Rekening</Text>
          <LiquidButton
            title="Tambah"
            icon="Plus"
            variant="azure"
            size="sm"
            onPress={() => setAccountModalVisible(true)}
          />
        </View>

        {/* 1. TOTAL LIQUID CASH SUMMARY CARD */}
        <GlassCard level="base" style={styles.summaryCard}>
          <Text style={[styles.summaryEyebrow, { color: theme.textMuted }]}>
            Total Likuiditas Kas
          </Text>
          <PrivacyValue
            value={totalCash}
            style={[styles.summaryAmount, { color: theme.text, fontSize: isSmall ? 26 : 32 }]}
          />
          <Text style={[styles.summaryMeta, { color: theme.textMuted }]}>
            {accounts.length} rekening kas aktif · {liabilities.length} kewajiban tercatat
          </Text>
        </GlassCard>

        {/* 2. CATEGORY FILTER PILLS */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterPillsRow}
          style={styles.filterPillsScroll}
        >
          {categoryTabs.map((item) => {
            const isActive = selectedCategoryFilter === item.key;
            return (
              <Pressable
                key={item.key}
                onPress={() => {
                  triggerHaptic('selection');
                  setSelectedCategoryFilter(item.key);
                }}
                style={[
                  styles.filterChip,
                  {
                    backgroundColor: isActive ? theme.tint : theme.card,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.filterChipText,
                    {
                      color: isActive ? '#FFFFFF' : theme.text,
                      fontWeight: isActive ? '600' : '500',
                    },
                  ]}
                >
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* 3. INSET GROUPED LIST: CASH ACCOUNTS */}
        {(selectedCategoryFilter === 'ALL' ||
          selectedCategoryFilter === 'BANK' ||
          selectedCategoryFilter === 'RDN' ||
          selectedCategoryFilter === 'E-WALLET') && (
          <>
            <View style={styles.sectionHeader}>
              <Text style={[styles.sectionTitle, { color: theme.textMuted }]}>
                Daftar Rekening
              </Text>
              <Pressable
                onPress={() => {
                  triggerHaptic('light');
                  setBankStatementModalVisible(true);
                }}
                hitSlop={8}
              >
                <Text style={[styles.sectionLink, { color: theme.tint }]}>Impor e-Statement</Text>
              </Pressable>
            </View>

            {displayedAccounts.length === 0 ? (
              <GlassCard level="base" style={styles.emptyCard}>
                <Icon name="Landmark" size={24} color={theme.textFaint} />
                <Text style={[styles.emptyTitle, { color: theme.text }]}>Belum ada rekening</Text>
                <Text style={[styles.emptyDesc, { color: theme.textMuted }]}>
                  Tambahkan rekening bank, RDN sekuritas, atau dompet digital Anda.
                </Text>
                <LiquidButton
                  title="Tambah Rekening"
                  icon="Plus"
                  variant="azure"
                  size="sm"
                  onPress={() => setAccountModalVisible(true)}
                  style={{ marginTop: space.sm }}
                />
              </GlassCard>
            ) : (
              <GlassCard level="base" noPadding style={styles.sectionCard}>
                {displayedAccounts.map((acc, index) => {
                  const isLast = index === displayedAccounts.length - 1;
                  const maskedAcc = acc.accountNumber && acc.accountNumber !== 'Aktif'
                    ? `••• ${acc.accountNumber.slice(-4)}`
                    : 'Aktif';

                  return (
                    <View key={acc.id}>
                      <View style={styles.accountRow}>
                        <View style={styles.accountLeft}>
                          <Text style={[styles.accountName, { color: theme.text }]} numberOfLines={1}>
                            {acc.name}
                          </Text>
                          <Text style={[styles.accountMeta, { color: theme.textMuted }]}>
                            {getAccountTypeLabel(acc.type)} · {maskedAcc}
                          </Text>
                        </View>

                        <View style={styles.accountRight}>
                          <PrivacyValue
                            value={acc.balance}
                            style={[styles.accountBalance, { color: theme.text }]}
                          />
                          <View style={styles.inlineActionRow}>
                            <Pressable
                              onPress={() => openMutationModal(acc.id, 'INCOME')}
                              hitSlop={6}
                              style={[styles.miniPill, { backgroundColor: theme.gainBg }]}
                            >
                              <Text style={[styles.miniPillText, { color: theme.gain }]}>+ Masuk</Text>
                            </Pressable>
                            <Pressable
                              onPress={() => openMutationModal(acc.id, 'EXPENSE')}
                              hitSlop={6}
                              style={[styles.miniPill, { backgroundColor: theme.lossBg }]}
                            >
                              <Text style={[styles.miniPillText, { color: theme.loss }]}>− Keluar</Text>
                            </Pressable>
                          </View>
                        </View>
                      </View>
                      {!isLast && <View style={[styles.separator, { backgroundColor: theme.hairline }]} />}
                    </View>
                  );
                })}
              </GlassCard>
            )}
          </>
        )}

        {/* 4. INSET GROUPED LIST: WEB3 CRYPTO WALLETS */}
        {(selectedCategoryFilter === 'ALL' || selectedCategoryFilter === 'CRYPTO') && (
          <>
            <View style={styles.sectionHeader}>
              <Text style={[styles.sectionTitle, { color: theme.textMuted }]}>
                Dompet Kripto Web3 ({cryptoWallets.length})
              </Text>
              <Pressable
                onPress={() => {
                  triggerHaptic('light');
                  setWalletModalVisible(true);
                }}
                hitSlop={8}
              >
                <Text style={[styles.sectionLink, { color: theme.tint }]}>Hubungkan</Text>
              </Pressable>
            </View>

            <GlassCard level="base" noPadding style={styles.sectionCard}>
              {cryptoWallets.length === 0 ? (
                <Pressable
                  onPress={() => {
                    triggerHaptic('medium');
                    setWalletModalVisible(true);
                  }}
                  style={styles.connectRow}
                >
                  <View style={styles.rowLeading}>
                    <Icon name="Link2" size={20} color={theme.tint} />
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.accountName, { color: theme.text }]}>Hubungkan Dompet Web3</Text>
                      <Text style={[styles.accountMeta, { color: theme.textMuted }]}>
                        Pantau saldo publik EVM, Solana &amp; Bitcoin
                      </Text>
                    </View>
                  </View>
                  <Icon name="ChevronRight" size={16} color={theme.textFaint} />
                </Pressable>
              ) : (
                cryptoWallets.map((wallet, index) => {
                  const isLast = index === cryptoWallets.length - 1;
                  const isThisSyncing = syncingWalletId === wallet.id;

                  return (
                    <View key={wallet.id}>
                      <View style={styles.accountRow}>
                        <View style={styles.accountLeft}>
                          <Text style={[styles.accountName, { color: theme.text }]} numberOfLines={1}>
                            {wallet.name}
                          </Text>
                          <Text style={[styles.accountMeta, { color: theme.textMuted }]}>
                            {wallet.networkType} · {CryptoWalletService.truncateAddress(wallet.address, 6, 4)}
                          </Text>
                        </View>

                        <View style={styles.accountRight}>
                          <PrivacyValue
                            value={wallet.balanceIdr}
                            style={[styles.accountBalance, { color: theme.text }]}
                          />
                          <View style={styles.inlineActionRow}>
                            <Pressable
                              onPress={async () => {
                                setSyncingWalletId(wallet.id);
                                try {
                                  await syncCryptoWallet(wallet.id);
                                } finally {
                                  setSyncingWalletId(null);
                                }
                              }}
                              disabled={isThisSyncing}
                              hitSlop={6}
                              style={[styles.miniPill, { backgroundColor: theme.segBg }]}
                            >
                              <Text style={[styles.miniPillText, { color: theme.tint }]}>
                                {isThisSyncing ? 'Sync...' : 'Segarkan'}
                              </Text>
                            </Pressable>
                            <Pressable
                              onPress={() => {
                                const doDelete = () => deleteCryptoWallet(wallet.id);
                                if (Platform.OS === 'web') {
                                  if (typeof window !== 'undefined' && window.confirm(`Hapus dompet "${wallet.name}"?`)) {
                                    doDelete();
                                  }
                                  return;
                                }
                                Alert.alert(
                                  'Hapus Dompet Web3?',
                                  `Dompet "${wallet.name}" dan saldo tokennya akan dihapus dari daftar lokal.`,
                                  [
                                    { text: 'Batal', style: 'cancel' },
                                    { text: 'Hapus', style: 'destructive', onPress: doDelete },
                                  ]
                                );
                              }}
                              hitSlop={6}
                              style={[styles.miniPill, { backgroundColor: theme.lossBg }]}
                            >
                              <Text style={[styles.miniPillText, { color: theme.loss }]}>Hapus</Text>
                            </Pressable>
                          </View>
                        </View>
                      </View>
                      {!isLast && <View style={[styles.separator, { backgroundColor: theme.hairline }]} />}
                    </View>
                  );
                })
              )}
            </GlassCard>
          </>
        )}

        {/* 5. INSET GROUPED LIST: LIABILITIES & DEBT */}
        {(selectedCategoryFilter === 'ALL' || selectedCategoryFilter === 'LIABILITIES') && (
          <>
            <View style={styles.sectionHeader}>
              <Text style={[styles.sectionTitle, { color: theme.textMuted }]}>
                Liabilitas &amp; Tagihan ({liabilities.length})
              </Text>
              <Pressable
                onPress={() => {
                  triggerHaptic('light');
                  setSelectedLiabilityForEdit(null);
                  setLiabilityModalVisible(true);
                }}
                hitSlop={8}
              >
                <Text style={[styles.sectionLink, { color: theme.tint }]}>Tambah Tagihan</Text>
              </Pressable>
            </View>

            <GlassCard level="base" noPadding style={styles.sectionCard}>
              {liabilities.length === 0 ? (
                <Pressable
                  onPress={() => {
                    triggerHaptic('medium');
                    setSelectedLiabilityForEdit(null);
                    setLiabilityModalVisible(true);
                  }}
                  style={styles.connectRow}
                >
                  <View style={styles.rowLeading}>
                    <Icon name="CreditCard" size={20} color={theme.loss} />
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.accountName, { color: theme.text }]}>Catat Utang / Kartu Kredit</Text>
                      <Text style={[styles.accountMeta, { color: theme.textMuted }]}>
                        Pantau tagihan jatuh tempo dan utilisasi kredit
                      </Text>
                    </View>
                  </View>
                  <Icon name="ChevronRight" size={16} color={theme.textFaint} />
                </Pressable>
              ) : (
                liabilities.map((item, index) => {
                  const isLast = index === liabilities.length - 1;
                  const hasLimit = typeof item.creditLimit === 'number' && item.creditLimit > 0;
                  const utilPercent = hasLimit
                    ? Math.min(100, Math.round((item.outstandingAmount / item.creditLimit!) * 100))
                    : 0;

                  return (
                    <View key={item.id}>
                      <Pressable
                        onPress={() => {
                          triggerHaptic('selection');
                          setSelectedLiabilityForEdit(item);
                          setLiabilityModalVisible(true);
                        }}
                        style={styles.accountRow}
                      >
                        <View style={styles.accountLeft}>
                          <Text style={[styles.accountName, { color: theme.text }]} numberOfLines={1}>
                            {item.name}
                          </Text>
                          <Text style={[styles.accountMeta, { color: theme.textMuted }]}>
                            {item.dueDate ? `Jatuh tempo tgl ${item.dueDate}` : 'Tagihan aktif'}
                            {hasLimit ? ` · Terpakai ${utilPercent}%` : ''}
                          </Text>

                          {hasLimit && (
                            <View style={[styles.progressTrack, { backgroundColor: theme.segBg }]}>
                              <View
                                style={[
                                  styles.progressFill,
                                  {
                                    width: `${Math.max(4, utilPercent)}%`,
                                    backgroundColor:
                                      utilPercent > 50 ? theme.loss : utilPercent > 30 ? theme.warning : theme.tint,
                                  },
                                ]}
                              />
                            </View>
                          )}
                        </View>

                        <View style={styles.accountRight}>
                          <PrivacyValue
                            value={item.outstandingAmount}
                            prefix="−"
                            style={[styles.accountBalance, { color: theme.loss }]}
                          />
                          {item.outstandingAmount > 0 && (
                            <LiquidButton
                              title="Bayar"
                              variant="azure"
                              size="sm"
                              onPress={() => {
                                setSelectedLiabilityForPay(item);
                                setPayLiabilityModalVisible(true);
                              }}
                              style={{ marginTop: 6 }}
                            />
                          )}
                        </View>
                      </Pressable>
                      {!isLast && <View style={[styles.separator, { backgroundColor: theme.hairline }]} />}
                    </View>
                  );
                })
              )}
            </GlassCard>
          </>
        )}

        {/* 6. QUICK MUTATION TEXT PARSER */}
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: theme.textMuted }]}>
            Ekstraksi Teks Mutasi
          </Text>
        </View>

        <GlassCard level="base" style={styles.sectionCard}>
          <Text style={[styles.helperText, { color: theme.textMuted }]}>
            Tempel teks notifikasi bank atau pilih contoh di bawah untuk langsung mencatat mutasi:
          </Text>

          <View style={styles.presetRow}>
            {PRESETS.map((p) => (
              <Pressable
                key={p.id}
                onPress={() => {
                  triggerHaptic('selection');
                  setParserText(p.text);
                  setParseResult(null);
                }}
                style={[styles.presetChip, { backgroundColor: theme.cardElevated }]}
              >
                <Text style={[styles.presetTitle, { color: theme.text }]}>{p.title}</Text>
                <Text style={[styles.presetAmount, { color: theme.textMuted }]}>{p.amount}</Text>
              </Pressable>
            ))}
          </View>

          <TextInput
            style={[
              styles.textArea,
              {
                backgroundColor: theme.cardElevated,
                color: theme.text,
                borderColor: theme.hairline,
              },
            ]}
            placeholder="Ketik atau tempel teks notifikasi bank di sini..."
            placeholderTextColor={theme.textFaint}
            multiline
            numberOfLines={3}
            value={parserText}
            onChangeText={(t) => {
              setParserText(t);
              setParseResult(null);
            }}
          />

          {parseResult && (
            <View style={[styles.resultBanner, { backgroundColor: theme.gainBg }]}>
              <Text style={[styles.resultTitle, { color: theme.gain }]}>
                {parseResult.type === 'INCOME' ? 'Pemasukan' : parseResult.type === 'TRANSFER' ? 'Transfer' : 'Pengeluaran'}:{' '}
                {formatIDR(parseResult.amount)}
              </Text>
              <Text style={[styles.resultSub, { color: theme.textMuted }]}>
                {parseResult.bankName} · {parseResult.category}
              </Text>
            </View>
          )}

          <LiquidButton
            title="Catat Mutasi"
            variant="azure"
            size="md"
            loading={isProcessing}
            disabled={isProcessing || !parserText.trim()}
            onPress={() => handleProcessMutation()}
            style={{ width: '100%', marginTop: space.sm }}
          />
        </GlassCard>

        {/* 7. AUTO-SYNC NOTIFICATION & E-STATEMENT TOOLS */}
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: theme.textMuted }]}>
            Otomatisasi Notifikasi &amp; Impor
          </Text>
        </View>

        <GlassCard level="base" noPadding style={styles.sectionCard}>
          <Pressable
            onPress={() => {
              triggerHaptic('selection');
              setAutoSyncModalVisible(true);
            }}
            style={styles.connectRow}
          >
            <View style={styles.rowLeading}>
              <Icon name="BellRing" size={20} color={theme.tint} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.accountName, { color: theme.text }]}>
                  Auto-Sync Notifikasi Bank
                </Text>
                <Text style={[styles.accountMeta, { color: theme.textMuted }]}>
                  {!notificationConfig.enabled
                    ? 'Nonaktif'
                    : Platform.OS === 'android'
                      ? nativeNotifPermGranted
                        ? 'Aktif (Native 1-Klik)'
                        : 'Perlu Izin Notifikasi (1-Klik)'
                      : 'Aktif (Simulasi & Webhook Lokal)'}
                </Text>
              </View>
            </View>
            <Icon name="ChevronRight" size={16} color={theme.textFaint} />
          </Pressable>

          <View style={[styles.separator, { backgroundColor: theme.hairline, marginLeft: 48 }]} />

          <Pressable
            onPress={handleSimulateAndroidListener}
            style={styles.connectRow}
          >
            <View style={styles.rowLeading}>
              <Icon name="Play" size={20} color={theme.gain} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.accountName, { color: theme.text }]}>
                  Simulasikan Notifikasi QRIS Masuk
                </Text>
                <Text style={[styles.accountMeta, { color: theme.textMuted }]}>
                  Uji pemotongan saldo BCA secara otomatis
                </Text>
              </View>
            </View>
            <Icon name="ChevronRight" size={16} color={theme.textFaint} />
          </Pressable>

          <View style={[styles.separator, { backgroundColor: theme.hairline, marginLeft: 48 }]} />

          <Pressable
            onPress={() => {
              triggerHaptic('selection');
              setBankStatementModalVisible(true);
            }}
            style={styles.connectRow}
          >
            <View style={styles.rowLeading}>
              <Icon name="FileText" size={20} color={theme.tint} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.accountName, { color: theme.text }]}>
                  Impor Rekening Koran PDF
                </Text>
                <Text style={[styles.accountMeta, { color: theme.textMuted }]}>
                  Rekonsiliasi e-Statement BCA, Mandiri &amp; Bank Jago
                </Text>
              </View>
            </View>
            <Icon name="ChevronRight" size={16} color={theme.textFaint} />
          </Pressable>
        </GlassCard>

        {/* 8. TRANSACTION LEDGER HISTORY */}
        <View style={styles.historyHeader}>
          <Text style={[styles.sectionTitle, { color: theme.textMuted }]}>
            Riwayat Mutasi
          </Text>
        </View>

        <LiquidSegmentControl<TxFilter>
          items={[
            { key: 'ALL', label: 'Semua' },
            { key: 'INCOME', label: 'Masuk' },
            { key: 'EXPENSE', label: 'Keluar' },
            { key: 'TRANSFER', label: 'Transfer' },
          ]}
          activeKey={selectedTxFilter}
          onSelect={setSelectedTxFilter}
          height={32}
          fontSize={12}
          style={{ marginBottom: 12 }}
        />

        {filteredTransactions.length === 0 ? (
          <GlassCard level="base" style={styles.emptyCard}>
            <Text style={[styles.emptyDesc, { color: theme.textMuted }]}>
              Belum ada riwayat transaksi pada filter ini.
            </Text>
          </GlassCard>
        ) : (
          <GlassCard level="base" noPadding>
            {filteredTransactions.slice(0, 12).map((tx, index) => {
              const isInc = tx.type === 'INCOME';
              const isTransfer = tx.type === 'TRANSFER' || tx.isInternalTransfer;
              const isLast = index === Math.min(filteredTransactions.length, 12) - 1;

              return (
                <View key={tx.id}>
                  <View style={styles.txRow}>
                    <View style={styles.txLeft}>
                      <Text style={[styles.txDesc, { color: theme.text }]} numberOfLines={1}>
                        {tx.description}
                      </Text>
                      <Text style={[styles.txMeta, { color: theme.textMuted }]} numberOfLines={1}>
                        {formatDate(tx.transactionDate)} · {tx.accountName || 'Kas'}
                        {tx.destinationAccountName ? ` → ${tx.destinationAccountName}` : ''}
                      </Text>
                    </View>
                    <Text
                      style={[
                        styles.txAmount,
                        {
                          color: isTransfer ? theme.textMuted : isInc ? theme.gain : theme.text,
                        },
                      ]}
                    >
                      {isTransfer ? '⇄ ' : isInc ? '+' : '−'}
                      {formatIDR(Math.abs(tx.amount))}
                    </Text>
                  </View>
                  {!isLast && <View style={[styles.separator, { backgroundColor: theme.hairline }]} />}
                </View>
              );
            })}
          </GlassCard>
        )}
      </ScrollView>

      {/* Modals */}
      <AccountModal
        visible={accountModalVisible}
        onClose={() => setAccountModalVisible(false)}
      />

      <CashMutationModal
        visible={mutationModalVisible}
        accountId={activeAccountForMutation}
        initialType={mutationType}
        onClose={() => {
          setMutationModalVisible(false);
          setActiveAccountForMutation(undefined);
        }}
      />

      <CryptoWalletModal
        visible={walletModalVisible}
        onClose={() => setWalletModalVisible(false)}
      />

      <BankAutoSyncModal
        visible={autoSyncModalVisible}
        onClose={() => setAutoSyncModalVisible(false)}
      />

      <BankStatementModal
        visible={bankStatementModalVisible}
        onClose={() => setBankStatementModalVisible(false)}
      />

      <LiabilityModal
        visible={liabilityModalVisible}
        onClose={() => setLiabilityModalVisible(false)}
        liability={selectedLiabilityForEdit}
      />

      <PayLiabilityModal
        visible={payLiabilityModalVisible}
        onClose={() => setPayLiabilityModalVisible(false)}
        liability={selectedLiabilityForPay}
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
  titleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  largeTitle: {
    fontFamily: fontDisplay,
    fontSize: 34,
    lineHeight: 38,
    letterSpacing: -0.5,
  },
  summaryCard: {
    marginBottom: 14,
  },
  summaryEyebrow: {
    fontSize: 13,
    fontWeight: '500',
  },
  summaryAmount: {
    fontFamily: fontSansExtraBold,
    letterSpacing: -0.5,
    marginTop: 4,
    marginBottom: 4,
  },
  summaryMeta: {
    fontSize: 13,
  },
  filterPillsScroll: {
    marginBottom: 16,
  },
  filterPillsRow: {
    gap: 8,
    paddingVertical: 2,
  },
  filterChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radius.pill,
  },
  filterChipText: {
    fontSize: 13,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    paddingHorizontal: 12,
    marginTop: 8,
    marginBottom: 8,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '600',
  },
  sectionLink: {
    fontSize: 13,
    fontWeight: '500',
  },
  sectionCard: {
    marginBottom: 16,
  },
  accountRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 13,
    minHeight: 60,
  },
  accountLeft: {
    flex: 1,
    minWidth: 0,
    paddingRight: 12,
  },
  accountName: {
    fontSize: 16,
    fontWeight: '500',
  },
  accountMeta: {
    fontSize: 13,
    marginTop: 2,
  },
  accountRight: {
    alignItems: 'flex-end',
  },
  accountBalance: {
    fontSize: 16,
    fontWeight: '600',
  },
  inlineActionRow: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 6,
  },
  miniPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.pill,
  },
  miniPillText: {
    fontSize: 12,
    fontWeight: '600',
  },
  separator: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 16,
  },
  connectRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    minHeight: 56,
  },
  rowLeading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
    minWidth: 0,
  },
  progressTrack: {
    height: 5,
    borderRadius: 3,
    marginTop: 8,
    overflow: 'hidden',
    width: '100%',
    maxWidth: 160,
  },
  progressFill: {
    height: '100%',
    borderRadius: 3,
  },
  emptyCard: {
    alignItems: 'center',
    paddingVertical: 24,
    paddingHorizontal: 20,
    gap: 6,
    marginBottom: 16,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '600',
    marginTop: 4,
  },
  emptyDesc: {
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 19,
  },
  helperText: {
    fontSize: 13,
    lineHeight: 19,
    marginBottom: 12,
  },
  presetRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 12,
  },
  presetChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  presetTitle: {
    fontSize: 12,
    fontWeight: '600',
  },
  presetAmount: {
    fontSize: 11,
    marginTop: 1,
  },
  textArea: {
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 12,
    fontSize: 14,
    minHeight: 84,
    textAlignVertical: 'top',
  },
  resultBanner: {
    borderRadius: 10,
    padding: 12,
    marginTop: 10,
  },
  resultTitle: {
    fontSize: 14,
    fontWeight: '600',
  },
  resultSub: {
    fontSize: 12,
    marginTop: 2,
  },
  historyHeader: {
    paddingHorizontal: 12,
    marginTop: 8,
    marginBottom: 8,
  },
  txRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    minHeight: 52,
  },
  txLeft: {
    flex: 1,
    minWidth: 0,
    paddingRight: 12,
  },
  txDesc: {
    fontSize: 15,
    fontWeight: '500',
  },
  txMeta: {
    fontSize: 12,
    marginTop: 2,
  },
  txAmount: {
    fontSize: 15,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
});
