import React, { useState, useCallback, useMemo, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  RefreshControl,
  TextInput,
  useWindowDimensions,
  Platform,
  Alert,
} from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Icon } from '../../src/components/common/icon';
import { HeaderBar } from '../../src/components/layout/header-bar';
import { GlassCard } from '../../src/components/common/glass-card';
import { LiquidButton } from '../../src/components/common/liquid-button';
import { LiquidSegmentControl } from '../../src/components/common/liquid-segment-control';
import { ScreenTransition } from '../../src/components/common/screen-transition';
import { AmbientBackground } from '../../src/components/common/ambient-background';
import { PrivacyValue } from '../../src/components/common/privacy-value';
import { StockModal } from '../../src/components/modals/stock-modal';
import { CryptoModal } from '../../src/components/modals/crypto-modal';
import { CryptoWalletModal } from '../../src/components/modals/crypto-wallet-modal';
import { CryptoWalletService } from '../../src/services/crypto-wallet-service';
import { useWealth } from '../../src/store/wealth-context';
import { formatPercent, formatIDR } from '../../src/utils/format';
import { triggerHaptic } from '../../src/utils/haptics';
import { StockAsset, CryptoAsset } from '../../src/types';
import { space, radius, font, fontDisplay, fontSansExtraBold, fontMono, useTheme } from '../../src/theme/tokens';

type AssetFilter = 'ALL' | 'STOCKS' | 'CRYPTO';
type SortMode = 'VALUE' | 'PNL' | 'NAME';

