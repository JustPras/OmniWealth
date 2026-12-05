import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  Account,
  StockAsset,
  CryptoAsset,
  Transaction,
  CryptoWallet,
  CurrencyMode,
  AutoSyncNotificationConfig,
  CapturedNotificationLog,
  Liability,
} from '../types';
import {
  INITIAL_ACCOUNTS,
  INITIAL_STOCKS,
  INITIAL_CRYPTOS,
  INITIAL_TRANSACTIONS,
  INITIAL_LIABILITIES,
  DEMO_ACCOUNTS,
  DEMO_STOCKS,
  DEMO_CRYPTOS,
  DEMO_TRANSACTIONS,
  DEMO_LIABILITIES,
} from '../constants/initial-data';
import { SecureStorageService } from './secure-storage-service';
import { secureRandomHex } from '../utils/crypto';
import { encryptPayload, decryptPayload } from '../utils/crypto';

export interface CachedMarketQuote {
  price: number;
  change24h: number;
  updatedAt: string;
}

export interface MarketCacheData {
  lastUpdated: string;
  stocks: Record<string, CachedMarketQuote>;
  cryptos: Record<string, CachedMarketQuote>;
}

const STORAGE_KEYS = {
  ACCOUNTS: '@omniwealth_accounts_v3',
  STOCKS: '@omniwealth_stocks_v3',
  CRYPTOS: '@omniwealth_cryptos_v3',
  TRANSACTIONS: '@omniwealth_transactions_v3',
  LIABILITIES: '@omniwealth_liabilities_v3',
  PRIVACY: '@omniwealth_privacy_v3',
  MARKET_CACHE: '@omniwealth_market_cache_v3',
  CRYPTO_WALLETS: '@omniwealth_crypto_wallets_v3',
  CURRENCY: '@omniwealth_currency_v3',
  USD_RATE: '@omniwealth_usd_rate_v3',
  NOTIFICATION_CONFIG: '@omniwealth_notif_config_v3',
  NOTIFICATION_LOGS: '@omniwealth_notif_logs_v3',
};

// Sensitive values are stored in hardware-backed secure storage (Keychain/Keystore)
const SECURE_KEYS = {
  SYNC_SECRET_TOKEN: 'omniwealth_sync_secret_token_v1',
};

export function generateSyncToken(): string {
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
  // 16 bytes from CSPRNG => ~24 chars, base32-style alphabet (vowels removed)
  const randomHex = secureRandomHex(16);
  let token = 'omni_sync_';
  for (let i = 0; i < 24; i++) {
    const byte = parseInt(randomHex.substring(i * 2, i * 2 + 2), 16);
    token += chars.charAt(byte % chars.length);
  }
  return token;
}

const DEFAULT_NOTIFICATION_CONFIG: AutoSyncNotificationConfig = {
  enabled: true,
  autoCommit: true,
  monitoredApps: ['bca', 'mandiri', 'bri', 'bni', 'jago', 'seabank', 'gopay', 'ovo', 'dana', 'shopeepay'],
  clipboardDetection: false,
  internalTransferMatching: true,
  syncSecretToken: '',
};

const DEFAULT_MARKET_CACHE: MarketCacheData = {
  lastUpdated: new Date().toISOString(),
  stocks: {},
  cryptos: {},
};

// ---------------------------------------------------------------------------
// Encrypted persist helpers for financial data in AsyncStorage.
// Transparent migration: legacy plaintext values still parse; new writes are
// always encrypted with the hardware-backed master key.
// ---------------------------------------------------------------------------
let cachedMasterKey: string | null = null;
let resolvingMasterKey: Promise<string> | null = null;
let preloadedRawCache: Map<string, string | null> | null = null;

async function resolveMasterKey(): Promise<string> {
  if (cachedMasterKey) return cachedMasterKey;
  if (!resolvingMasterKey) {
    resolvingMasterKey = SecureStorageService.getOrCreateMasterKey()
      .then((key) => {
        cachedMasterKey = key;
        return key;
      })
      .finally(() => {
        resolvingMasterKey = null;
      });
  }
  return resolvingMasterKey;
}

async function setEncryptedItem(key: string, value: string): Promise<void> {
  if (preloadedRawCache) preloadedRawCache.delete(key);
  const masterKey = await resolveMasterKey();
  const encrypted = encryptPayload(value, masterKey);
  await AsyncStorage.setItem(key, encrypted);
}

