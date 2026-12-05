import React, { createContext, useContext, useState, useEffect, useCallback, useMemo, ReactNode } from 'react';
import {
  Account,
  StockAsset,
  CryptoAsset,
  Transaction,
  BrokerExtractionResult,
  BankMutationResult,
  RDNStagingBatch,
  StandardizedRDNRecord,
  IngestionPayload,
  CryptoWallet,
  CryptoNetworkType,
  CurrencyMode,
  AutoSyncNotificationConfig,
  CapturedNotificationLog,
  BankStatementParseResult,
  BankStatementCommitResult,
  Liability,
  LiabilityPaymentResult,
} from '../types';
import { StorageService } from '../services/storage-service';
import { MarketService } from '../services/market-service';
import { CryptoWalletService } from '../services/crypto-wallet-service';
import { NotificationSyncService } from '../services/notification-sync-service';
import { InternalTransferService } from '../services/internal-transfer-service';
import { BankStatementReconciliationService } from '../services/bank-statement-reconciliation-service';
import { AIParserService } from '../services/ai-parser';
import {
  IngestionService,
  LedgerCommitService,
  RDNStagingService,
  CommitResult,
} from '../services/rdn-pipeline';
import { triggerHaptic } from '../utils/haptics';
import { formatIDR } from '../utils/format';

interface WealthContextType {
  // Data State
  accounts: Account[];
  stocks: StockAsset[];
  cryptos: CryptoAsset[];
  liabilities: Liability[];
  transactions: Transaction[];
  privacyMode: boolean;
  isHydrated: boolean;
  isRefreshing: boolean;
  lastUpdated: Date;

  // RDN Pipeline Staging & Jobs
  stagingBatches: RDNStagingBatch[];
  activeStagingBatch: RDNStagingBatch | null;
  setActiveStagingBatch: (batch: RDNStagingBatch | null) => void;
  processRDNIngestion: (payload: IngestionPayload) => Promise<RDNStagingBatch>;
  commitRDNStagingBatch: (batchId: string) => Promise<CommitResult>;
  updateRDNStagingItem: (batchId: string, itemId: string, updates: Partial<StandardizedRDNRecord>) => Promise<void>;
  discardRDNStagingBatch: (batchId: string) => Promise<void>;
  toggleAccountAutoCommit: (accountId: string) => Promise<void>;

  // Computed Financial Metrics
  totalCash: number;
  totalStocks: number;
  totalStockCost: number;
  stockUnrealizedPnL: number;
  stockUnrealizedPnLPercent: number;
  totalCryptos: number;
  totalCryptoCost: number;
  cryptoUnrealizedPnL: number;
  cryptoUnrealizedPnLPercent: number;
  totalGrossAssets: number;
  totalLiabilities: number;
  totalNetWorth: number;
  totalInvestments: number;
  totalInvestmentCost: number;
  totalUnrealizedPnL: number;
  totalUnrealizedPnLPercent: number;
  dailyChangeRp: number;
  dailyChangePercent: number;

  // Actions
  togglePrivacy: () => void;
  refreshMarketPrices: (isSilent?: boolean) => Promise<void>;
  addAccount: (account: Omit<Account, 'id'>) => Promise<void>;
  updateAccountBalance: (id: string, delta: number, description: string, type: 'INCOME' | 'EXPENSE') => Promise<void>;
  deleteTransaction: (id: string) => Promise<void>;
  deleteTransactions: (ids: string[]) => Promise<Transaction[]>;
  restoreTransactions: (txs: Transaction[]) => Promise<void>;
  applyMutationText: (text: string, sourceApp?: string) => Promise<BankMutationResult>;
  confirmBrokerTrades: (result: BrokerExtractionResult, targetRdnId?: string) => Promise<{ success: boolean; message: string }>;
  saveStock: (stock: Omit<StockAsset, 'id'>, id?: string) => Promise<void>;
  deleteStock: (id: string) => Promise<void>;
  saveCrypto: (crypto: Omit<CryptoAsset, 'id'>, id?: string) => Promise<void>;
  deleteCrypto: (id: string) => Promise<void>;

  // Web3 Multi-Chain Wallets
  cryptoWallets: CryptoWallet[];
  isSyncingWallets: boolean;
  addCryptoWallet: (name: string, address: string, networkType?: CryptoNetworkType) => Promise<CryptoWallet>;
  syncCryptoWallet: (walletId: string) => Promise<CryptoWallet>;
  syncAllCryptoWallets: (isSilent?: boolean) => Promise<void>;
  deleteCryptoWallet: (walletId: string) => Promise<void>;

  // Currency Display Mode
  currency: CurrencyMode;
  usdRate: number;
  toggleCurrency: () => void;
  setCurrency: (c: CurrencyMode) => void;

  // Auto-Sync Notification (Pilar 1)
  notificationConfig: AutoSyncNotificationConfig;
  updateNotificationConfig: (config: Partial<AutoSyncNotificationConfig>) => Promise<void>;
  notificationLogs: CapturedNotificationLog[];
  processIncomingNotification: (text: string, app?: string) => Promise<{ success: boolean; result?: BankMutationResult }>;
  clearNotificationLogs: () => Promise<void>;

  // Pilar 3: Bank Statement Import & Reconciliation
  commitBankStatement: (result: BankStatementParseResult, targetAccountId?: string) => Promise<BankStatementCommitResult>;

  // Liabilities & Debt Management (Pilihan 1)
  addLiability: (liability: Omit<Liability, 'id'>) => Promise<Liability>;
  updateLiability: (id: string, updates: Partial<Liability>) => Promise<void>;
  deleteLiability: (id: string) => Promise<void>;
  payLiability: (liabilityId: string, amount: number, fromAccountId: string, notes?: string) => Promise<LiabilityPaymentResult>;

  resetToInitialSeed: () => Promise<void>;
  clearAllData: () => Promise<void>;
  loadDemoData: () => Promise<void>;
}

const WealthContext = createContext<WealthContextType | null>(null);

