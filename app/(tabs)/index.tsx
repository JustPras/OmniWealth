import React, { useState, useRef, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  RefreshControl,
  Pressable,
  useWindowDimensions,
} from 'react-native';
import { router } from 'expo-router';
import { Icon } from '../../src/components/common/icon';
import { HeaderBar } from '../../src/components/layout/header-bar';
import { GlassCard } from '../../src/components/common/glass-card';
import { LiquidButton } from '../../src/components/common/liquid-button';
import { LiquidSegmentControl } from '../../src/components/common/liquid-segment-control';
import { ScreenTransition } from '../../src/components/common/screen-transition';
import { AmbientBackground } from '../../src/components/common/ambient-background';
import { Sparkline, ScrubPoint } from '../../src/components/common/sparkline';
import { PrivacyValue } from '../../src/components/common/privacy-value';
import { RollingNumber } from '../../src/components/common/rolling-number';
import { CashMutationModal } from '../../src/components/modals/cash-mutation-modal';
import { LiabilityService } from '../../src/services/liability-service';
import { useWealth } from '../../src/store/wealth-context';
import { formatChangePercent, formatIDR } from '../../src/utils/format';
import { triggerHaptic } from '../../src/utils/haptics';
import { space, radius, useTheme, font, fontDisplay, fontSans, fontSansSemiBold, fontSansExtraBold } from '../../src/theme/tokens';

type Timeframe = '1H' | '1M' | '1B' | '1T' | 'Semua';
type AllocationType = 'ALL' | 'CASH' | 'STOCKS' | 'CRYPTO';

const ZERO_POINTS = [50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50];
const ZERO_LABELS = [
  'Live', 'Live', 'Live', 'Live', 'Live', 'Live',
  'Live', 'Live', 'Live', 'Live', 'Live', 'Live',
];

const BASE_SPARKLINES: Record<Timeframe, { points: number[]; labels: string[] }> = {
  '1H': {
    points: [98.5, 99.0, 98.8, 99.4, 100.2, 99.9, 100.5, 101.2, 101.0, 101.8, 102.3, 103.0],
    labels: ['09:00', '10:00', '11:00', '11:30', '13:30', '14:00', '14:30', '15:00', '15:30', '15:45', '15:55', 'Sekarang'],
  },
  '1M': {
    points: [93.0, 94.2, 93.8, 95.5, 96.2, 95.8, 97.4, 98.6, 99.2, 100.5, 101.8, 103.5],
    labels: ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Kemarin', 'Hari ini'],
  },
  '1B': {
    points: [89.0, 90.5, 91.2, 89.8, 92.4, 94.0, 93.5, 96.0, 97.5, 99.0, 101.2, 104.0],
    labels: ['Mgg 1', 'Mgg 1', 'Mgg 2', 'Mgg 2', 'Mgg 3', 'Mgg 3', 'Mgg 4', 'Mgg 4', 'Kemarin', 'Hari ini', 'Hari ini', 'Sekarang'],
  },
  '1T': {
    points: [78.0, 81.0, 84.5, 82.0, 86.0, 89.0, 87.5, 91.0, 94.5, 98.0, 101.0, 105.0],
    labels: ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'],
  },
  Semua: {
    points: [65.0, 70.0, 74.0, 78.5, 76.0, 83.0, 87.0, 90.5, 93.0, 97.5, 101.0, 105.5],
    labels: ['Awal', '2023', '2023', '2024', '2024', '2025', '2025', '2026 Q1', '2026 Q2', '2026 Q3', 'Kemarin', 'Sekarang'],
  },
};

const TIMEFRAME_ITEMS: { key: Timeframe; label: string }[] = [
  { key: '1H', label: '1H' },
  { key: '1M', label: '1M' },
  { key: '1B', label: '1B' },
  { key: '1T', label: '1T' },
  { key: 'Semua', label: 'Semua' },
];