async function getDecryptedItem(key: string): Promise<string | null> {
  let raw: string | null | undefined;
  if (preloadedRawCache && preloadedRawCache.has(key)) {
    raw = preloadedRawCache.get(key) ?? null;
    preloadedRawCache.delete(key);
  } else {
    raw = await AsyncStorage.getItem(key);
  }
  if (raw === null) return null;
  // Legacy plaintext values are parsed as-is; encrypted values are decrypted.
  if (!raw.startsWith('enc:v1:')) return raw;
  const masterKey = await resolveMasterKey();
  return decryptPayload(raw, masterKey);
}

export const StorageService = {
  async preloadHydrationCache(): Promise<void> {
    try {
      await resolveMasterKey();
      const multiGet = (AsyncStorage as unknown as { multiGet?: (keys: string[]) => Promise<[string, string | null][]> }).multiGet;
      if (typeof multiGet !== 'function') return;
      const pairs = await multiGet(Object.values(STORAGE_KEYS));
      const map = new Map<string, string | null>();
      for (const [k, v] of pairs) {
        map.set(k, v);
      }
      preloadedRawCache = map;
    } catch {
      preloadedRawCache = null;
    }
  },

  clearHydrationCache(): void {
    preloadedRawCache = null;
  },
  async getAccounts(): Promise<Account[]> {
    try {
      const data = await getDecryptedItem(STORAGE_KEYS.ACCOUNTS);
      if (data) {
        return JSON.parse(data);
      }
      // First run for new user: 0 data
      await setEncryptedItem(STORAGE_KEYS.ACCOUNTS, JSON.stringify(INITIAL_ACCOUNTS));
      return INITIAL_ACCOUNTS;
    } catch {
      return INITIAL_ACCOUNTS;
    }
  },

  async saveAccounts(accounts: Account[]): Promise<void> {
    try {
      await setEncryptedItem(STORAGE_KEYS.ACCOUNTS, JSON.stringify(accounts));
    } catch (e) {
      console.warn('Failed to save accounts to storage:', e);
    }
  },

  async getStocks(): Promise<StockAsset[]> {
    try {
      const data = await getDecryptedItem(STORAGE_KEYS.STOCKS);
      if (data) {
        return JSON.parse(data);
      }
      await setEncryptedItem(STORAGE_KEYS.STOCKS, JSON.stringify(INITIAL_STOCKS));
      return INITIAL_STOCKS;
    } catch {
      return INITIAL_STOCKS;
    }
  },

  async saveStocks(stocks: StockAsset[]): Promise<void> {
    try {
      await setEncryptedItem(STORAGE_KEYS.STOCKS, JSON.stringify(stocks));
    } catch (e) {
      console.warn('Failed to save stocks to storage:', e);
    }
  },

  async getCryptos(): Promise<CryptoAsset[]> {
    try {
      const data = await getDecryptedItem(STORAGE_KEYS.CRYPTOS);
      if (data) {
        return JSON.parse(data);
      }
      await setEncryptedItem(STORAGE_KEYS.CRYPTOS, JSON.stringify(INITIAL_CRYPTOS));
      return INITIAL_CRYPTOS;
    } catch {
      return INITIAL_CRYPTOS;
    }
  },

  async saveCryptos(cryptos: CryptoAsset[]): Promise<void> {
    try {
      await setEncryptedItem(STORAGE_KEYS.CRYPTOS, JSON.stringify(cryptos));
    } catch (e) {
      console.warn('Failed to save cryptos to storage:', e);
    }
  },

  async getCryptoWallets(): Promise<CryptoWallet[]> {
    try {
      const data = await getDecryptedItem(STORAGE_KEYS.CRYPTO_WALLETS);
      if (data) {
        return JSON.parse(data);
      }
      return [];
    } catch {
      return [];
    }
  },

  async saveCryptoWallets(wallets: CryptoWallet[]): Promise<void> {
    try {
      await setEncryptedItem(STORAGE_KEYS.CRYPTO_WALLETS, JSON.stringify(wallets));
    } catch (e) {
      console.warn('Failed to save crypto wallets to storage:', e);
    }
  },

  async getTransactions(): Promise<Transaction[]> {
    try {
      const data = await getDecryptedItem(STORAGE_KEYS.TRANSACTIONS);
      if (data) {
        return JSON.parse(data);
      }
      await setEncryptedItem(STORAGE_KEYS.TRANSACTIONS, JSON.stringify(INITIAL_TRANSACTIONS));
      return INITIAL_TRANSACTIONS;
    } catch {
      return INITIAL_TRANSACTIONS;
    }
  },

  async saveTransactions(transactions: Transaction[]): Promise<void> {
    try {
      await setEncryptedItem(STORAGE_KEYS.TRANSACTIONS, JSON.stringify(transactions));
    } catch (e) {
      console.warn('Failed to save transactions to storage:', e);
    }
  },

  async getLiabilities(): Promise<Liability[]> {
    try {
      const data = await getDecryptedItem(STORAGE_KEYS.LIABILITIES);
      if (data) {
        return JSON.parse(data);
      }
      await setEncryptedItem(STORAGE_KEYS.LIABILITIES, JSON.stringify(INITIAL_LIABILITIES));
      return INITIAL_LIABILITIES;
    } catch {
      return INITIAL_LIABILITIES;
    }
  },

  async saveLiabilities(liabilities: Liability[]): Promise<void> {
    try {
      await setEncryptedItem(STORAGE_KEYS.LIABILITIES, JSON.stringify(liabilities));
    } catch (e) {
      console.warn('Failed to save liabilities to storage:', e);
    }
  },

  async getPrivacyMode(): Promise<boolean> {
    try {
      const data = await AsyncStorage.getItem(STORAGE_KEYS.PRIVACY);
      return data ? JSON.parse(data) : false;
    } catch {
      return false;
    }
  },

  async savePrivacyMode(enabled: boolean): Promise<void> {
    try {
      await AsyncStorage.setItem(STORAGE_KEYS.PRIVACY, JSON.stringify(enabled));
    } catch (e) {
      console.warn('Failed to save privacy mode:', e);
    }
  },

  async getCurrency(): Promise<CurrencyMode> {
    try {
      const data = await AsyncStorage.getItem(STORAGE_KEYS.CURRENCY);
      return data === 'USD' ? 'USD' : 'IDR';
    } catch {
      return 'IDR';
    }
  },

  async saveCurrency(currency: CurrencyMode): Promise<void> {
    try {
      await AsyncStorage.setItem(STORAGE_KEYS.CURRENCY, currency);
    } catch (e) {
      console.warn('Failed to save currency mode:', e);
    }
  },

  async getUsdRate(): Promise<number> {
    try {
      const data = await AsyncStorage.getItem(STORAGE_KEYS.USD_RATE);
      const rate = data ? parseFloat(data) : 16250;
      return rate > 0 ? rate : 16250;
    } catch {
      return 16250;
    }
  },

  async saveUsdRate(rate: number): Promise<void> {
    try {
      await AsyncStorage.setItem(STORAGE_KEYS.USD_RATE, rate.toString());
    } catch (e) {
      console.warn('Failed to save USD exchange rate:', e);
    }
  },

  // -------------------------------------------------------------
  // Offline Market Cache Management
  // -------------------------------------------------------------

  /**
   * Get all cached stock & crypto market data for offline usage
   */
  async getMarketCache(): Promise<MarketCacheData> {
    try {
      const data = await AsyncStorage.getItem(STORAGE_KEYS.MARKET_CACHE);
      if (data) {
        return JSON.parse(data);
      }
      return DEFAULT_MARKET_CACHE;
    } catch {
      return DEFAULT_MARKET_CACHE;
    }
  },

  /**
   * Save complete market cache to storage
   */
  async saveMarketCache(cache: MarketCacheData): Promise<void> {
    try {
      await AsyncStorage.setItem(STORAGE_KEYS.MARKET_CACHE, JSON.stringify(cache));
    } catch (e) {
      console.warn('Failed to save market cache:', e);
    }
  },

  /**
   * Retrieve cached price for a single stock ticker
   */
  async getCachedStockPrice(ticker: string): Promise<CachedMarketQuote | null> {
    try {
      const cache = await this.getMarketCache();
      const cleanTicker = ticker.toUpperCase().endsWith('.JK') ? ticker.toUpperCase() : `${ticker.toUpperCase()}.JK`;
      return cache.stocks[cleanTicker] || null;
    } catch {
      return null;
    }
  },

  /**
   * Retrieve cached price for a single crypto id
   */
  async getCachedCryptoPrice(id: string): Promise<CachedMarketQuote | null> {
    try {
      const cache = await this.getMarketCache();
      return cache.cryptos[id.toLowerCase()] || null;
    } catch {
      return null;
    }
  },

  /**
   * Update market cache with fresh quotes: overwrites old prices and updates timestamp.
   * Cleans out stale records so offline access is fast and up-to-date.
   */
  async updateMarketQuotes(
    newStocks: Record<string, { price: number; change24h: number }>,
    newCryptos: Record<string, { priceIdr: number; change24h: number }>
  ): Promise<MarketCacheData> {
    try {
      const currentCache = await this.getMarketCache();
      const now = new Date().toISOString();

      const updatedStocks = { ...currentCache.stocks };
      for (const [rawTicker, quote] of Object.entries(newStocks)) {
        const cleanTicker = rawTicker.toUpperCase().endsWith('.JK')
          ? rawTicker.toUpperCase()
          : `${rawTicker.toUpperCase()}.JK`;
        updatedStocks[cleanTicker] = {
          price: quote.price,
          change24h: quote.change24h,
          updatedAt: now,
        };
      }

      const updatedCryptos = { ...currentCache.cryptos };
      for (const [id, quote] of Object.entries(newCryptos)) {
        updatedCryptos[id.toLowerCase()] = {
          price: quote.priceIdr,
          change24h: quote.change24h,
          updatedAt: now,
        };
      }

      const updatedCache: MarketCacheData = {
        lastUpdated: now,
        stocks: updatedStocks,
        cryptos: updatedCryptos,
      };

      await this.saveMarketCache(updatedCache);
      return updatedCache;
    } catch (e) {
      console.warn('Failed to update market quotes cache:', e);
      return DEFAULT_MARKET_CACHE;
    }
  },

  /**
   * Prune/clean market cache: deletes cached entries for assets that the user
   * has removed from their portfolio, ensuring obsolete market data is purged.
   */
  async pruneMarketCache(activeTickers: string[], activeCryptoIds: string[]): Promise<void> {
    try {
      const currentCache = await this.getMarketCache();
      const activeCleanTickers = new Set(
        activeTickers.map((t) => (t.toUpperCase().endsWith('.JK') ? t.toUpperCase() : `${t.toUpperCase()}.JK`))
      );
      const activeCleanCryptoIds = new Set(activeCryptoIds.map((c) => c.toLowerCase()));

      const prunedStocks: Record<string, CachedMarketQuote> = {};
      for (const [ticker, quote] of Object.entries(currentCache.stocks)) {
        if (activeCleanTickers.has(ticker)) {
          prunedStocks[ticker] = quote;
        }
      }

      const prunedCryptos: Record<string, CachedMarketQuote> = {};
      for (const [id, quote] of Object.entries(currentCache.cryptos)) {
        if (activeCleanCryptoIds.has(id)) {
          prunedCryptos[id] = quote;
        }
      }

      const prunedCache: MarketCacheData = {
        lastUpdated: currentCache.lastUpdated,
        stocks: prunedStocks,
        cryptos: prunedCryptos,
      };

      await this.saveMarketCache(prunedCache);
    } catch (e) {
      console.warn('Failed to prune market cache:', e);
    }
  },

  /**
   * Completely clear market cache
   */
  async clearMarketCache(): Promise<void> {
    try {
      await AsyncStorage.removeItem(STORAGE_KEYS.MARKET_CACHE);
    } catch (e) {
      console.warn('Failed to clear market cache:', e);
    }
  },

  /**
   * Notification Auto-Sync Config
   */
  async getNotificationConfig(): Promise<AutoSyncNotificationConfig> {
    try {
      const data = await AsyncStorage.getItem(STORAGE_KEYS.NOTIFICATION_CONFIG);
      const MAX_TOKEN_LEN = 64;

      // Known insecure hardcoded legacy tokens that must be replaced
      const INSECURE_LEGACY_TOKENS = ['omni_sec_8f2a99', 'omni_sec_default'];

      const isInsecureToken = (token?: string) =>
        !token || INSECURE_LEGACY_TOKENS.includes(token) || token.length > MAX_TOKEN_LEN;

      let merged: AutoSyncNotificationConfig;
      if (data) {
        const parsed = JSON.parse(data);
        merged = { ...DEFAULT_NOTIFICATION_CONFIG, ...parsed };
      } else {
        merged = { ...DEFAULT_NOTIFICATION_CONFIG };
      }

      // Read the secret token from secure storage (never persisted plaintext in AsyncStorage)
      const secureToken = await SecureStorageService.getItem(SECURE_KEYS.SYNC_SECRET_TOKEN);
      if (secureToken && !isInsecureToken(secureToken)) {
        merged.syncSecretToken = secureToken;
      } else {
        merged.syncSecretToken = generateSyncToken();
        await SecureStorageService.setItem(SECURE_KEYS.SYNC_SECRET_TOKEN, merged.syncSecretToken);
      }

      // Strip the token before writing config to plaintext storage
      const sanitizedConfig = { ...merged };
      delete (sanitizedConfig as any).syncSecretToken;
      await AsyncStorage.setItem(STORAGE_KEYS.NOTIFICATION_CONFIG, JSON.stringify(sanitizedConfig));

      return merged;
    } catch {
      // Never fall back to a hardcoded token on storage failure — regenerate on next launch.
      const freshToken = generateSyncToken();
      try {
        await SecureStorageService.setItem(SECURE_KEYS.SYNC_SECRET_TOKEN, freshToken);
      } catch {}
      return { ...DEFAULT_NOTIFICATION_CONFIG, syncSecretToken: freshToken };
    }
  },

  async saveNotificationConfig(config: AutoSyncNotificationConfig): Promise<void> {
    try {
      if (config.syncSecretToken) {
        // Persist secret token to hardware-backed secure storage
        await SecureStorageService.setItem(SECURE_KEYS.SYNC_SECRET_TOKEN, config.syncSecretToken);
      }

      // Strip the token before writing the rest of the config to plaintext storage
      const sanitizedConfig = { ...config };
      delete (sanitizedConfig as any).syncSecretToken;
      await AsyncStorage.setItem(STORAGE_KEYS.NOTIFICATION_CONFIG, JSON.stringify(sanitizedConfig));
    } catch (e) {
      console.warn('Failed to save notification config:', e);
    }
  },

  /**
   * Notification Logs (recent captured transactions)
   */
  async getNotificationLogs(): Promise<CapturedNotificationLog[]> {
    try {
      const data = await AsyncStorage.getItem(STORAGE_KEYS.NOTIFICATION_LOGS);
      if (data) {
        return JSON.parse(data);
      }
      return [];
    } catch {
      return [];
    }
  },

  async saveNotificationLogs(logs: CapturedNotificationLog[]): Promise<void> {
    try {
      // Store at most 50 recent logs
      await AsyncStorage.setItem(
        STORAGE_KEYS.NOTIFICATION_LOGS,
        JSON.stringify(logs.slice(0, 50))
      );
    } catch (e) {
      console.warn('Failed to save notification logs:', e);
    }
  },

  async addNotificationLog(log: CapturedNotificationLog): Promise<void> {
    try {
      const existing = await this.getNotificationLogs();
      const updated = [log, ...existing].slice(0, 50);
      await this.saveNotificationLogs(updated);
    } catch (e) {
      console.warn('Failed to add notification log:', e);
    }
  },

  async clearNotificationLogs(): Promise<void> {
    try {
      await AsyncStorage.removeItem(STORAGE_KEYS.NOTIFICATION_LOGS);
    } catch (e) {
      console.warn('Failed to clear notification logs:', e);
    }
  },

  /**
   * Reset all storage to 0 data (clean slate for new user)
   */
  async clearAllData(): Promise<void> {
    try {
      await setEncryptedItem(STORAGE_KEYS.ACCOUNTS, JSON.stringify([]));
      await setEncryptedItem(STORAGE_KEYS.STOCKS, JSON.stringify([]));
      await setEncryptedItem(STORAGE_KEYS.CRYPTOS, JSON.stringify([]));
      await setEncryptedItem(STORAGE_KEYS.CRYPTO_WALLETS, JSON.stringify([]));
      await setEncryptedItem(STORAGE_KEYS.TRANSACTIONS, JSON.stringify([]));
      await setEncryptedItem(STORAGE_KEYS.LIABILITIES, JSON.stringify([]));
      await this.clearMarketCache();
    } catch (e) {
      console.warn('Failed to clear data:', e);
    }
  },

  /**
   * Reset to initial seed (0 data)
   */
  async resetToSeed(): Promise<void> {
    return this.clearAllData();
  },

  /**
   * Populate sample demo data for testing & simulation
   */
  async loadDemoData(): Promise<void> {
    try {
      await setEncryptedItem(STORAGE_KEYS.ACCOUNTS, JSON.stringify(DEMO_ACCOUNTS));
      await setEncryptedItem(STORAGE_KEYS.STOCKS, JSON.stringify(DEMO_STOCKS));
      await setEncryptedItem(STORAGE_KEYS.CRYPTOS, JSON.stringify(DEMO_CRYPTOS));
      await setEncryptedItem(STORAGE_KEYS.TRANSACTIONS, JSON.stringify(DEMO_TRANSACTIONS));
      await setEncryptedItem(STORAGE_KEYS.LIABILITIES, JSON.stringify(DEMO_LIABILITIES));
    } catch (e) {
      console.warn('Failed to load demo data:', e);
    }
  },
};