export default function PortfolioScreen() {
  const { width } = useWindowDimensions();
  const isSmall = width < 375;
  const theme = useTheme();

  const {
    stocks,
    cryptos,
    cryptoWallets,
    totalStocks,
    totalCryptos,
    totalInvestments,
    totalUnrealizedPnL,
    totalUnrealizedPnLPercent,
    isRefreshing,
    refreshMarketPrices,
    syncCryptoWallet,
    deleteCryptoWallet,
  } = useWealth();

  const [activeFilter, setActiveFilter] = useState<AssetFilter>('ALL');
  const [perfFilter, setPerfFilter] = useState<'ALL' | 'GAIN' | 'LOSS'>('ALL');
  const [sortMode, setSortMode] = useState<SortMode>('VALUE');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedAssetId, setExpandedAssetId] = useState<string | null>(null);

  const [stockModalVisible, setStockModalVisible] = useState(false);
  const [selectedStock, setSelectedStock] = useState<StockAsset | null>(null);

  const [cryptoModalVisible, setCryptoModalVisible] = useState(false);
  const [selectedCrypto, setSelectedCrypto] = useState<CryptoAsset | null>(null);

  const [walletModalVisible, setWalletModalVisible] = useState(false);
  const [syncingWalletId, setSyncingWalletId] = useState<string | null>(null);

  const isOverallProfit = totalUnrealizedPnL >= 0;

  const stocksRatio = totalInvestments > 0 ? ((totalStocks / totalInvestments) * 100).toFixed(0) : '0';
  const cryptoRatio = totalInvestments > 0 ? ((totalCryptos / totalInvestments) * 100).toFixed(0) : '0';

  const lastMarketRefreshRef = useRef<number>(0);
  useFocusEffect(
    useCallback(() => {
      const now = Date.now();
      if (now - lastMarketRefreshRef.current > 90_000 && (stocks.length > 0 || cryptos.length > 0)) {
        lastMarketRefreshRef.current = now;
        refreshMarketPrices(true);
      }
    }, [stocks.length, cryptos.length, refreshMarketPrices])
  );

  const sortedStocks = useMemo(() => {
    return [...stocks].sort((a, b) => {
      const valA = (Number(a.lots) || 0) * 100 * (Number(a.currentPrice) || 0);
      const valB = (Number(b.lots) || 0) * 100 * (Number(b.currentPrice) || 0);
      const costA = (Number(a.lots) || 0) * 100 * (Number(a.avgBuyPrice) || 0);
      const costB = (Number(b.lots) || 0) * 100 * (Number(b.avgBuyPrice) || 0);
      const pnlA = costA > 0 ? (valA - costA) / costA : 0;
      const pnlB = costB > 0 ? (valB - costB) / costB : 0;

      if (sortMode === 'VALUE') return valB - valA;
      if (sortMode === 'PNL') return pnlB - pnlA;
      return a.ticker.localeCompare(b.ticker);
    });
  }, [stocks, sortMode]);

  const displayedStocks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sortedStocks.filter((s) => {
      if (q && !s.ticker.toLowerCase().includes(q) && !s.name.toLowerCase().includes(q)) {
        return false;
      }
      if (perfFilter !== 'ALL') {
        const val = (Number(s.lots) || 0) * 100 * (Number(s.currentPrice) || 0);
        const cost = (Number(s.lots) || 0) * 100 * (Number(s.avgBuyPrice) || 0);
        const isGain = val >= cost;
        if (perfFilter === 'GAIN' && !isGain) return false;
        if (perfFilter === 'LOSS' && isGain) return false;
      }
      return true;
    });
  }, [sortedStocks, searchQuery, perfFilter]);

  const sortedCryptos = useMemo(() => {
    return [...cryptos].sort((a, b) => {
      const valA = (Number(a.holdings) || 0) * (Number(a.currentPriceIdr) || 0);
      const valB = (Number(b.holdings) || 0) * (Number(b.currentPriceIdr) || 0);
      const costA = (Number(a.holdings) || 0) * (Number(a.avgBuyPriceIdr) || 0);
      const costB = (Number(b.holdings) || 0) * (Number(b.avgBuyPriceIdr) || 0);
      const pnlA = costA > 0 ? (valA - costA) / costA : 0;
      const pnlB = costB > 0 ? (valB - costB) / costB : 0;

      if (sortMode === 'VALUE') return valB - valA;
      if (sortMode === 'PNL') return pnlB - pnlA;
      return a.symbol.localeCompare(b.symbol);
    });
  }, [cryptos, sortMode]);

  const displayedCryptos = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sortedCryptos.filter((c) => {
      if (q && !c.name.toLowerCase().includes(q) && !c.symbol.toLowerCase().includes(q)) {
        return false;
      }
      if (perfFilter !== 'ALL') {
        const val = (Number(c.holdings) || 0) * (Number(c.currentPriceIdr) || 0);
        const cost = (Number(c.holdings) || 0) * (Number(c.avgBuyPriceIdr) || 0);
        const isGain = val >= cost;
        if (perfFilter === 'GAIN' && !isGain) return false;
        if (perfFilter === 'LOSS' && isGain) return false;
      }
      return true;
    });
  }, [sortedCryptos, searchQuery, perfFilter]);

  const toggleSort = () => {
    triggerHaptic('selection');
    if (sortMode === 'VALUE') setSortMode('PNL');
    else if (sortMode === 'PNL') setSortMode('NAME');
    else setSortMode('VALUE');
  };

  const toggleExpand = (id: string) => {
    triggerHaptic('light');
    setExpandedAssetId(expandedAssetId === id ? null : id);
  };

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
        <View style={styles.titleRow}>
          <Text style={[styles.largeTitle, { color: theme.text }]}>Portofolio</Text>
          <LiquidButton
            title="Tambah"
            icon="Plus"
            variant="azure"
            size="sm"
            onPress={() => {
              if (activeFilter === 'CRYPTO') {
                setSelectedCrypto(null);
                setCryptoModalVisible(true);
              } else {
                setSelectedStock(null);
                setStockModalVisible(true);
              }
            }}
          />
        </View>

        {/* 1. UISegmentedControl FILTER */}
        <LiquidSegmentControl<AssetFilter>
          items={[
            { key: 'ALL', label: 'Semua' },
            { key: 'STOCKS', label: 'Saham' },
            { key: 'CRYPTO', label: 'Kripto' },
          ]}
          activeKey={activeFilter}
          onSelect={setActiveFilter}
          height={34}
          fontSize={13}
          style={styles.segmentControl}
        />

        {/* 2. PORTFOLIO SUMMARY CARD (Solid Grouped Surface, Real Computed Numbers Only) */}
        <GlassCard level="base" style={styles.summaryCard}>
          <Text style={[styles.summaryEyebrow, { color: theme.textMuted }]}>
            Total Nilai Investasi
          </Text>
          <PrivacyValue
            value={totalInvestments}
            style={[styles.summaryAmount, { color: theme.text, fontSize: isSmall ? 26 : 32 }]}
          />

          <View style={styles.pnlRow}>
            <View
              style={[
                styles.deltaPill,
                { backgroundColor: isOverallProfit ? theme.gainBg : theme.lossBg },
              ]}
            >
              <Text
                style={[
                  styles.deltaText,
                  { color: isOverallProfit ? theme.gain : theme.loss },
                ]}
              >
                {isOverallProfit ? '▲ +' : '▼ −'}
                {formatIDR(Math.abs(totalUnrealizedPnL))} ({formatPercent(totalUnrealizedPnLPercent)})
              </Text>
            </View>
            <Text style={[styles.pnlLabel, { color: theme.textMuted }]}>Total imbal hasil</Text>
          </View>

          {totalInvestments > 0 && (
            <View style={[styles.spreadWrap, { borderTopColor: theme.hairline }]}>
              <View style={styles.spreadTrack}>
                {totalStocks > 0 && (
                  <View
                    style={[
                      styles.spreadBar,
                      { width: `${Math.max(4, Number(stocksRatio))}%`, backgroundColor: theme.asset.stock },
                    ]}
                  />
                )}
                {totalCryptos > 0 && (
                  <View
                    style={[
                      styles.spreadBar,
                      { width: `${Math.max(4, Number(cryptoRatio))}%`, backgroundColor: theme.asset.crypto },
                    ]}
                  />
                )}
              </View>
              <View style={styles.spreadLegendRow}>
                <Text style={[styles.spreadLegend, { color: theme.textMuted }]}>
                  Saham {stocksRatio}% ({formatIDR(totalStocks)})
                </Text>
                <Text style={[styles.spreadLegend, { color: theme.textMuted }]}>
                  Kripto {cryptoRatio}% ({formatIDR(totalCryptos)})
                </Text>
              </View>
            </View>
          )}
        </GlassCard>

        {/* 3. iOS SEARCH & SORT CONTROLS */}
        <View style={styles.searchSortRow}>
          <View style={[styles.searchBar, { backgroundColor: theme.segBg }]}>
            <Icon name="Search" size={16} color={theme.textMuted} />
            <TextInput
              style={[styles.searchInput, { color: theme.text }]}
              placeholder="Cari emiten atau aset..."
              placeholderTextColor={theme.textMuted}
              value={searchQuery}
              onChangeText={setSearchQuery}
              autoCapitalize="characters"
            />
            {searchQuery.length > 0 && (
              <Pressable onPress={() => setSearchQuery('')} hitSlop={8}>
                <Icon name="X" size={15} color={theme.textMuted} />
              </Pressable>
            )}
          </View>

          <Pressable
            onPress={toggleSort}
            style={[styles.sortPill, { backgroundColor: theme.segBg }]}
            hitSlop={6}
          >
            <Icon name="Sliders" size={14} color={theme.tint} />
            <Text style={[styles.sortPillText, { color: theme.tint }]}>
              {sortMode === 'VALUE' ? 'Nilai' : sortMode === 'PNL' ? 'Imbal Hasil' : 'Nama'}
            </Text>
          </Pressable>
        </View>

        <View style={styles.perfFilterRow}>
          {(['ALL', 'GAIN', 'LOSS'] as const).map((mode) => {
            const active = perfFilter === mode;
            const label = mode === 'ALL' ? 'Semua' : mode === 'GAIN' ? 'Untung' : 'Rugi';
            return (
              <Pressable
                key={mode}
                onPress={() => {
                  triggerHaptic('selection');
                  setPerfFilter(mode);
                }}
                style={[
                  styles.perfChip,
                  { backgroundColor: active ? theme.tintSoft : theme.card },
                ]}
              >
                <Text
                  style={[
                    styles.perfChipText,
                    { color: active ? theme.tint : theme.textMuted, fontWeight: active ? '600' : '500' },
                  ]}
                >
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* 4. IDX STOCKS LIST */}
        {(activeFilter === 'ALL' || activeFilter === 'STOCKS') && (
          <View style={styles.sectionBlock}>
            <View style={styles.sectionHeader}>
              <Text style={[styles.sectionTitle, { color: theme.textMuted }]}>
                Saham Indonesia (IDX)
              </Text>
              <PrivacyValue value={totalStocks} style={[styles.sectionValue, { color: theme.textMuted }]} />
            </View>

            {displayedStocks.length === 0 ? (
              <GlassCard level="base" style={styles.emptyCard}>
                <Text style={[styles.emptyDesc, { color: theme.textMuted }]}>
                  {stocks.length === 0
                    ? 'Belum ada saham terdaftar. Tambahkan manual atau impor dari SoA broker.'
                    : 'Tidak ada saham yang cocok dengan pencarian.'}
                </Text>
                {stocks.length === 0 && (
                  <LiquidButton
                    title="Tambah Saham"
                    variant="clear"
                    size="sm"
                    onPress={() => {
                      setSelectedStock(null);
                      setStockModalVisible(true);
                    }}
                    style={{ marginTop: space.sm }}
                  />
                )}
              </GlassCard>
            ) : (
              <GlassCard level="base" noPadding>
                {displayedStocks.map((stock, index) => {
                  const isExpanded = expandedAssetId === stock.id;
                  const isLast = index === displayedStocks.length - 1;
                  const totalValue = (Number(stock.lots) || 0) * 100 * (Number(stock.currentPrice) || 0);
                  const totalCost = (Number(stock.lots) || 0) * 100 * (Number(stock.avgBuyPrice) || 0);
                  const pnlRp = totalValue - totalCost;
                  const pnlPct = totalCost > 0 ? pnlRp / totalCost : 0;
                  const isUp = pnlPct >= 0;
                  const cleanTicker = stock.ticker.replace('.JK', '');

                  return (
                    <View key={stock.id}>
                      <Pressable
                        onPress={() => toggleExpand(stock.id)}
                        onLongPress={() => {
                          triggerHaptic('medium');
                          setSelectedStock(stock);
                          setStockModalVisible(true);
                        }}
                        style={styles.assetRow}
                      >
                        <View style={styles.assetLeft}>
                          <View style={[styles.tickerPill, { backgroundColor: theme.tintSoft }]}>
                            <Text style={[styles.tickerPillText, { color: theme.tint }]}>
                              {cleanTicker}
                            </Text>
                          </View>
                          <View style={{ flex: 1, minWidth: 0 }}>
                            <Text style={[styles.assetName, { color: theme.text }]} numberOfLines={1}>
                              {stock.name}
                            </Text>
                            <Text style={[styles.assetUnit, { color: theme.textMuted }]}>
                              {stock.lots} lot · {(stock.lots * 100).toLocaleString('id-ID')} lbr
                            </Text>
                          </View>
                        </View>

                        <View style={styles.assetRight}>
                          <PrivacyValue
                            value={totalValue}
                            style={[styles.assetValue, { color: theme.text }]}
                          />
                          <Text
                            style={[
                              styles.assetPnl,
                              { color: isUp ? theme.gain : theme.loss },
                            ]}
                          >
                            {isUp ? '▲ +' : '▼ −'}
                            {formatIDR(Math.abs(pnlRp))} ({formatPercent(pnlPct)})
                          </Text>
                        </View>
                      </Pressable>

                      {isExpanded && (
                        <View style={[styles.expandedBox, { backgroundColor: theme.cardElevated }]}>
                          <View style={styles.expandedGrid}>
                            <View style={styles.expandedCell}>
                              <Text style={[styles.metricLabel, { color: theme.textMuted }]}>Harga Rata-rata</Text>
                              <Text style={[styles.metricVal, { color: theme.text }]}>{formatIDR(stock.avgBuyPrice)}</Text>
                            </View>
                            <View style={styles.expandedCell}>
                              <Text style={[styles.metricLabel, { color: theme.textMuted }]}>Harga Pasar</Text>
                              <Text style={[styles.metricVal, { color: theme.text }]}>{formatIDR(stock.currentPrice)}</Text>
                            </View>
                            <View style={styles.expandedCell}>
                              <Text style={[styles.metricLabel, { color: theme.textMuted }]}>Modal</Text>
                              <PrivacyValue value={totalCost} style={[styles.metricVal, { color: theme.text }]} />
                            </View>
                          </View>

                          <LiquidButton
                            title="Ubah Posisi Saham"
                            icon="Edit2"
                            variant="clear"
                            size="sm"
                            onPress={() => {
                              setSelectedStock(stock);
                              setStockModalVisible(true);
                            }}
                            style={{ alignSelf: 'flex-start', marginTop: 10 }}
                          />
                        </View>
                      )}

                      {!isLast && <View style={[styles.separator, { backgroundColor: theme.hairline }]} />}
                    </View>
                  );
                })}
              </GlassCard>
            )}
          </View>
        )}

        {/* 5. WEB3 WALLETS & CRYPTO */}
        {(activeFilter === 'ALL' || activeFilter === 'CRYPTO') && (
          <View style={styles.sectionBlock}>
            <View style={styles.sectionHeader}>
              <Text style={[styles.sectionTitle, { color: theme.textMuted }]}>
                Dompet Web3 ({cryptoWallets.length})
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

            {cryptoWallets.length > 0 && (
              <GlassCard level="base" noPadding style={{ marginBottom: 16 }}>
                {cryptoWallets.map((wallet, index) => {
                  const isLast = index === cryptoWallets.length - 1;
                  const isThisSyncing = syncingWalletId === wallet.id;
                  return (
                    <View key={wallet.id}>
                      <View style={styles.assetRow}>
                        <View style={styles.assetLeft}>
                          <View style={[styles.tickerPill, { backgroundColor: theme.warningBg }]}>
                            <Text style={[styles.tickerPillText, { color: theme.warning }]}>
                              {wallet.networkType}
                            </Text>
                          </View>
                          <View style={{ flex: 1, minWidth: 0 }}>
                            <Text style={[styles.assetName, { color: theme.text }]} numberOfLines={1}>
                              {wallet.name}
                            </Text>
                            <Text style={[styles.assetUnit, { color: theme.textMuted }]}>
                              <Text style={styles.monoText}>{CryptoWalletService.truncateAddress(wallet.address, 6, 4)}</Text> · {wallet.tokens.length} token
                            </Text>
                          </View>
                        </View>

                        <View style={styles.assetRight}>
                          <PrivacyValue
                            value={wallet.balanceIdr}
                            style={[styles.assetValue, { color: theme.text }]}
                          />
                          <View style={styles.walletBtnRow}>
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
                            >
                              <Text style={[styles.walletActionText, { color: theme.tint }]}>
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
                            >
                              <Text style={[styles.walletActionText, { color: theme.loss }]}>Hapus</Text>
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

            <View style={styles.sectionHeader}>
              <Text style={[styles.sectionTitle, { color: theme.textMuted }]}>
                Aset Kripto
              </Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <PrivacyValue value={totalCryptos} style={[styles.sectionValue, { color: theme.textMuted }]} />
                <Pressable
                  onPress={() => {
                    setSelectedCrypto(null);
                    setCryptoModalVisible(true);
                  }}
                  hitSlop={8}
                >
                  <Text style={[styles.sectionLink, { color: theme.tint }]}>+ Tambah</Text>
                </Pressable>
              </View>
            </View>

            {displayedCryptos.length === 0 ? (
              <GlassCard level="base" style={styles.emptyCard}>
                <Text style={[styles.emptyDesc, { color: theme.textMuted }]}>
                  {cryptos.length === 0
                    ? 'Belum ada aset kripto tercatat.'
                    : 'Tidak ada aset kripto yang cocok.'}
                </Text>
              </GlassCard>
            ) : (
              <GlassCard level="base" noPadding>
                {displayedCryptos.map((crypto, index) => {
                  const isExpanded = expandedAssetId === crypto.id;
                  const isLast = index === displayedCryptos.length - 1;
                  const totalValue = (Number(crypto.holdings) || 0) * (Number(crypto.currentPriceIdr) || 0);
                  const totalCost = (Number(crypto.holdings) || 0) * (Number(crypto.avgBuyPriceIdr) || 0);
                  const pnlRp = totalValue - totalCost;
                  const pnlPct = totalCost > 0 ? pnlRp / totalCost : 0;
                  const isUp = pnlPct >= 0;

                  return (
                    <View key={crypto.id}>
                      <Pressable
                        onPress={() => toggleExpand(crypto.id)}
                        onLongPress={() => {
                          triggerHaptic('medium');
                          setSelectedCrypto(crypto);
                          setCryptoModalVisible(true);
                        }}
                        style={styles.assetRow}
                      >
                        <View style={styles.assetLeft}>
                          <View style={[styles.tickerPill, { backgroundColor: theme.warningBg }]}>
                            <Text style={[styles.tickerPillText, { color: theme.warning }]}>
                              {crypto.symbol}
                            </Text>
                          </View>
                          <View style={{ flex: 1, minWidth: 0 }}>
                            <Text style={[styles.assetName, { color: theme.text }]} numberOfLines={1}>
                              {crypto.name}
                            </Text>
                            <Text style={[styles.assetUnit, styles.monoText, { color: theme.textMuted }]}>
                              {crypto.holdings} {crypto.symbol}
                            </Text>
                          </View>
                        </View>

                        <View style={styles.assetRight}>
                          <PrivacyValue
                            value={totalValue}
                            style={[styles.assetValue, styles.monoText, { color: theme.text }]}
                          />
                          <Text
                            style={[
                              styles.assetPnl,
                              styles.monoText,
                              { color: isUp ? theme.gain : theme.loss },
                            ]}
                          >
                            {isUp ? '▲ +' : '▼ −'}
                            {formatIDR(Math.abs(pnlRp))} ({formatPercent(pnlPct)})
                          </Text>
                        </View>
                      </Pressable>

                      {isExpanded && (
                        <View style={[styles.expandedBox, { backgroundColor: theme.cardElevated }]}>
                          <View style={styles.expandedGrid}>
                            <View style={styles.expandedCell}>
                              <Text style={[styles.metricLabel, { color: theme.textMuted }]}>Harga Rata-rata</Text>
                              <Text style={[styles.metricVal, styles.monoText, { color: theme.text }]}>{formatIDR(crypto.avgBuyPriceIdr)}</Text>
                            </View>
                            <View style={styles.expandedCell}>
                              <Text style={[styles.metricLabel, { color: theme.textMuted }]}>Harga Pasar</Text>
                              <Text style={[styles.metricVal, styles.monoText, { color: theme.text }]}>{formatIDR(crypto.currentPriceIdr)}</Text>
                            </View>
                            <View style={styles.expandedCell}>
                              <Text style={[styles.metricLabel, { color: theme.textMuted }]}>Modal</Text>
                              <PrivacyValue value={totalCost} style={[styles.metricVal, styles.monoText, { color: theme.text }]} />
                            </View>
                          </View>

                          <LiquidButton
                            title="Ubah Aset Kripto"
                            icon="Edit2"
                            variant="clear"
                            size="sm"
                            onPress={() => {
                              setSelectedCrypto(crypto);
                              setCryptoModalVisible(true);
                            }}
                            style={{ alignSelf: 'flex-start', marginTop: 10 }}
                          />
                        </View>
                      )}

                      {!isLast && <View style={[styles.separator, { backgroundColor: theme.hairline }]} />}
                    </View>
                  );
                })}
              </GlassCard>
            )}
          </View>
        )}
      </ScrollView>

      <StockModal
        visible={stockModalVisible}
        stock={selectedStock}
        onClose={() => {
          setStockModalVisible(false);
          setSelectedStock(null);
        }}
      />

      <CryptoModal
        visible={cryptoModalVisible}
        crypto={selectedCrypto}
        onClose={() => {
          setCryptoModalVisible(false);
          setSelectedCrypto(null);
        }}
      />

      <CryptoWalletModal
        visible={walletModalVisible}
        onClose={() => {
          setWalletModalVisible(false);
        }}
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
  segmentControl: {
    marginBottom: 14,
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
    marginBottom: 8,
  },
  pnlRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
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
  pnlLabel: {
    fontSize: 13,
  },
  spreadWrap: {
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: 8,
  },
  spreadTrack: {
    height: 7,
    borderRadius: 4,
    flexDirection: 'row',
    overflow: 'hidden',
    gap: 2,
  },
  spreadBar: {
    height: '100%',
    borderRadius: 2,
  },
  spreadLegendRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  spreadLegend: {
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  searchSortRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 10,
  },
  searchBar: {
    flex: 1,
    height: 38,
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    paddingVertical: 0,
  },
  sortPill: {
    height: 38,
    borderRadius: 10,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  sortPillText: {
    fontSize: 13,
    fontWeight: '600',
  },
  perfFilterRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 16,
  },
  perfChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radius.pill,
  },
  perfChipText: {
    fontSize: 12,
  },
  sectionBlock: {
    marginBottom: 18,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    paddingHorizontal: 12,
    marginBottom: 8,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '600',
  },
  sectionValue: {
    fontSize: 13,
    fontWeight: '600',
  },
  sectionLink: {
    fontSize: 13,
    fontWeight: '500',
  },
  assetRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 13,
    minHeight: 60,
  },
  assetLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
    minWidth: 0,
    paddingRight: 10,
  },
  tickerPill: {
    minWidth: 48,
    height: 32,
    paddingHorizontal: 8,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tickerPillText: {
    fontSize: 12,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  assetName: {
    fontSize: 15,
    fontWeight: '500',
  },
  assetUnit: {
    fontSize: 13,
    marginTop: 1,
    fontVariant: ['tabular-nums'],
  },
  assetRight: {
    alignItems: 'flex-end',
  },
  assetValue: {
    fontSize: 15,
    fontWeight: '600',
  },
  assetPnl: {
    fontSize: 12,
    fontWeight: '600',
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  walletBtnRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 4,
  },
  walletActionText: {
    fontSize: 12,
    fontWeight: '600',
  },
  expandedBox: {
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  expandedGrid: {
    flexDirection: 'row',
    gap: 12,
  },
  expandedCell: {
    flex: 1,
  },
  metricLabel: {
    fontSize: 11,
    marginBottom: 2,
  },
  metricVal: {
    fontSize: 13,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  monoText: {
    fontFamily: fontMono,
    fontVariant: ['tabular-nums'],
  },
  separator: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 16,
  },
  emptyCard: {
    alignItems: 'center',
    paddingVertical: 22,
    paddingHorizontal: 16,
  },
  emptyDesc: {
    fontSize: 13,
    textAlign: 'center',
  },
});