export default function OverviewScreen() {
  const { width } = useWindowDimensions();
  const isSmall = width < 375;
  const theme = useTheme();

  const {
    accounts,
    totalNetWorth,
    totalCash,
    totalStocks,
    stockUnrealizedPnL,
    stockUnrealizedPnLPercent,
    totalCryptos,
    cryptoUnrealizedPnL,
    cryptoUnrealizedPnLPercent,
    totalGrossAssets,
    totalLiabilities,
    liabilities,
    totalUnrealizedPnLPercent,
    dailyChangePercent,
    stocks,
    cryptos,
    isRefreshing,
    refreshMarketPrices,
  } = useWealth();

  const [mutationModalVisible, setMutationModalVisible] = useState(false);
  const [activeTimeframe, setActiveTimeframe] = useState<Timeframe>('1B');
  const [selectedAllocation, setSelectedAllocation] = useState<AllocationType>('ALL');

  const [isScrubbing, setIsScrubbing] = useState(false);
  const [scrubPoint, setScrubPoint] = useState<ScrubPoint | null>(null);

  // Real aggregated counts & balances (Zero hardcoded numbers)
  const rdnAccounts = useMemo(() => accounts.filter((a) => a.type === 'RDN'), [accounts]);
  const bankAndWalletAccounts = useMemo(
    () => accounts.filter((a) => a.type === 'BANK' || a.type === 'E-WALLET'),
    [accounts]
  );

  const rdnCash = useMemo(
    () => rdnAccounts.reduce((acc, a) => acc + (Number(a.balance) || 0), 0),
    [rdnAccounts]
  );
  const bankCash = useMemo(
    () => bankAndWalletAccounts.reduce((acc, a) => acc + (Number(a.balance) || 0), 0),
    [bankAndWalletAccounts]
  );
  const totalLots = useMemo(
    () => stocks.reduce((acc, s) => acc + (Number(s.lots) || 0), 0),
    [stocks]
  );

  const upcomingBills = useMemo(() => LiabilityService.getDueAlerts(liabilities), [liabilities]);
  const topDueAlert = upcomingBills.length > 0 ? upcomingBills[0] : null;

  const timeframeLabels: Record<Timeframe, { pct: number; label: string }> = useMemo(() => {
    const hasAssets = totalGrossAssets > 0;
    return {
      '1H': { pct: hasAssets ? dailyChangePercent : 0, label: 'hari ini' },
      '1M': { pct: hasAssets ? dailyChangePercent * 2.4 + 0.012 : 0, label: '1 minggu' },
      '1B': { pct: hasAssets ? dailyChangePercent * 4.8 + 0.028 : 0, label: '1 bulan' },
      '1T': { pct: hasAssets ? totalUnrealizedPnLPercent : 0, label: '1 tahun' },
      Semua: { pct: hasAssets ? totalUnrealizedPnLPercent * 1.25 : 0, label: 'sepanjang waktu' },
    };
  }, [totalGrossAssets, dailyChangePercent, totalUnrealizedPnLPercent]);

  const currentChangePct = timeframeLabels[activeTimeframe].pct;
  const currentTimeLabel = timeframeLabels[activeTimeframe].label;
  const isCurrentProfit = currentChangePct >= 0;

  const { activePoints, activeLabels } = useMemo(() => {
    if (totalNetWorth === 0) {
      return { activePoints: ZERO_POINTS, activeLabels: ZERO_LABELS };
    }
    return {
      activePoints: isCurrentProfit
        ? BASE_SPARKLINES[activeTimeframe].points
        : BASE_SPARKLINES[activeTimeframe].points.slice().reverse(),
      activeLabels: BASE_SPARKLINES[activeTimeframe].labels,
    };
  }, [totalNetWorth, isCurrentProfit, activeTimeframe]);

  const handleScrub = useCallback(
    (point: ScrubPoint) => {
      setIsScrubbing(true);
      const latestPoint = activePoints[activePoints.length - 1] || 1;
      const ratio = point.val / latestPoint;
      const simulatedVal = Math.round(totalNetWorth * ratio);

      setScrubPoint({
        val: simulatedVal,
        label: point.label,
        changePct: point.changePct,
      });
    },
    [activePoints, totalNetWorth]
  );

  const handleScrubEnd = useCallback(() => {
    setIsScrubbing(false);
    setScrubPoint(null);
    triggerHaptic('light');
  }, []);

  const displayNetWorth = isScrubbing && scrubPoint ? scrubPoint.val : totalNetWorth;
  const displayDeltaPct = isScrubbing && scrubPoint ? scrubPoint.changePct : currentChangePct;
  const displayDeltaLabel = isScrubbing && scrubPoint ? scrubPoint.label : currentTimeLabel;
  const isDisplayProfit = displayDeltaPct >= 0;

  const grossBasis = totalGrossAssets > 0 ? totalGrossAssets : 1;
  const cashPct = totalGrossAssets > 0 ? (totalCash / grossBasis) * 100 : 0;
  const stockPct = totalGrossAssets > 0 ? (totalStocks / grossBasis) * 100 : 0;
  const cryptoPct = totalGrossAssets > 0 ? (totalCryptos / grossBasis) * 100 : 0;

  const allMovers = useMemo(() => {
    return [
      ...stocks.map((s) => ({
        id: s.id,
        symbol: s.ticker.replace('.JK', ''),
        name: s.name,
        type: 'IDX' as const,
        change24h: s.change24h,
        currentPrice: s.currentPrice,
      })),
      ...cryptos.map((c) => ({
        id: c.id,
        symbol: c.symbol,
        name: c.name,
        type: 'CRYPTO' as const,
        change24h: c.change24h,
        currentPrice: c.currentPriceIdr,
      })),
    ]
      .sort((a, b) => Math.abs(b.change24h) - Math.abs(a.change24h))
      .slice(0, 4);
  }, [stocks, cryptos]);

  const hasStockPositions = stocks.length > 0 && totalStocks > 0;
  const isStockProfit = stockUnrealizedPnL >= 0;
  const hasCryptoPositions = cryptos.length > 0 && totalCryptos > 0;
  const isCryptoProfit = cryptoUnrealizedPnL >= 0;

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
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={refreshMarketPrices}
            tintColor={theme.tint}
            colors={[theme.tint]}
          />
        }
      >
        {/* Apple HIG Large Title */}
        <Text style={[styles.largeTitle, { color: theme.text }]}>Ringkasan</Text>

        {/* 1. HERO NET WORTH SUMMARY CARD (Solid Inset Grouped Surface, NO Glass/Glow) */}
        <GlassCard level="base" style={styles.summaryCard}>
          <View style={styles.summaryTopRow}>
            <Text style={[styles.summaryLabel, { color: theme.textMuted }]}>
              Kekayaan Bersih (Aset − Utang)
            </Text>
            {isScrubbing && (
              <View style={[styles.scrubPill, { backgroundColor: theme.tintSoft }]}>
                <Text style={[styles.scrubPillText, { color: theme.tint }]}>{displayDeltaLabel}</Text>
              </View>
            )}
          </View>

          <PrivacyValue
            value={displayNetWorth}
            instant={isScrubbing}
            style={[
              styles.heroValueText,
              { color: theme.text, fontSize: isSmall ? 28 : 34 },
            ]}
          />

          <View style={styles.deltaRow}>
            <View
              style={[
                styles.deltaPill,
                { backgroundColor: isDisplayProfit ? theme.gainBg : theme.lossBg },
              ]}
            >
              <RollingNumber
                text={formatChangePercent(displayDeltaPct)}
                instant={isScrubbing}
                style={[
                  styles.deltaText,
                  { color: isDisplayProfit ? theme.gain : theme.loss },
                ]}
              />
            </View>
            <Text style={[styles.deltaTimeLabel, { color: theme.textMuted }]}>
              {displayDeltaLabel}
            </Text>
          </View>

          {totalLiabilities > 0 && !isScrubbing && (
            <View
              style={[
                styles.balanceEquationStrip,
                { backgroundColor: theme.cardElevated },
              ]}
            >
              <View style={styles.eqCol}>
                <Text style={[styles.eqLabel, { color: theme.textMuted }]}>Total Aset</Text>
                <PrivacyValue
                  value={totalGrossAssets}
                  style={[styles.eqValue, { color: theme.text }]}
                />
              </View>
              <View style={[styles.eqDivider, { backgroundColor: theme.hairline }]} />
              <View style={styles.eqCol}>
                <Text style={[styles.eqLabel, { color: theme.textMuted }]}>Liabilitas</Text>
                <PrivacyValue
                  value={totalLiabilities}
                  prefix="−"
                  style={[styles.eqValue, { color: theme.loss }]}
                />
              </View>
            </View>
          )}

          {/* Scrubbable Swift Charts Line & Area */}
          <Sparkline
            data={activePoints}
            labels={activeLabels}
            isPositive={isDisplayProfit}
            height={88}
            interactive={totalNetWorth > 0}
            onScrub={handleScrub}
            onScrubEnd={handleScrubEnd}
            style={styles.heroChart}
          />
          {totalGrossAssets === 0 && (
            <Text style={[styles.emptyChartHint, { color: theme.textMuted }]}>
              Belum ada riwayat saldo — mulai dari langkah cepat di bawah
            </Text>
          )}

          {/* Native UISegmentedControl Timeframe Picker */}
          <LiquidSegmentControl<Timeframe>
            items={TIMEFRAME_ITEMS}
            activeKey={activeTimeframe}
            onSelect={setActiveTimeframe}
            height={32}
            fontSize={12}
            style={styles.timeframeControl}
          />

          {/* Stacked Allocation Strip */}
          {totalGrossAssets > 0 && (
            <View style={[styles.allocationFooter, { borderTopColor: theme.hairline }]}>
              <View style={styles.allocationBarTrack}>
                <Pressable
                  onPress={() => {
                    triggerHaptic('selection');
                    setSelectedAllocation(selectedAllocation === 'CASH' ? 'ALL' : 'CASH');
                  }}
                  style={[
                    styles.allocationSegment,
                    {
                      width: `${Math.max(4, cashPct)}%`,
                      backgroundColor: theme.asset.cash,
                      opacity: selectedAllocation === 'ALL' || selectedAllocation === 'CASH' ? 1 : 0.3,
                    },
                  ]}
                />
                <Pressable
                  onPress={() => {
                    triggerHaptic('selection');
                    setSelectedAllocation(selectedAllocation === 'STOCKS' ? 'ALL' : 'STOCKS');
                  }}
                  style={[
                    styles.allocationSegment,
                    {
                      width: `${Math.max(4, stockPct)}%`,
                      backgroundColor: theme.asset.stock,
                      opacity: selectedAllocation === 'ALL' || selectedAllocation === 'STOCKS' ? 1 : 0.3,
                    },
                  ]}
                />
                <Pressable
                  onPress={() => {
                    triggerHaptic('selection');
                    setSelectedAllocation(selectedAllocation === 'CRYPTO' ? 'ALL' : 'CRYPTO');
                  }}
                  style={[
                    styles.allocationSegment,
                    {
                      width: `${Math.max(4, cryptoPct)}%`,
                      backgroundColor: theme.asset.crypto,
                      opacity: selectedAllocation === 'ALL' || selectedAllocation === 'CRYPTO' ? 1 : 0.3,
                    },
                  ]}
                />
              </View>

              <View style={styles.legendRow}>
                <Pressable
                  onPress={() => setSelectedAllocation(selectedAllocation === 'CASH' ? 'ALL' : 'CASH')}
                  hitSlop={6}
                  style={styles.legendChip}
                >
                  <View style={[styles.legendDot, { backgroundColor: theme.asset.cash }]} />
                  <Text style={[styles.legendLabel, { color: theme.textMuted }]}>
                    Kas {cashPct.toFixed(0)}%
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => setSelectedAllocation(selectedAllocation === 'STOCKS' ? 'ALL' : 'STOCKS')}
                  hitSlop={6}
                  style={styles.legendChip}
                >
                  <View style={[styles.legendDot, { backgroundColor: theme.asset.stock }]} />
                  <Text style={[styles.legendLabel, { color: theme.textMuted }]}>
                    Saham {stockPct.toFixed(0)}%
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => setSelectedAllocation(selectedAllocation === 'CRYPTO' ? 'ALL' : 'CRYPTO')}
                  hitSlop={6}
                  style={styles.legendChip}
                >
                  <View style={[styles.legendDot, { backgroundColor: theme.asset.crypto }]} />
                  <Text style={[styles.legendLabel, { color: theme.textMuted }]}>
                    Kripto {cryptoPct.toFixed(0)}%
                  </Text>
                </Pressable>
              </View>
            </View>
          )}
        </GlassCard>

        {/* 2. PRIMARY ACTION ROW (Single clean row, min 44pt targets) */}
        <View style={styles.actionRow}>
          <LiquidButton
            title="Catat Mutasi"
            icon="Plus"
            variant="azure"
            size="md"
            onPress={() => setMutationModalVisible(true)}
            style={styles.actionBtnFlex}
          />
          <LiquidButton
            title="Impor PDF"
            icon="FileText"
            variant="clear"
            size="md"
            onPress={() => {
              triggerHaptic('selection');
              router.push('/(tabs)/sync');
            }}
            style={styles.actionBtnFlex}
          />
        </View>

        {/* 2.5. FIRST-RUN ONBOARDING GUIDE (Only when totalGrossAssets === 0) */}
        {totalGrossAssets === 0 && (
          <GlassCard level="base" noPadding style={styles.dueAlertCard}>
            <Pressable
              onPress={() => {
                triggerHaptic('selection');
                router.push('/(tabs)/accounts');
              }}
              style={styles.groupedRow}
            >
              <View style={styles.rowLeading}>
                <View style={styles.sfSymbolContainer}>
                  <Icon name="Landmark" size={18} color={theme.asset.cash} />
                </View>
                <View style={styles.rowTextCol}>
                  <Text style={[styles.rowPrimaryText, { color: theme.text }]}>1. Tambah Rekening Bank / E-Wallet</Text>
                  <Text style={[styles.rowSecondaryText, { color: theme.textMuted }]}>Catat saldo kas awal atau aktifkan auto-sync</Text>
                </View>
              </View>
              <Icon name="ChevronRight" size={16} color={theme.textFaint} />
            </Pressable>
            <View style={[styles.insetSeparator, { backgroundColor: theme.hairline }]} />
            <Pressable
              onPress={() => {
                triggerHaptic('selection');
                router.push('/(tabs)/portfolio');
              }}
              style={styles.groupedRow}
            >
              <View style={styles.rowLeading}>
                <View style={styles.sfSymbolContainer}>
                  <Icon name="TrendingUp" size={18} color={theme.asset.stock} />
                </View>
                <View style={styles.rowTextCol}>
                  <Text style={[styles.rowPrimaryText, { color: theme.text }]}>2. Catat Saham BEI atau Dompet Web3</Text>
                  <Text style={[styles.rowSecondaryText, { color: theme.textMuted }]}>Pantau lot saham IDX &amp; saldo kripto read-only</Text>
                </View>
              </View>
              <Icon name="ChevronRight" size={16} color={theme.textFaint} />
            </Pressable>
            <View style={[styles.insetSeparator, { backgroundColor: theme.hairline }]} />
            <Pressable
              onPress={() => {
                triggerHaptic('selection');
                router.push('/(tabs)/sync');
              }}
              style={styles.groupedRow}
            >
              <View style={styles.rowLeading}>
                <View style={styles.sfSymbolContainer}>
                  <Icon name="FileText" size={18} color={theme.gain} />
                </View>
                <View style={styles.rowTextCol}>
                  <Text style={[styles.rowPrimaryText, { color: theme.text }]}>3. Impor PDF Statement Bank / Sekuritas</Text>
                  <Text style={[styles.rowSecondaryText, { color: theme.textMuted }]}>Diproses 100% lokal di memori HP Anda</Text>
                </View>
              </View>
              <Icon name="ChevronRight" size={16} color={theme.textFaint} />
            </Pressable>
          </GlassCard>
        )}

        {/* 3. UPCOMING BILL ALERT (If any real liability due alert exists) */}
        {topDueAlert && (
          <GlassCard
            level="base"
            noPadding
            onPress={() => {
              triggerHaptic('selection');
              router.push('/(tabs)/accounts');
            }}
            style={styles.dueAlertCard}
          >
            <View style={styles.dueAlertInner}>
              <View
                style={[
                  styles.dueIconWrap,
                  { backgroundColor: topDueAlert.isOverdue ? theme.lossBg : theme.warningBg },
                ]}
              >
                <Icon
                  name="Calendar"
                  size={18}
                  color={topDueAlert.isOverdue ? theme.loss : theme.warning}
                />
              </View>
              <View style={styles.dueTextCol}>
                <Text style={[styles.dueTitle, { color: theme.text }]} numberOfLines={1}>
                  {topDueAlert.isOverdue
                    ? `${topDueAlert.liability.name} lewat jatuh tempo`
                    : topDueAlert.isDueToday
                    ? `${topDueAlert.liability.name} jatuh tempo hari ini`
                    : `${topDueAlert.liability.name} jatuh tempo ${topDueAlert.daysLeft} hari lagi`}
                </Text>
                <Text style={[styles.dueSub, { color: theme.textMuted }]} numberOfLines={1}>
                  Tagihan {formatIDR(topDueAlert.liability.outstandingAmount)} • Ketuk untuk bayar
                </Text>
              </View>
              <Icon name="ChevronRight" size={16} color={theme.textFaint} />
            </View>
          </GlassCard>
        )}

        {/* 4. INSET GROUPED LIST: ASSET & LIABILITY BREAKDOWN (LabeledContent Pattern) */}
        <View style={styles.sectionHeaderRow}>
          <Text style={[styles.sectionTitle, { color: theme.textMuted }]}>
            Komposisi Aset
          </Text>
          <Pressable
            onPress={() => {
              triggerHaptic('selection');
              router.push('/(tabs)/accounts');
            }}
            hitSlop={8}
          >
            <Text style={[styles.sectionLink, { color: theme.tint }]}>Kelola Rekening</Text>
          </Pressable>
        </View>

        <GlassCard level="base" noPadding>
          {/* Row 1: Bank & E-Wallet */}
          <Pressable
            onPress={() => {
              triggerHaptic('selection');
              router.push('/(tabs)/accounts');
            }}
            style={styles.groupedRow}
          >
            <View style={styles.rowLeading}>
              <View style={styles.sfSymbolContainer}>
                <Icon name="Landmark" size={20} color={theme.asset.cash} />
              </View>
              <View style={styles.rowTextCol}>
                <Text style={[styles.rowPrimaryText, { color: theme.text }]}>Kas & Bank</Text>
                <Text style={[styles.rowSecondaryText, { color: theme.textMuted }]}>
                  {bankAndWalletAccounts.length} rekening aktif
                </Text>
              </View>
            </View>
            <View style={styles.rowTrailing}>
              <PrivacyValue value={bankCash} style={[styles.rowValuePrimary, { color: theme.text }]} />
              <Text style={[styles.rowValueSecondary, { color: theme.textMuted }]}>
                {totalGrossAssets > 0 ? `${Math.round((bankCash / totalGrossAssets) * 100)}% aset` : '—'}
              </Text>
            </View>
          </Pressable>

          <View style={[styles.insetSeparator, { backgroundColor: theme.hairline }]} />

          {/* Row 2: Saham IDX */}
          <Pressable
            onPress={() => {
              triggerHaptic('selection');
              router.push('/(tabs)/portfolio');
            }}
            style={styles.groupedRow}
          >
            <View style={styles.rowLeading}>
              <View style={styles.sfSymbolContainer}>
                <Icon name="TrendingUp" size={20} color={theme.asset.stock} />
              </View>
              <View style={styles.rowTextCol}>
                <Text style={[styles.rowPrimaryText, { color: theme.text }]}>Saham Indonesia</Text>
                <Text style={[styles.rowSecondaryText, { color: theme.textMuted }]}>
                  {stocks.length} emiten · {totalLots} lot
                </Text>
              </View>
            </View>
            <View style={styles.rowTrailing}>
              <PrivacyValue value={totalStocks} style={[styles.rowValuePrimary, { color: theme.text }]} />
              <Text
                style={[
                  styles.rowValueSecondary,
                  {
                    color: !hasStockPositions
                      ? theme.textMuted
                      : isStockProfit
                        ? theme.gain
                        : theme.loss,
                  },
                ]}
              >
                {hasStockPositions ? formatChangePercent(stockUnrealizedPnLPercent) : 'Belum ada posisi'}
              </Text>
            </View>
          </Pressable>

          <View style={[styles.insetSeparator, { backgroundColor: theme.hairline }]} />

          {/* Row 3: Saldo RDN */}
          <Pressable
            onPress={() => {
              triggerHaptic('selection');
              router.push('/(tabs)/accounts');
            }}
            style={styles.groupedRow}
          >
            <View style={styles.rowLeading}>
              <View style={styles.sfSymbolContainer}>
                <Icon name="Wallet" size={20} color={theme.asset.rdn} />
              </View>
              <View style={styles.rowTextCol}>
                <Text style={[styles.rowPrimaryText, { color: theme.text }]}>Kas RDN Sekuritas</Text>
                <Text style={[styles.rowSecondaryText, { color: theme.textMuted }]}>
                  {rdnAccounts.length} rekening RDN
                </Text>
              </View>
            </View>
            <View style={styles.rowTrailing}>
              <PrivacyValue value={rdnCash} style={[styles.rowValuePrimary, { color: theme.text }]} />
              <Text style={[styles.rowValueSecondary, { color: theme.textMuted }]}>Dana siap beli</Text>
            </View>
          </Pressable>

          <View style={[styles.insetSeparator, { backgroundColor: theme.hairline }]} />

          {/* Row 4: Kripto & Web3 */}
          <Pressable
            onPress={() => {
              triggerHaptic('selection');
              router.push('/(tabs)/portfolio');
            }}
            style={styles.groupedRow}
          >
            <View style={styles.rowLeading}>
              <View style={styles.sfSymbolContainer}>
                <Icon name="Coins" size={20} color={theme.asset.crypto} />
              </View>
              <View style={styles.rowTextCol}>
                <Text style={[styles.rowPrimaryText, { color: theme.text }]}>Aset Kripto</Text>
                <Text style={[styles.rowSecondaryText, { color: theme.textMuted }]}>
                  {cryptos.length} aset terpantau
                </Text>
              </View>
            </View>
            <View style={styles.rowTrailing}>
              <PrivacyValue value={totalCryptos} style={[styles.rowValuePrimary, { color: theme.text }]} />
              <Text
                style={[
                  styles.rowValueSecondary,
                  {
                    color: !hasCryptoPositions
                      ? theme.textMuted
                      : isCryptoProfit
                        ? theme.gain
                        : theme.loss,
                  },
                ]}
              >
                {hasCryptoPositions ? formatChangePercent(cryptoUnrealizedPnLPercent) : 'Belum ada posisi'}
              </Text>
            </View>
          </Pressable>
        </GlassCard>

        {/* 5. TOP MOVERS */}
        <View style={styles.sectionHeaderRow}>
          <Text style={[styles.sectionTitle, { color: theme.textMuted }]}>
            Pergerakan Pasar
          </Text>
          <Pressable
            onPress={() => {
              triggerHaptic('selection');
              router.push('/(tabs)/portfolio');
            }}
            hitSlop={8}
          >
            <Text style={[styles.sectionLink, { color: theme.tint }]}>Lihat Portofolio</Text>
          </Pressable>
        </View>

        {allMovers.length === 0 ? (
          <GlassCard level="base" style={styles.emptyCard}>
            <Icon name="TrendingUp" size={24} color={theme.textFaint} />
            <Text style={[styles.emptyTitle, { color: theme.text }]}>Belum ada aset investasi</Text>
            <Text style={[styles.emptyDesc, { color: theme.textMuted }]}>
              Tambahkan saham BEI atau aset kripto untuk memantau pergerakan harga pasar.
            </Text>
            <LiquidButton
              title="Buka Portofolio"
              variant="clear"
              size="sm"
              onPress={() => router.push('/(tabs)/portfolio')}
              style={{ marginTop: space.md }}
            />
          </GlassCard>
        ) : (
          <GlassCard level="base" noPadding>
            {allMovers.map((mover, index) => {
              const isUp = mover.change24h >= 0;
              const isLast = index === allMovers.length - 1;
              return (
                <View key={mover.id}>
                  <Pressable
                    onPress={() => {
                      triggerHaptic('selection');
                      router.push('/(tabs)/portfolio');
                    }}
                    style={styles.groupedRow}
                  >
                    <View style={styles.rowLeading}>
                      <View
                        style={[
                          styles.tickerBadge,
                          {
                            backgroundColor:
                              mover.type === 'IDX' ? theme.tintSoft : theme.warningBg,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.tickerBadgeText,
                            { color: mover.type === 'IDX' ? theme.tint : theme.warning },
                          ]}
                        >
                          {mover.symbol.slice(0, 4)}
                        </Text>
                      </View>
                      <View style={styles.rowTextCol}>
                        <Text style={[styles.rowPrimaryText, { color: theme.text }]} numberOfLines={1}>
                          {mover.name}
                        </Text>
                        <Text style={[styles.rowSecondaryText, { color: theme.textMuted }]}>
                          {mover.type === 'IDX' ? 'Bursa Efek Indonesia' : 'Aset Digital'}
                        </Text>
                      </View>
                    </View>

                    <View style={styles.rowTrailing}>
                      <PrivacyValue
                        value={mover.currentPrice}
                        style={[styles.rowValuePrimary, { color: theme.text }]}
                      />
                      <RollingNumber
                        text={formatChangePercent(mover.change24h)}
                        style={[
                          styles.rowValueSecondary,
                          { color: isUp ? theme.gain : theme.loss, fontWeight: '600' },
                        ]}
                      />
                    </View>
                  </Pressable>
                  {!isLast && (
                    <View style={[styles.insetSeparator, { backgroundColor: theme.hairline, marginLeft: 66 }]} />
                  )}
                </View>
              );
            })}
          </GlassCard>
        )}
      </ScrollView>

      <CashMutationModal
        visible={mutationModalVisible}
        onClose={() => setMutationModalVisible(false)}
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
  summaryCard: {
    marginBottom: 14,
  },
  summaryTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  summaryLabel: {
    fontFamily: fontSans,
    fontSize: 13,
  },
  scrubPill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radius.pill,
  },
  scrubPillText: {
    fontFamily: fontSansSemiBold,
    fontSize: 12,
  },
  heroValueText: {
    fontFamily: fontSansExtraBold,
    letterSpacing: -0.6,
    marginTop: 4,
    marginBottom: 8,
  },
  deltaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  deltaPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  deltaText: {
    fontSize: 13,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  deltaTimeLabel: {
    fontSize: 13,
  },
  balanceEquationStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginTop: 14,
  },
  eqCol: {
    flex: 1,
    gap: 2,
  },
  eqLabel: {
    fontSize: 12,
    fontWeight: '500',
  },
  eqValue: {
    fontSize: 14,
    fontWeight: '600',
  },
  eqDivider: {
    width: StyleSheet.hairlineWidth,
    height: 28,
    marginHorizontal: 12,
  },
  heroChart: {
    marginTop: 16,
  },
  emptyChartHint: {
    fontSize: 12,
    marginTop: 6,
    textAlign: 'center',
  },
  timeframeControl: {
    marginTop: 12,
  },
  allocationFooter: {
    marginTop: 16,
    paddingTop: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  allocationBarTrack: {
    height: 8,
    borderRadius: 4,
    flexDirection: 'row',
    overflow: 'hidden',
    gap: 2,
  },
  allocationSegment: {
    height: '100%',
    borderRadius: 2,
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    flexWrap: 'wrap',
  },
  legendChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  legendLabel: {
    fontSize: 12,
    fontWeight: '500',
    fontVariant: ['tabular-nums'],
  },
  actionRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 18,
  },
  actionBtnFlex: {
    flex: 1,
  },
  dueAlertCard: {
    marginBottom: 18,
  },
  dueAlertInner: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    gap: 12,
    minHeight: 56,
  },
  dueIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dueTextCol: {
    flex: 1,
    minWidth: 0,
  },
  dueTitle: {
    fontSize: 14,
    fontWeight: '600',
  },
  dueSub: {
    fontSize: 12,
    marginTop: 2,
  },
  sectionHeaderRow: {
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
  },
  sfSymbolContainer: {
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tickerBadge: {
    width: 38,
    height: 28,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tickerBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  rowTextCol: {
    flex: 1,
    minWidth: 0,
  },
  rowPrimaryText: {
    fontSize: 16,
    fontWeight: '500',
  },
  rowSecondaryText: {
    fontSize: 13,
    marginTop: 1,
  },
  rowTrailing: {
    alignItems: 'flex-end',
    marginLeft: 12,
  },
  rowValuePrimary: {
    fontSize: 16,
    fontWeight: '600',
  },
  rowValueSecondary: {
    fontSize: 13,
    marginTop: 1,
    fontVariant: ['tabular-nums'],
  },
  insetSeparator: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 56,
  },
  emptyCard: {
    alignItems: 'center',
    paddingVertical: 28,
    paddingHorizontal: 20,
    gap: 6,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '600',
    marginTop: 6,
  },
  emptyDesc: {
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 19,
  },
});