export const WealthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [stocks, setStocks] = useState<StockAsset[]>([]);
  const [cryptos, setCryptos] = useState<CryptoAsset[]>([]);
  const [liabilities, setLiabilities] = useState<Liability[]>([]);
  const [cryptoWallets, setCryptoWallets] = useState<CryptoWallet[]>([]);
  const [isSyncingWallets, setIsSyncingWallets] = useState<boolean>(false);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [stagingBatches, setStagingBatches] = useState<RDNStagingBatch[]>([]);
  const [activeStagingBatch, setActiveStagingBatch] = useState<RDNStagingBatch | null>(null);
  const [privacyMode, setPrivacyMode] = useState<boolean>(false);
  const [currency, setCurrencyState] = useState<CurrencyMode>('IDR');
  const [usdRate, setUsdRateState] = useState<number>(16250);
  const [notificationConfig, setNotificationConfig] = useState<AutoSyncNotificationConfig>({
    enabled: true,
    autoCommit: true,
    monitoredApps: ['bca', 'mandiri', 'bri', 'bni', 'jago', 'seabank', 'gopay', 'ovo', 'dana', 'shopeepay'],
    clipboardDetection: false,
  });
  const [notificationLogs, setNotificationLogs] = useState<CapturedNotificationLog[]>([]);
  const [isHydrated, setIsHydrated] = useState<boolean>(false);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [lastUpdated, setLastUpdated] = useState<Date>(new Date());

  // 1. Initial Hydration from Storage
  useEffect(() => {
    let isMounted = true;
    const hydrate = async () => {
      try {
        await StorageService.preloadHydrationCache();
        const [
          storedAccounts,
          storedStocks,
          storedCryptos,
          storedLiabilities,
          storedTx,
          storedPrivacy,
          storedMarket,
          storedBatches,
          storedWallets,
          storedCurrency,
          storedUsdRate,
          storedNotifConfig,
          storedNotifLogs,
        ] = await Promise.all([
          StorageService.getAccounts(),
          StorageService.getStocks(),
          StorageService.getCryptos(),
          StorageService.getLiabilities(),
          StorageService.getTransactions(),
          StorageService.getPrivacyMode(),
          StorageService.getMarketCache(),
          RDNStagingService.getBatches(),
          StorageService.getCryptoWallets(),
          StorageService.getCurrency(),
          StorageService.getUsdRate(),
          StorageService.getNotificationConfig(),
          StorageService.getNotificationLogs(),
        ]);

        if (isMounted) {
          setAccounts(storedAccounts);
          setStocks(storedStocks);
          setCryptos(storedCryptos);
          setLiabilities(storedLiabilities);
          setCryptoWallets(storedWallets);
          setTransactions(storedTx);
          setPrivacyMode(storedPrivacy);
          setCurrencyState(storedCurrency);
          setUsdRateState(storedUsdRate);
          setNotificationConfig(storedNotifConfig);
          setNotificationLogs(storedNotifLogs);
          setStagingBatches(storedBatches);
          if (storedBatches.length > 0) {
            setActiveStagingBatch(storedBatches[0]);
          }
          if (storedMarket?.lastUpdated) {
            setLastUpdated(new Date(storedMarket.lastUpdated));
          }
          setIsHydrated(true);
        }
      } catch (e) {
        console.warn('Hydration error:', e);
        if (isMounted) setIsHydrated(true);
      } finally {
        StorageService.clearHydrationCache();
      }
    };
    hydrate();
    return () => {
      isMounted = false;
    };
  }, []);

  // 2. Computed Values with High-Performance Memoization
  const {
    totalCash,
    totalStocks,
    totalStockCost,
    stockUnrealizedPnL,
    stockUnrealizedPnLPercent,
    totalCryptos,
    totalCryptoCost,
    cryptoUnrealizedPnL,
    cryptoUnrealizedPnLPercent,
    totalGrossAssets,
    totalLiabilities,
    totalNetWorth,
    totalInvestments,
    totalInvestmentCost,
    totalUnrealizedPnL,
    totalUnrealizedPnLPercent,
    dailyChangeRp,
    dailyChangePercent,
  } = useMemo(() => {
    const cash = accounts
      .filter((a) => a.type !== 'CRYPTO_WALLET')
      .reduce((acc, a) => acc + (Number(a.balance) || 0), 0);

    const stocksVal = stocks.reduce((acc, s) => {
      const shares = (Number(s.lots) || 0) * 100;
      return acc + shares * (Number(s.currentPrice) || 0);
    }, 0);

    const stocksCost = stocks.reduce((acc, s) => {
      const shares = (Number(s.lots) || 0) * 100;
      return acc + shares * (Number(s.avgBuyPrice) || 0);
    }, 0);

    const cryptosVal = cryptos.reduce((acc, c) => {
      return acc + (Number(c.holdings) || 0) * (Number(c.currentPriceIdr) || 0);
    }, 0);

    const cryptosCost = cryptos.reduce((acc, c) => {
      return acc + (Number(c.holdings) || 0) * (Number(c.avgBuyPriceIdr) || 0);
    }, 0);

    const grossAssets = cash + stocksVal + cryptosVal;
    const liabilitiesVal = liabilities.reduce((acc, l) => {
      return acc + (Number(l.outstandingAmount) || 0);
    }, 0);
    const netWorth = grossAssets - liabilitiesVal;
    const investments = stocksVal + cryptosVal;
    const investmentCost = stocksCost + cryptosCost;
    const stockPnL = stocksVal - stocksCost;
    const stockPnLPct = stocksCost > 0 ? stockPnL / stocksCost : 0;
    const cryptoPnL = cryptosVal - cryptosCost;
    const cryptoPnLPct = cryptosCost > 0 ? cryptoPnL / cryptosCost : 0;
    const unrealizedPnL = investments - investmentCost;
    const unrealizedPnLPercent = investmentCost > 0 ? unrealizedPnL / investmentCost : 0;

    const stockChange = stocks.reduce((acc, s) => {
      const val = (Number(s.lots) || 0) * 100 * (Number(s.currentPrice) || 0);
      return acc + val * (Number(s.change24h) || 0);
    }, 0);

    const cryptoChange = cryptos.reduce((acc, c) => {
      const val = (Number(c.holdings) || 0) * (Number(c.currentPriceIdr) || 0);
      return acc + val * (Number(c.change24h) || 0);
    }, 0);

    const changeRp = stockChange + cryptoChange;
    const changePercent = investments > 0 ? changeRp / investments : 0;

    return {
      totalCash: cash,
      totalStocks: stocksVal,
      totalStockCost: stocksCost,
      stockUnrealizedPnL: stockPnL,
      stockUnrealizedPnLPercent: stockPnLPct,
      totalCryptos: cryptosVal,
      totalCryptoCost: cryptosCost,
      cryptoUnrealizedPnL: cryptoPnL,
      cryptoUnrealizedPnLPercent: cryptoPnLPct,
      totalGrossAssets: grossAssets,
      totalLiabilities: liabilitiesVal,
      totalNetWorth: netWorth,
      totalInvestments: investments,
      totalInvestmentCost: investmentCost,
      totalUnrealizedPnL: unrealizedPnL,
      totalUnrealizedPnLPercent: unrealizedPnLPercent,
      dailyChangeRp: changeRp,
      dailyChangePercent: changePercent,
    };
  }, [accounts, stocks, cryptos, liabilities]);

  // 3. Market Price Refresh (manual or automatic background silent refresh)
  const refreshMarketPrices = useCallback(async (isSilent: boolean = false) => {
    if (!isSilent) {
      setIsRefreshing(true);
      triggerHaptic('light');
    }

    try {
      const stockTickers = stocks.map((s) => s.ticker);
      const stockFallbackPrices: Record<string, number> = {};
      stocks.forEach((s) => {
        stockFallbackPrices[s.ticker] = s.currentPrice || s.avgBuyPrice;
      });
      const cryptoIds = cryptos.map((c) => c.coingeckoId);

      if (stockTickers.length === 0 && cryptoIds.length === 0) {
        if (!isSilent) setIsRefreshing(false);
        return;
      }

      const [stockQuotes, cryptoQuotes] = await Promise.all([
        MarketService.fetchAllStocks(stockTickers, stockFallbackPrices),
        MarketService.fetchCryptoPrices(cryptoIds),
      ]);

      // Save fresh market quotes to offline storage and prune deleted/stale records
      await StorageService.updateMarketQuotes(stockQuotes, cryptoQuotes);
      await StorageService.pruneMarketCache(stockTickers, cryptoIds);

      // Update stocks with fresh market data
      setStocks((prev) => {
        const updated = prev.map((s) => {
          const q = stockQuotes[s.ticker];
          if (q) {
            return {
              ...s,
              currentPrice: q.price,
              change24h: q.change24h,
              updatedAt: new Date().toISOString(),
            };
          }
          return s;
        });
        StorageService.saveStocks(updated);
        return updated;
      });

      // Update cryptos with fresh market data
      setCryptos((prev) => {
        const updated = prev.map((c) => {
          const q = cryptoQuotes[c.coingeckoId];
          if (q) {
            return {
              ...c,
              currentPriceIdr: q.priceIdr,
              change24h: q.change24h,
              updatedAt: new Date().toISOString(),
            };
          }
          return c;
        });
        StorageService.saveCryptos(updated);
        return updated;
      });

      // Automatically sync on-chain Web3 wallets if connected
      if (cryptoWallets.length > 0) {
        const updatedWallets: CryptoWallet[] = [];
        for (const wallet of cryptoWallets) {
          try {
            const scan = await CryptoWalletService.scanWallet(wallet.address, wallet.networkType);
            updatedWallets.push({
              ...wallet,
              balanceIdr: scan.totalBalanceIdr,
              tokens: scan.tokens,
              chains: scan.chains,
              lastSyncedAt: scan.scannedAt,
            });
          } catch {
            updatedWallets.push(wallet);
          }
        }
        setCryptoWallets(updatedWallets);
        StorageService.saveCryptoWallets(updatedWallets);

        // Update corresponding Account balances
        setAccounts((prev) => {
          const next = prev.map((a) => {
            const matchedWallet = updatedWallets.find(
              (w) => a.id === `acc-wallet-${w.id}` || a.accountNumber?.toLowerCase() === w.address.toLowerCase()
            );
            if (matchedWallet) {
              return {
                ...a,
                balance: matchedWallet.balanceIdr,
                updatedAt: matchedWallet.lastSyncedAt,
              };
            }
            return a;
          });
          StorageService.saveAccounts(next);
          return next;
        });
      }

      setLastUpdated(new Date());
      if (!isSilent) triggerHaptic('success');
    } catch (e) {
      console.warn('Market refresh failed:', e);
      if (!isSilent) triggerHaptic('warning');
    } finally {
      if (!isSilent) setIsRefreshing(false);
    }
  }, [stocks, cryptos, cryptoWallets]);

  // Automatic periodic background refresh for market prices (every 60 seconds)
  useEffect(() => {
    if (!isHydrated) return;
    if (stocks.length === 0 && cryptos.length === 0) return;

    // Initial background sync shortly after hydration
    const initialSyncTimer = setTimeout(() => {
      refreshMarketPrices(true);
    }, 2000);

    const autoRefreshInterval = setInterval(() => {
      refreshMarketPrices(true);
    }, 60000);

    return () => {
      clearTimeout(initialSyncTimer);
      clearInterval(autoRefreshInterval);
    };
  }, [isHydrated, stocks.length, cryptos.length, refreshMarketPrices]);

  // 4. Privacy & Currency Toggles
  const togglePrivacy = useCallback(() => {
    triggerHaptic('selection');
    setPrivacyMode((prev) => {
      const next = !prev;
      StorageService.savePrivacyMode(next);
      return next;
    });
  }, []);

  const toggleCurrency = useCallback(() => {
    triggerHaptic('selection');
    setCurrencyState((prev) => {
      const next: CurrencyMode = prev === 'IDR' ? 'USD' : 'IDR';
      StorageService.saveCurrency(next);
      return next;
    });
  }, []);

  const setCurrency = useCallback((c: CurrencyMode) => {
    triggerHaptic('selection');
    setCurrencyState(c);
    StorageService.saveCurrency(c);
  }, []);

  // 5. Account Management
  const addAccount = useCallback(async (newAcc: Omit<Account, 'id'>) => {
    triggerHaptic('medium');
    const account: Account = {
      ...newAcc,
      id: `acc-${Date.now()}`,
      updatedAt: new Date().toISOString(),
    };
    setAccounts((prev) => {
      const updated = [account, ...prev];
      StorageService.saveAccounts(updated);
      return updated;
    });
  }, []);

  const updateAccountBalance = useCallback(
    async (id: string, delta: number, description: string, type: 'INCOME' | 'EXPENSE') => {
      triggerHaptic('medium');
      let targetAccName = '';

      setAccounts((prev) => {
        const updated = prev.map((a) => {
          if (a.id === id) {
            targetAccName = a.name;
            const newBal = Math.max(0, (Number(a.balance) || 0) + delta);
            return { ...a, balance: newBal, updatedAt: new Date().toISOString() };
          }
          return a;
        });
        StorageService.saveAccounts(updated);
        return updated;
      });

      const tx: Transaction = {
        id: `tx-${Date.now()}`,
        accountId: id,
        accountName: targetAccName,
        type,
        amount: Math.abs(delta),
        category: type === 'INCOME' ? 'Income' : 'Expense',
        description,
        source: 'MANUAL',
        transactionDate: new Date().toISOString(),
      };

      setTransactions((prev) => {
        const updated = [tx, ...prev];
        StorageService.saveTransactions(updated);
        return updated;
      });
    },
    []
  );

  const applyAccountBalanceDelta = useCallback(
    (targetTxs: Transaction[], direction: 1 | -1) => {
      if (targetTxs.length === 0) return;

      const deltaByAccountId = new Map<string, number>();
      for (const tx of targetTxs) {
        const amt = Math.abs(Number(tx.amount) || 0);
        if (amt === 0) continue;
        const isTransfer = tx.type === 'TRANSFER' || Boolean(tx.isInternalTransfer);

        if (isTransfer) {
          if (tx.accountId) {
            deltaByAccountId.set(
              tx.accountId,
              (deltaByAccountId.get(tx.accountId) ?? 0) + direction * -amt
            );
          }
          if (tx.destinationAccountId) {
            deltaByAccountId.set(
              tx.destinationAccountId,
              (deltaByAccountId.get(tx.destinationAccountId) ?? 0) + direction * amt
            );
          }
        } else if (tx.type === 'EXPENSE' && tx.accountId) {
          deltaByAccountId.set(
            tx.accountId,
            (deltaByAccountId.get(tx.accountId) ?? 0) + direction * -amt
          );
        } else if (tx.type === 'INCOME' && tx.accountId) {
          deltaByAccountId.set(
            tx.accountId,
            (deltaByAccountId.get(tx.accountId) ?? 0) + direction * amt
          );
        }
      }

      if (deltaByAccountId.size === 0) return;

      setAccounts((prev) => {
        const updated = prev.map((a) => {
          const delta = deltaByAccountId.get(a.id) ?? 0;
          if (delta === 0) return a;
          return {
            ...a,
            balance: Math.max(0, (Number(a.balance) || 0) + delta),
            updatedAt: new Date().toISOString(),
          };
        });
        StorageService.saveAccounts(updated);
        return updated;
      });
    },
    []
  );

  const deleteTransactions = useCallback(
    async (txIds: string[]): Promise<Transaction[]> => {
      if (txIds.length === 0) return [];
      const idSet = new Set(txIds);
      const removed = transactions.filter((t) => idSet.has(t.id));
      if (removed.length === 0) return [];

      triggerHaptic('medium');
      applyAccountBalanceDelta(removed, -1);

      setTransactions((prev) => {
        const updated = prev.filter((t) => !idSet.has(t.id));
        StorageService.saveTransactions(updated);
        return updated;
      });

      return removed;
    },
    [transactions, applyAccountBalanceDelta]
  );

  const restoreTransactions = useCallback(
    async (txsToRestore: Transaction[]) => {
      if (txsToRestore.length === 0) return;

      triggerHaptic('success');
      applyAccountBalanceDelta(txsToRestore, 1);

      setTransactions((prev) => {
        const existingIds = new Set(prev.map((t) => t.id));
        const uniqueToRestore = txsToRestore.filter((t) => !existingIds.has(t.id));
        if (uniqueToRestore.length === 0) return prev;
        const updated = [...uniqueToRestore, ...prev].sort(
          (a, b) => new Date(b.transactionDate).getTime() - new Date(a.transactionDate).getTime()
        );
        StorageService.saveTransactions(updated);
        return updated;
      });
    },
    [applyAccountBalanceDelta]
  );

  const deleteTransaction = useCallback(
    async (txId: string) => {
      await deleteTransactions([txId]);
    },
    [deleteTransactions]
  );

  // 6. Bank Mutation Processing (Pilar 1 & Pilar 2: Smart Internal Transfer Matching)
  const applyMutationText = useCallback(
    async (text: string, sourceApp?: string): Promise<BankMutationResult> => {
      const parsed = await AIParserService.parseBankMutation(text, sourceApp);
      const isInternalMatchingEnabled = notificationConfig.internalTransferMatching !== false;

      // STEP 1: Check if this notification is an acknowledgment leg for an ALREADY RECONCILED transfer
      if (isInternalMatchingEnabled) {
        const bankLower = parsed.bankName.toLowerCase();
        const currentAcc =
          accounts.find((a) => a.name.toLowerCase().includes(bankLower)) ||
          accounts.find((a) => a.type === 'BANK') ||
          accounts[0];

        if (currentAcc && InternalTransferService.checkAlreadyReconciled(parsed, currentAcc, transactions)) {
          triggerHaptic('success');
          return {
            ...parsed,
            type: 'TRANSFER',
            category: 'Internal Transfer',
          };
        }
      }

      // STEP 2: Check Direct Single Notification Transfer (e.g. BCA to GoPay, Jago to RDN)
      if (isInternalMatchingEnabled) {
        const directPlan = InternalTransferService.checkDirectSingleTransfer(parsed, text, accounts);
        if (directPlan && directPlan.isMatched) {
          const { sourceAccount, destinationAccount, transferAmount, consolidatedTransaction } = directPlan;

          // Update balances atomically & auto-provision destination if new
          setAccounts((prev) => {
            let hasDest = prev.some((a) => a.id === destinationAccount.id);
            let updated = prev.map((a) => {
              if (a.id === sourceAccount.id) {
                return { ...a, balance: Math.max(0, a.balance - transferAmount) };
              }
              if (a.id === destinationAccount.id) {
                return { ...a, balance: a.balance + transferAmount };
              }
              return a;
            });

            if (!hasDest) {
              const newDest = { ...destinationAccount, balance: transferAmount };
              updated = [newDest, ...updated];
            }

            StorageService.saveAccounts(updated);
            return updated;
          });

          // Record consolidated transfer transaction
          setTransactions((prev) => {
            const updated = [consolidatedTransaction, ...prev];
            StorageService.saveTransactions(updated);
            return updated;
          });

          triggerHaptic('success');
          return {
            ...parsed,
            type: 'TRANSFER',
            category: 'Internal Transfer',
            destinationHint: destinationAccount.name,
            sourceHint: sourceAccount.name,
          };
        }
      }

      // Find matched account by account-number digits, bank keyword, or fallback to primary BANK
      const bankLower = parsed.bankName.toLowerCase();
      const textNumberTokens = (text.match(/\d{3,}/g) || []);
      let matchedAccount =
        accounts.find((a) => {
          const digits = (a.accountNumber || '').replace(/\D/g, '');
          if (digits.length < 3) return false;
          const tail = digits.slice(-4);
          return textNumberTokens.some(
            (tok) => tok.endsWith(digits) || tok.endsWith(tail) || digits.endsWith(tok)
          );
        }) ||
        accounts.find((a) => a.name.toLowerCase().includes(bankLower)) ||
        (bankLower.includes('bri')
          ? accounts.find((a) => {
              const n = a.name.toLowerCase();
              return n.includes('bri') || n.includes('brimo');
            })
          : undefined) ||
        (bankLower.includes('bni')
          ? accounts.find((a) => {
              const n = a.name.toLowerCase();
              return n.includes('bni') || n.includes('wondr');
            })
          : undefined) ||
        (bankLower.includes('jago')
          ? accounts.find((a) => a.name.toLowerCase().includes('jago'))
          : undefined) ||
        (bankLower.includes('bca')
          ? accounts.find((a) => a.name.toLowerCase().includes('bca'))
          : undefined) ||
        (bankLower.includes('mandiri')
          ? accounts.find((a) => a.name.toLowerCase().includes('mandiri'))
          : undefined) ||
        (bankLower.includes('seabank')
          ? accounts.find((a) => a.name.toLowerCase().includes('seabank'))
          : undefined) ||
        (bankLower.includes('gopay')
          ? accounts.find((a) => a.name.toLowerCase().includes('gopay'))
          : undefined) ||
        (bankLower.includes('ovo')
          ? accounts.find((a) => a.name.toLowerCase().includes('ovo'))
          : undefined) ||
        (bankLower.includes('dana')
          ? accounts.find((a) => a.name.toLowerCase().includes('dana'))
          : undefined) ||
        (bankLower.includes('shopee')
          ? accounts.find((a) => a.name.toLowerCase().includes('shopee'))
          : undefined) ||
        accounts.find((a) => a.type === 'BANK') ||
        accounts[0];

      if (!matchedAccount) {
        const isJago = bankLower.includes('jago');
        const isRdn = parsed.bankName.includes('RDN');
        matchedAccount = {
          id: `acc-${Date.now()}`,
          name: parsed.bankName || (isJago ? 'Bank Jago (Kantong Utama)' : 'Rekening Utama'),
          type: isRdn ? 'RDN' : 'BANK',
          accountNumber: 'Aktif',
          balance: parsed.type === 'INCOME' ? parsed.amount : 0,
          color: isJago ? '#8B5CF6' : '#38BDF8',
          icon: isJago ? 'smartphone' : 'landmark',
          updatedAt: new Date().toISOString(),
        };
        setAccounts((prev) => {
          const updated = [matchedAccount, ...prev];
          StorageService.saveAccounts(updated);
          return updated;
        });
      }

      // STEP 3: Check Two-Legged Match with Recent Transactions (e.g. BCA Outflow Leg 1 + Jago Inflow Leg 2)
      if (isInternalMatchingEnabled) {
        const twoLeggedPlan = InternalTransferService.findTwoLeggedMatch(
          parsed,
          text,
          matchedAccount,
          transactions,
          accounts
        );

        if (twoLeggedPlan && twoLeggedPlan.isMatched) {
          const {
            sourceAccount,
            destinationAccount,
            transferAmount,
            feeAmount,
            matchedTransactionId,
            consolidatedTransaction,
          } = twoLeggedPlan;

          // Update destination account balance (source account was already debited by previous leg)
          setAccounts((prev) => {
            const updated = prev.map((a) => {
              if (a.id === destinationAccount.id) {
                return { ...a, balance: a.balance + transferAmount };
              }
              return a;
            });
            StorageService.saveAccounts(updated);
            return updated;
          });

          // Replace the previous leg with consolidated transaction
          setTransactions((prev) => {
            let found = false;
            let updated = prev.map((tx) => {
              if (tx.id === matchedTransactionId) {
                found = true;
                return consolidatedTransaction;
              }
              return tx;
            });
            if (!found) {
              updated = [consolidatedTransaction, ...prev];
            }

            if (feeAmount && feeAmount > 0) {
              const feeTx: Transaction = {
                id: `tx-fee-${Date.now()}`,
                accountId: sourceAccount.id,
                accountName: sourceAccount.name,
                type: 'EXPENSE',
                amount: feeAmount,
                category: 'Bank Admin & Fees',
                description: `Biaya Admin Transfer (${sourceAccount.name})`,
                source: 'ANDROID_AUTO',
                transactionDate: new Date().toISOString(),
              };
              updated = [feeTx, ...updated];
            }

            StorageService.saveTransactions(updated);
            return updated;
          });

          triggerHaptic('success');
          return {
            ...parsed,
            type: 'TRANSFER',
            category: 'Internal Transfer',
            destinationHint: destinationAccount.name,
            sourceHint: sourceAccount.name,
          };
        }
      }

      // STEP 4: Standard single leg processing (when no match found)
      let delta = 0;
      if (parsed.type === 'EXPENSE') delta = -parsed.amount;
      else if (parsed.type === 'INCOME') delta = parsed.amount;
      else if (parsed.type === 'TRANSFER') {
        // Transfer to RDN or another account
        delta = -parsed.amount;
        const rdnAccount =
          (bankLower.includes('jago')
            ? accounts.find((a) => a.type === 'RDN' && a.name.toLowerCase().includes('jago'))
            : undefined) ||
          accounts.find((a) => a.type === 'RDN');
        if (rdnAccount) {
          setAccounts((prev) => {
            const updated = prev.map((a) => {
              if (a.id === rdnAccount.id) {
                return { ...a, balance: a.balance + parsed.amount };
              }
              return a;
            });
            StorageService.saveAccounts(updated);
            return updated;
          });
        }
      }

      // Apply to matched account
      setAccounts((prev) => {
        const updated = prev.map((a) => {
          if (a.id === matchedAccount.id) {
            return { ...a, balance: Math.max(0, a.balance + delta) };
          }
          return a;
        });
        StorageService.saveAccounts(updated);
        return updated;
      });

      // Add Transaction
      const newTx: Transaction = {
        id: `tx-ai-${Date.now()}`,
        accountId: matchedAccount.id,
        accountName: matchedAccount.name,
        type: parsed.type,
        amount: parsed.amount,
        category: parsed.category,
        description: parsed.description,
        rawNotificationText: text,
        source: 'AI_MUTATION',
        transactionDate: new Date().toISOString(),
      };

      setTransactions((prev) => {
        const updated = [newTx, ...prev];
        StorageService.saveTransactions(updated);
        return updated;
      });

      triggerHaptic('success');
      return parsed;
    },
    [accounts, transactions, notificationConfig.internalTransferMatching]
  );

  // 7. Broker Trade Confirmation Engine (Auto-Update Lots, Avg Buy Price & RDN)
  const confirmBrokerTrades = useCallback(
    async (
      result: BrokerExtractionResult,
      targetRdnId?: string
    ): Promise<{ success: boolean; message: string }> => {
      triggerHaptic('medium');

      // Resolve RDN account or prepare fallback
      let rdnAcc =
        accounts.find((a) => a.id === targetRdnId) ||
        accounts.find((a) => a.accountNumber === result.rdnAccountNumber) ||
        accounts.find((a) => a.type === 'RDN') ||
        accounts[0];

      if (!rdnAcc) {
        rdnAcc = {
          id: `acc-rdn-${Date.now()}`,
          name: `RDN ${result.brokerName ? result.brokerName.replace('PT. ', '') : 'Sekuritas'}`,
          type: 'RDN',
          accountNumber: result.rdnAccountNumber || '1000000000',
          balance: result.rdnCashBalance || 0,
          color: '#10B981',
          icon: 'trending-up',
          updatedAt: new Date().toISOString(),
        };
      }

      // Special Handler for Statement of Account (Holdings Snapshot)
      if (result.documentType === 'STATEMENT_OF_ACCOUNT' && result.holdings && result.holdings.length > 0) {
        const targetRdn =
          accounts.find((a) => a.accountNumber === result.rdnAccountNumber) ||
          accounts.find((a) => a.type === 'RDN') ||
          rdnAcc;

        // 1. Sync Stock Holdings
        setStocks((prevStocks) => {
          let updatedStocks = [...prevStocks];

          for (const item of result.holdings!) {
            const existingIdx = updatedStocks.findIndex(
              (s) => s.ticker.toUpperCase() === item.ticker.toUpperCase()
            );

            if (existingIdx >= 0) {
              updatedStocks[existingIdx] = {
                ...updatedStocks[existingIdx],
                lots: item.lots,
                avgBuyPrice: item.avgBuyPrice,
                currentPrice: item.currentPrice,
                name: item.name || updatedStocks[existingIdx].name,
                updatedAt: new Date().toISOString(),
              };
            } else {
              updatedStocks.push({
                id: `stock-soa-${Date.now()}-${item.ticker}`,
                ticker: item.ticker,
                name: item.name,
                lots: item.lots,
                avgBuyPrice: item.avgBuyPrice,
                currentPrice: item.currentPrice,
                change24h: item.unrealizedPnLPct || 0,
                currency: 'IDR',
                rdnAccountId: targetRdn?.id,
                updatedAt: new Date().toISOString(),
              });
            }
          }

          StorageService.saveStocks(updatedStocks);
          return updatedStocks;
        });

        // 2. Sync RDN Account Balance
        const newRdnBalance = result.rdnCashBalance !== undefined ? result.rdnCashBalance : 0;
        setAccounts((prevAccs) => {
          let updatedAccs = [...prevAccs];
          const rdnIdx = updatedAccs.findIndex(
            (a) => a.id === targetRdn?.id || a.type === 'RDN' || a.accountNumber === result.rdnAccountNumber
          );

          if (rdnIdx >= 0) {
            updatedAccs[rdnIdx] = {
              ...updatedAccs[rdnIdx],
              name: `RDN ${result.rdnBank ? result.rdnBank.replace('Bank ', '') : 'Sekuritas'}`,
              accountNumber: result.rdnAccountNumber || updatedAccs[rdnIdx].accountNumber || '1000000000',
              balance: newRdnBalance,
              updatedAt: new Date().toISOString(),
            };
          } else {
            updatedAccs.push({
              id: `acc-rdn-${Date.now()}`,
              name: `RDN ${result.rdnBank || 'Sekuritas'}`,
              type: 'RDN',
              accountNumber: result.rdnAccountNumber || '1000000000',
              balance: newRdnBalance,
              color: '#10B981',
              updatedAt: new Date().toISOString(),
            });
          }

          StorageService.saveAccounts(updatedAccs);
          return updatedAccs;
        });

        // 3. Record Sync Transaction
        const syncTx: Transaction = {
          id: `tx-soa-${Date.now()}`,
          accountId: targetRdn?.id || 'rdn-sync',
          accountName: `RDN Stockbit ${result.rdnBank || 'Jago'}`,
          type: 'TRANSFER',
          amount: newRdnBalance,
          category: 'Broker Statement Sync',
          description: `Sinkronisasi SoA Stockbit (${result.holdings.length} Saham • Saldo RDN ${formatIDR(newRdnBalance)})`,
          source: 'BROKER_SOA',
          transactionDate: new Date().toISOString(),
        };

        setTransactions((prev) => {
          const next = [syncTx, ...prev];
          StorageService.saveTransactions(next);
          return next;
        });

        return {
          success: true,
          message: `Berhasil menyinkronkan ${result.holdings.length} saham dari Statement Stockbit & saldo RDN ${formatIDR(newRdnBalance)}!`,
        };
      }

      let rdnBalanceDelta = 0;
      const createdTxList: Transaction[] = [];

      setStocks((prevStocks) => {
        let currentStocks = [...prevStocks];

        for (const trade of result.trades) {
          if (trade.action === 'DIVIDEND') {
            // Cash dividend directly adds to RDN
            rdnBalanceDelta += trade.netAmount;
            createdTxList.push({
              id: `tx-div-${Date.now()}-${Math.random()}`,
              accountId: rdnAcc.id,
              accountName: rdnAcc.name,
              type: 'INCOME',
              amount: trade.netAmount,
              category: 'Stock Dividend',
              description: `Dividen Tunai Masuk RDN (${result.brokerName})`,
              source: 'BROKER_SOA',
              transactionDate: new Date().toISOString(),
            });
            continue;
          }

          const existingIndex = currentStocks.findIndex(
            (s) => s.ticker.toUpperCase() === trade.ticker.toUpperCase()
          );

          if (trade.action === 'BUY') {
            // Deduct Net Buy Amount from RDN
            rdnBalanceDelta -= trade.netAmount;

            const buyShares = trade.lots * 100;

            if (existingIndex >= 0) {
              const old = currentStocks[existingIndex];
              const oldShares = old.lots * 100;
              const newTotalShares = oldShares + buyShares;
              // Mathematical Portfolio Formula for Weighted Average Price:
              // New Avg = ((Old Shares * Old Avg) + Net Buy Amount) / New Total Shares
              const newAvg =
                newTotalShares > 0
                  ? (oldShares * old.avgBuyPrice + trade.netAmount) / newTotalShares
                  : old.avgBuyPrice;

              currentStocks[existingIndex] = {
                ...old,
                lots: newTotalShares / 100,
                avgBuyPrice: Math.round(newAvg),
                updatedAt: new Date().toISOString(),
              };
            } else {
              // Add new stock
              currentStocks.push({
                id: `stock-${Date.now()}-${trade.ticker}`,
                ticker: trade.ticker,
                name: `${trade.ticker.replace('.JK', '')} Assets`,
                lots: trade.lots,
                avgBuyPrice: Math.round(trade.netAmount / buyShares),
                currentPrice: trade.price,
                change24h: 0.01,
                currency: 'IDR',
                rdnAccountId: rdnAcc.id,
                updatedAt: new Date().toISOString(),
              });
            }

            createdTxList.push({
              id: `tx-trade-${Date.now()}-${Math.random()}`,
              accountId: rdnAcc.id,
              accountName: rdnAcc.name,
              type: 'EXPENSE',
              amount: trade.netAmount,
              category: 'Stock Investment',
              description: `BUY ${trade.lots} Lot ${trade.ticker} @ Rp ${trade.price}`,
              source: 'BROKER_SOA',
              transactionDate: new Date().toISOString(),
            });
          } else if (trade.action === 'SELL') {
            // Add Net Sell Amount to RDN
            rdnBalanceDelta += trade.netAmount;

            if (existingIndex >= 0) {
              const old = currentStocks[existingIndex];
              const newLots = Math.max(0, old.lots - trade.lots);
              // In SELL, Avg Buy Price does NOT change
              currentStocks[existingIndex] = {
                ...old,
                lots: newLots,
                updatedAt: new Date().toISOString(),
              };
            }

            createdTxList.push({
              id: `tx-trade-${Date.now()}-${Math.random()}`,
              accountId: rdnAcc.id,
              accountName: rdnAcc.name,
              type: 'INCOME',
              amount: trade.netAmount,
              category: 'Stock Realization',
              description: `SELL ${trade.lots} Lot ${trade.ticker} @ Rp ${trade.price}`,
              source: 'BROKER_SOA',
              transactionDate: new Date().toISOString(),
            });
          }
        }

        StorageService.saveStocks(currentStocks);
        return currentStocks;
      });

      // Update RDN Account Balance (merging if newly auto-created)
      setAccounts((prevAccs) => {
        const exists = prevAccs.some((a) => a.id === rdnAcc.id);
        let updated: Account[];
        if (exists) {
          updated = prevAccs.map((a) => {
            if (a.id === rdnAcc.id) {
              return {
                ...a,
                balance: Math.max(0, a.balance + rdnBalanceDelta),
                updatedAt: new Date().toISOString(),
              };
            }
            return a;
          });
        } else {
          updated = [
            {
              ...rdnAcc,
              balance: Math.max(0, rdnAcc.balance + rdnBalanceDelta),
              updatedAt: new Date().toISOString(),
            },
            ...prevAccs,
          ];
        }
        StorageService.saveAccounts(updated);
        return updated;
      });

      // Append trade transactions
      if (createdTxList.length > 0) {
        setTransactions((prevTx) => {
          const updated = [...createdTxList, ...prevTx];
          StorageService.saveTransactions(updated);
          return updated;
        });
      }

      triggerHaptic('success');
      return {
        success: true,
        message: `Berhasil mengupdate portofolio dari ${result.brokerName}: ${result.trades.length} aksi tercatat.`,
      };
    },
    [accounts]
  );

  // 8. Stock CRUD with automatic real-time market price fetching
  const saveStock = useCallback(async (stockData: Omit<StockAsset, 'id'>, id?: string) => {
    triggerHaptic('medium');

    // Auto-fetch real-time market price for this stock
    let freshPrice = stockData.currentPrice;
    let freshChange = stockData.change24h || 0;

    try {
      const quote = await MarketService.fetchStockPrice(stockData.ticker, stockData.currentPrice || stockData.avgBuyPrice);
      if (quote && typeof quote.price === 'number' && quote.price > 0) {
        freshPrice = quote.price;
        freshChange = quote.change24h;
        await StorageService.updateMarketQuotes({ [quote.ticker]: quote }, {});
      }
    } catch (e) {
      console.warn('Auto fetch stock price failed, using fallback/cached:', e);
    }

    const payload: Omit<StockAsset, 'id'> = {
      ...stockData,
      currentPrice: freshPrice,
      change24h: freshChange,
    };

    setStocks((prev) => {
      let updated: StockAsset[];
      if (id) {
        updated = prev.map((s) => (s.id === id ? { ...payload, id, updatedAt: new Date().toISOString() } : s));
      } else {
        const newStock: StockAsset = {
          ...payload,
          id: `stock-${Date.now()}`,
          updatedAt: new Date().toISOString(),
        };
        updated = [newStock, ...prev];
      }
      StorageService.saveStocks(updated);
      return updated;
    });
  }, []);

  const deleteStock = useCallback(async (id: string) => {
    triggerHaptic('medium');
    setStocks((prev) => {
      const updated = prev.filter((s) => s.id !== id);
      StorageService.saveStocks(updated);
      StorageService.pruneMarketCache(
        updated.map((s) => s.ticker),
        cryptos.map((c) => c.coingeckoId)
      );
      return updated;
    });
  }, [cryptos]);

  // 9. Crypto CRUD with automatic real-time market price fetching
  const saveCrypto = useCallback(async (cryptoData: Omit<CryptoAsset, 'id'>, id?: string) => {
    triggerHaptic('medium');

    // Auto-fetch real-time market price for this crypto
    let freshPriceIdr = cryptoData.currentPriceIdr;
    let freshChange = cryptoData.change24h || 0;

    try {
      const quotes = await MarketService.fetchCryptoPrices([cryptoData.coingeckoId]);
      const quote = quotes[cryptoData.coingeckoId];
      if (quote && typeof quote.priceIdr === 'number' && quote.priceIdr > 0) {
        freshPriceIdr = quote.priceIdr;
        freshChange = quote.change24h;
        await StorageService.updateMarketQuotes({}, { [cryptoData.coingeckoId]: quote });
      }
    } catch (e) {
      console.warn('Auto fetch crypto price failed, using fallback/cached:', e);
    }

    const payload: Omit<CryptoAsset, 'id'> = {
      ...cryptoData,
      currentPriceIdr: freshPriceIdr,
      change24h: freshChange,
    };

    setCryptos((prev) => {
      let updated: CryptoAsset[];
      if (id) {
        updated = prev.map((c) => (c.id === id ? { ...payload, id, updatedAt: new Date().toISOString() } : c));
      } else {
        const newCrypto: CryptoAsset = {
          ...payload,
          id: `crypto-${Date.now()}`,
          updatedAt: new Date().toISOString(),
        };
        updated = [newCrypto, ...prev];
      }
      StorageService.saveCryptos(updated);
      return updated;
    });
  }, []);

  const deleteCrypto = useCallback(async (id: string) => {
    triggerHaptic('medium');
    setCryptos((prev) => {
      const updated = prev.filter((c) => c.id !== id);
      StorageService.saveCryptos(updated);
      StorageService.pruneMarketCache(
        stocks.map((s) => s.ticker),
        updated.map((c) => c.coingeckoId)
      );
      return updated;
    });
  }, [stocks]);

  // 9a. Multi-Chain Web3 Wallets Management
  const addCryptoWallet = useCallback(
    async (name: string, address: string, networkType?: CryptoNetworkType): Promise<CryptoWallet> => {
      triggerHaptic('medium');
      const scanResult = await CryptoWalletService.scanWallet(address, networkType);
      const newWalletId = `wallet-${Date.now()}`;
      const newWallet: CryptoWallet = {
        id: newWalletId,
        name: name.trim() || `Dompet ${scanResult.networkType}`,
        address: scanResult.address,
        networkType: scanResult.networkType,
        chains: scanResult.chains,
        balanceIdr: scanResult.totalBalanceIdr,
        tokens: scanResult.tokens,
        lastSyncedAt: scanResult.scannedAt,
        isAutoSync: true,
        createdAt: new Date().toISOString(),
      };

      // 1. Update cryptoWallets state & storage
      setCryptoWallets((prev) => {
        const updated = [newWallet, ...prev.filter((w) => w.address.toLowerCase() !== scanResult.address.toLowerCase())];
        StorageService.saveCryptoWallets(updated);
        return updated;
      });

      // 2. Register/Update corresponding Account
      const accountId = `acc-wallet-${newWalletId}`;
      const walletAccount: Account = {
        id: accountId,
        name: newWallet.name,
        type: 'CRYPTO_WALLET',
        accountNumber: newWallet.address,
        balance: newWallet.balanceIdr,
        color: '#8B5CF6',
        icon: 'wallet',
        updatedAt: newWallet.lastSyncedAt,
      };

      setAccounts((prev) => {
        const updated = [
          walletAccount,
          ...prev.filter((a) => a.id !== accountId && a.accountNumber?.toLowerCase() !== scanResult.address.toLowerCase()),
        ];
        StorageService.saveAccounts(updated);
        return updated;
      });

      // 3. Register/Update tokens in cryptos
      setCryptos((prev) => {
        let current = prev.filter((c) => c.walletId !== newWalletId);

        for (const tok of newWallet.tokens) {
          current = [
            {
              id: `crypto-wallet-${newWalletId}-${tok.chain}-${tok.symbol}`,
              symbol: tok.symbol,
              name: tok.name,
              coingeckoId: tok.coingeckoId,
              holdings: tok.balance,
              avgBuyPriceIdr: tok.priceIdr,
              currentPriceIdr: tok.priceIdr,
              change24h: 0,
              walletId: newWalletId,
              chain: tok.chain,
              updatedAt: newWallet.lastSyncedAt,
            },
            ...current,
          ];
        }

        StorageService.saveCryptos(current);
        return current;
      });

      triggerHaptic('success');
      return newWallet;
    },
    []
  );

  const syncCryptoWallet = useCallback(
    async (walletId: string): Promise<CryptoWallet> => {
      const target = cryptoWallets.find((w) => w.id === walletId);
      if (!target) throw new Error('Wallet tidak ditemukan.');

      triggerHaptic('light');
      const scanResult = await CryptoWalletService.scanWallet(target.address, target.networkType);

      const updatedWallet: CryptoWallet = {
        ...target,
        chains: scanResult.chains,
        balanceIdr: scanResult.totalBalanceIdr,
        tokens: scanResult.tokens,
        lastSyncedAt: scanResult.scannedAt,
      };

      setCryptoWallets((prev) => {
        const next = prev.map((w) => (w.id === walletId ? updatedWallet : w));
        StorageService.saveCryptoWallets(next);
        return next;
      });

      setAccounts((prev) => {
        const next = prev.map((a) => {
          if (a.id === `acc-wallet-${walletId}` || a.accountNumber?.toLowerCase() === target.address.toLowerCase()) {
            return {
              ...a,
              balance: updatedWallet.balanceIdr,
              updatedAt: updatedWallet.lastSyncedAt,
            };
          }
          return a;
        });
        StorageService.saveAccounts(next);
        return next;
      });

      setCryptos((prev) => {
        let current = prev.filter((c) => c.walletId !== walletId);
        for (const tok of updatedWallet.tokens) {
          current = [
            {
              id: `crypto-wallet-${walletId}-${tok.chain}-${tok.symbol}`,
              symbol: tok.symbol,
              name: tok.name,
              coingeckoId: tok.coingeckoId,
              holdings: tok.balance,
              avgBuyPriceIdr: tok.priceIdr,
              currentPriceIdr: tok.priceIdr,
              change24h: 0,
              walletId,
              chain: tok.chain,
              updatedAt: updatedWallet.lastSyncedAt,
            },
            ...current,
          ];
        }
        StorageService.saveCryptos(current);
        return current;
      });

      triggerHaptic('success');
      return updatedWallet;
    },
    [cryptoWallets]
  );

  const syncAllCryptoWallets = useCallback(
    async (isSilent: boolean = false) => {
      if (cryptoWallets.length === 0) return;
      if (!isSilent) setIsSyncingWallets(true);

      try {
        for (const wallet of cryptoWallets) {
          try {
            await syncCryptoWallet(wallet.id);
          } catch (err) {
            console.warn(`Sync failed for wallet ${wallet.name}:`, err);
          }
        }
      } finally {
        if (!isSilent) setIsSyncingWallets(false);
      }
    },
    [cryptoWallets, syncCryptoWallet]
  );

  const deleteCryptoWallet = useCallback(
    async (walletId: string) => {
      triggerHaptic('warning');
      setCryptoWallets((prev) => {
        const next = prev.filter((w) => w.id !== walletId);
        StorageService.saveCryptoWallets(next);
        return next;
      });

      setAccounts((prev) => {
        const next = prev.filter((a) => a.id !== `acc-wallet-${walletId}`);
        StorageService.saveAccounts(next);
        return next;
      });

      setCryptos((prev) => {
        const next = prev.filter((c) => c.walletId !== walletId);
        StorageService.saveCryptos(next);
        return next;
      });
    },
    []
  );

  // 9b. RDN Asynchronous Pipeline Actions
  const processRDNIngestion = useCallback(
    async (payload: IngestionPayload): Promise<RDNStagingBatch> => {
      triggerHaptic('light');
      const batch = await IngestionService.processIngestion({
        payload,
        userAccounts: accounts,
        stocks,
        transactions,
        onBatchReady: (b) => {
          setStagingBatches((prev) => [b, ...prev.filter((item) => item.id !== b.id)]);
          setActiveStagingBatch(b);
        },
        onStateUpdate: ({ accounts: accs, stocks: stk, transactions: txs }) => {
          setAccounts(accs);
          setStocks(stk);
          setTransactions(txs);
        },
      });
      return batch;
    },
    [accounts, stocks, transactions]
  );

  const commitRDNStagingBatch = useCallback(
    async (batchId: string): Promise<CommitResult> => {
      triggerHaptic('medium');
      const batch = stagingBatches.find((b) => b.id === batchId) || activeStagingBatch;
      if (!batch) {
        throw new Error('Batch staging tidak ditemukan.');
      }
      const result = await LedgerCommitService.commitBatch(
        batch,
        accounts,
        stocks,
        transactions,
        ({ accounts: accs, stocks: stk, transactions: txs }) => {
          setAccounts(accs);
          setStocks(stk);
          setTransactions(txs);
        }
      );
      setStagingBatches((prev) => prev.filter((b) => b.id !== batchId));
      setActiveStagingBatch(null);
      triggerHaptic('success');
      return result;
    },
    [stagingBatches, activeStagingBatch, accounts, stocks, transactions]
  );

  const updateRDNStagingItem = useCallback(
    async (batchId: string, itemId: string, updates: Partial<StandardizedRDNRecord>) => {
      const updatedBatch = await RDNStagingService.updateStagingItem(batchId, itemId, updates);
      if (updatedBatch) {
        setStagingBatches((prev) => prev.map((b) => (b.id === batchId ? updatedBatch : b)));
        if (activeStagingBatch?.id === batchId) {
          setActiveStagingBatch(updatedBatch);
        }
      }
    },
    [activeStagingBatch]
  );

  const discardRDNStagingBatch = useCallback(
    async (batchId: string) => {
      await RDNStagingService.deleteBatch(batchId);
      setStagingBatches((prev) => prev.filter((b) => b.id !== batchId));
      if (activeStagingBatch?.id === batchId) {
        setActiveStagingBatch(null);
      }
    },
    [activeStagingBatch]
  );

  const toggleAccountAutoCommit = useCallback(
    async (accountId: string) => {
      setAccounts((prev) => {
        const updated = prev.map((a) => {
          if (a.id === accountId) {
            return {
              ...a,
              autoCommitVerifiedEmail: !a.autoCommitVerifiedEmail,
              updatedAt: new Date().toISOString(),
            };
          }
          return a;
        });
        StorageService.saveAccounts(updated);
        return updated;
      });
    },
    []
  );

  // 10. Reset Data
  const resetToInitialSeed = useCallback(async () => {
    triggerHaptic('heavy');
    await StorageService.resetToSeed();
    setAccounts([]);
    setStocks([]);
    setCryptos([]);
    setCryptoWallets([]);
    setTransactions([]);
  }, []);

  const clearAllData = useCallback(async () => {
    triggerHaptic('heavy');
    await StorageService.clearAllData();
    setAccounts([]);
    setStocks([]);
    setCryptos([]);
    setLiabilities([]);
    setCryptoWallets([]);
    setTransactions([]);
  }, []);

  const loadDemoData = useCallback(async () => {
    triggerHaptic('medium');
    await StorageService.loadDemoData();
    const [storedAcc, storedStocks, storedCryptos, storedLiabilities, storedTx] = await Promise.all([
      StorageService.getAccounts(),
      StorageService.getStocks(),
      StorageService.getCryptos(),
      StorageService.getLiabilities(),
      StorageService.getTransactions(),
    ]);
    setAccounts(storedAcc);
    setStocks(storedStocks);
    setCryptos(storedCryptos);
    setLiabilities(storedLiabilities);
    setTransactions(storedTx);
  }, []);

  // 11. Auto-Sync Notification (Pilar 1)
  const updateNotificationConfig = useCallback(
    async (partial: Partial<AutoSyncNotificationConfig>) => {
      setNotificationConfig((prev) => {
        const updated = { ...prev, ...partial };
        StorageService.saveNotificationConfig(updated);
        return updated;
      });
    },
    []
  );

  const clearNotificationLogs = useCallback(async () => {
    setNotificationLogs([]);
    await StorageService.clearNotificationLogs();
  }, []);

  const processIncomingNotification = useCallback(
    async (text: string, app?: string) => {
      const res = await NotificationSyncService.processNotification(
        text,
        app,
        notificationConfig.autoCommit
          ? async (parsed) => {
              await applyMutationText(text, app);
            }
          : undefined,
        async (log) => {
          await StorageService.addNotificationLog(log);
        }
      );

      // Refresh logs
      const updatedLogs = await StorageService.getNotificationLogs();
      setNotificationLogs(updatedLogs);

      return res;
    },
    [notificationConfig.autoCommit, applyMutationText]
  );

  // Pilar 3: Bank Statement Import & Reconciliation
  const commitBankStatement = useCallback(
    async (
      result: BankStatementParseResult,
      targetAccountId?: string
    ): Promise<BankStatementCommitResult> => {
      triggerHaptic('medium');

      // 1. Resolve Target Account
      let targetAccount =
        accounts.find((a) => a.id === targetAccountId) ||
        accounts.find((a) => a.accountNumber === result.accountNumber) ||
        accounts.find((a) => a.name.toLowerCase().includes(result.bankName.toLowerCase())) ||
        accounts.find((a) => a.type === 'BANK') ||
        accounts[0];

      if (!targetAccount) {
        const isJago = result.bankName.toLowerCase().includes('jago');
        targetAccount = {
          id: `acc-stmt-${Date.now()}`,
          name: result.bankName || 'Rekening Bank',
          type: 'BANK',
          accountNumber: result.accountNumber || 'Aktif',
          balance: result.closingBalance,
          color: isJago ? '#8B5CF6' : '#00529C',
          icon: isJago ? 'smartphone' : 'landmark',
          updatedAt: new Date().toISOString(),
        };
        setAccounts((prev) => {
          const updated = [targetAccount, ...prev];
          StorageService.saveAccounts(updated);
          return updated;
        });
      }

      // 2. Reconcile with existing ledger transactions (deduplicate against Pilar 1 notifs)
      const { reconciledMutations, newCount, duplicateCount } =
        BankStatementReconciliationService.reconcileWithLedger(
          result.mutations,
          targetAccount,
          transactions
        );

      // 3. Prepare new Transaction objects
      const { newTransactions } = BankStatementReconciliationService.prepareCommitPayload(
        reconciledMutations,
        targetAccount
      );

      // 4. Update ledger
      if (newTransactions.length > 0) {
        setTransactions((prev) => {
          const updated = [...newTransactions, ...prev];
          StorageService.saveTransactions(updated);
          return updated;
        });
      }

      // 5. Update Account Balance to the statement's verified closing balance
      setAccounts((prev) => {
        const updated = prev.map((a) => {
          if (a.id === targetAccount.id) {
            return {
              ...a,
              balance: result.closingBalance,
              accountNumber:
                a.accountNumber === 'Aktif' && result.accountNumber !== 'Aktif'
                  ? result.accountNumber
                  : a.accountNumber,
              updatedAt: new Date().toISOString(),
            };
          }
          return a;
        });
        StorageService.saveAccounts(updated);
        return updated;
      });

      triggerHaptic('success');

      return {
        accountId: targetAccount.id,
        accountName: targetAccount.name,
        totalImported: newCount,
        totalDuplicatesSkipped: duplicateCount,
        newBalance: result.closingBalance,
        verified: result.status === 'VERIFIED',
        summary: `Berhasil mengimpor ${newCount} mutasi baru ke ${targetAccount.name}. ${duplicateCount} transaksi duplikat berhasil dilewati. Saldo terverifikasi: Rp ${result.closingBalance.toLocaleString('id-ID')}.`,
      };
    },
    [accounts, transactions]
  );

  // 12. Liabilities & Debt Management (Pilihan 1)
  const addLiability = useCallback(
    async (newLiabData: Omit<Liability, 'id'>): Promise<Liability> => {
      triggerHaptic('medium');
      const liability: Liability = {
        ...newLiabData,
        id: `liab-${Date.now()}`,
        updatedAt: new Date().toISOString(),
      };
      setLiabilities((prev) => {
        const updated = [liability, ...prev];
        StorageService.saveLiabilities(updated);
        return updated;
      });
      return liability;
    },
    []
  );

  const updateLiability = useCallback(
    async (id: string, updates: Partial<Liability>): Promise<void> => {
      triggerHaptic('selection');
      setLiabilities((prev) => {
        const updated = prev.map((l) =>
          l.id === id ? { ...l, ...updates, updatedAt: new Date().toISOString() } : l
        );
        StorageService.saveLiabilities(updated);
        return updated;
      });
    },
    []
  );

  const deleteLiability = useCallback(
    async (id: string): Promise<void> => {
      triggerHaptic('medium');
      setLiabilities((prev) => {
        const updated = prev.filter((l) => l.id !== id);
        StorageService.saveLiabilities(updated);
        return updated;
      });
    },
    []
  );

  const payLiability = useCallback(
    async (
      liabilityId: string,
      amount: number,
      fromAccountId: string,
      notes?: string
    ): Promise<LiabilityPaymentResult> => {
      if (amount <= 0) {
        throw new Error('Nominal pembayaran harus lebih dari Rp 0');
      }

      const targetLiab = liabilities.find((l) => l.id === liabilityId);
      if (!targetLiab) {
        throw new Error('Akun liabilitas / kartu tidak ditemukan');
      }

      const targetAccount = accounts.find((a) => a.id === fromAccountId);
      if (!targetAccount) {
        throw new Error('Rekening sumber pembayaran tidak ditemukan');
      }

      if (targetAccount.balance < amount) {
        throw new Error(`Saldo ${targetAccount.name} tidak mencukupi (Tersedia ${formatIDR(targetAccount.balance)})`);
      }

      const newLiabBalance = Math.max(0, targetLiab.outstandingAmount - amount);
      const newAccBalance = targetAccount.balance - amount;

      // 1. Update liability balance
      const updatedLiabilities = liabilities.map((l) =>
        l.id === liabilityId
          ? { ...l, outstandingAmount: newLiabBalance, updatedAt: new Date().toISOString() }
          : l
      );
      setLiabilities(updatedLiabilities);
      await StorageService.saveLiabilities(updatedLiabilities);

      // 2. Update source account balance
      const updatedAccounts = accounts.map((a) =>
        a.id === fromAccountId
          ? { ...a, balance: newAccBalance, updatedAt: new Date().toISOString() }
          : a
      );
      setAccounts(updatedAccounts);
      await StorageService.saveAccounts(updatedAccounts);

      // 3. Record transaction to ledger
      const paymentTx: Transaction = {
        id: `tx-pay-${Date.now()}`,
        accountId: fromAccountId,
        accountName: targetAccount.name,
        type: 'EXPENSE',
        amount: amount,
        category: 'Tagihan & Utang',
        description: `Bayar ${targetLiab.name}${notes ? ` - ${notes}` : ''}`,
        source: 'MANUAL',
        transactionDate: new Date().toISOString(),
      };

      const updatedTx = [paymentTx, ...transactions];
      setTransactions(updatedTx);
      await StorageService.saveTransactions(updatedTx);

      triggerHaptic('success');

      return {
        success: true,
        message: `Pembayaran ${targetLiab.name} sebesar ${formatIDR(amount)} berhasil diproses!`,
        liabilityId,
        paidAmount: amount,
        newOutstandingAmount: newLiabBalance,
        fromAccountId,
        newAccountBalance: newAccBalance,
      };
    },
    [accounts, liabilities, transactions]
  );

  const contextValue = useMemo<WealthContextType>(
    () => ({
      accounts,
      stocks,
      cryptos,
      liabilities,
      transactions,
      privacyMode,
      isHydrated,
      isRefreshing,
      lastUpdated,
      totalCash,
      totalStocks,
      totalStockCost,
      stockUnrealizedPnL,
      stockUnrealizedPnLPercent,
      totalCryptos,
      totalCryptoCost,
      cryptoUnrealizedPnL,
      cryptoUnrealizedPnLPercent,
      totalGrossAssets,
      totalLiabilities,
      totalNetWorth,
      totalInvestments,
      totalInvestmentCost,
      totalUnrealizedPnL,
      totalUnrealizedPnLPercent,
      dailyChangeRp,
      dailyChangePercent,
      stagingBatches,
      activeStagingBatch,
      setActiveStagingBatch,
      processRDNIngestion,
      commitRDNStagingBatch,
      updateRDNStagingItem,
      discardRDNStagingBatch,
      toggleAccountAutoCommit,
      togglePrivacy,
      currency,
      usdRate,
      toggleCurrency,
      setCurrency,
      notificationConfig,
      updateNotificationConfig,
      notificationLogs,
      processIncomingNotification,
      clearNotificationLogs,
      commitBankStatement,
      addLiability,
      updateLiability,
      deleteLiability,
      payLiability,
      refreshMarketPrices,
      addAccount,
      updateAccountBalance,
      deleteTransaction,
      deleteTransactions,
      restoreTransactions,
      applyMutationText,
      confirmBrokerTrades,
      saveStock,
      deleteStock,
      saveCrypto,
      deleteCrypto,
      cryptoWallets,
      isSyncingWallets,
      addCryptoWallet,
      syncCryptoWallet,
      syncAllCryptoWallets,
      deleteCryptoWallet,
      resetToInitialSeed,
      clearAllData,
      loadDemoData,
    }),
    [
      accounts,
      stocks,
      cryptos,
      liabilities,
      transactions,
      privacyMode,
      isHydrated,
      isRefreshing,
      lastUpdated,
      totalCash,
      totalStocks,
      totalStockCost,
      stockUnrealizedPnL,
      stockUnrealizedPnLPercent,
      totalCryptos,
      totalCryptoCost,
      cryptoUnrealizedPnL,
      cryptoUnrealizedPnLPercent,
      totalGrossAssets,
      totalLiabilities,
      totalNetWorth,
      totalInvestments,
      totalInvestmentCost,
      totalUnrealizedPnL,
      totalUnrealizedPnLPercent,
      dailyChangeRp,
      dailyChangePercent,
      stagingBatches,
      activeStagingBatch,
      setActiveStagingBatch,
      processRDNIngestion,
      commitRDNStagingBatch,
      updateRDNStagingItem,
      discardRDNStagingBatch,
      toggleAccountAutoCommit,
      togglePrivacy,
      currency,
      usdRate,
      toggleCurrency,
      setCurrency,
      notificationConfig,
      updateNotificationConfig,
      notificationLogs,
      processIncomingNotification,
      clearNotificationLogs,
      commitBankStatement,
      addLiability,
      updateLiability,
      deleteLiability,
      payLiability,
      refreshMarketPrices,
      addAccount,
      updateAccountBalance,
      deleteTransaction,
      deleteTransactions,
      restoreTransactions,
      applyMutationText,
      confirmBrokerTrades,
      saveStock,
      deleteStock,
      saveCrypto,
      deleteCrypto,
      cryptoWallets,
      isSyncingWallets,
      addCryptoWallet,
      syncCryptoWallet,
      syncAllCryptoWallets,
      deleteCryptoWallet,
      resetToInitialSeed,
      clearAllData,
      loadDemoData,
    ]
  );

  return (
    <WealthContext.Provider value={contextValue}>
      {children}
    </WealthContext.Provider>
  );
};

export const useWealth = (): WealthContextType => {
  const context = useContext(WealthContext);
  if (!context) {
    throw new Error('useWealth must be used within a WealthProvider');
  }
  return context;
};
