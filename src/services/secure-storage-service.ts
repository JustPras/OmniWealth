// Secure Storage Service:
// - iOS / Android: wraps expo-secure-store (Keychain / Keystore hardware-backed enclave)
// - Web: persists secrets wrapped by a non-extractable Web Crypto AES-GCM key stored in IndexedDB
// - Node / restricted runtimes: falls back cleanly to in-memory session storage

import { secureRandomHex } from '../utils/crypto';

type SecureStoreModule = typeof import('expo-secure-store');

const MASTER_ENCRYPTION_KEY = 'omniwealth_master_encryption_key_v1';
const VAULT_DB_NAME = 'omniwealth_secure_vault_v1';
const VAULT_DB_VERSION = 1;
const STORE_KEYS = 'keys';
const STORE_SECRETS = 'secrets';
const WRAPPING_KEY_ID = 'wrapping_aes_gcm_v1';

interface WrappedSecretRecord {
  iv: number[];
  cipher: number[];
}

const inMemoryFallback: Map<string, string> = new Map();

let nativeSecureStore: SecureStoreModule | null = null;
let nativeChecked = false;
let nativeAvailablePromise: Promise<boolean> | null = null;
let pendingMasterKeyPromise: Promise<string> | null = null;
let vaultDbPromise: Promise<IDBDatabase> | null = null;
let wrappingKeyPromise: Promise<CryptoKey> | null = null;

function getSecureStore(): SecureStoreModule | null {
  if (nativeChecked) return nativeSecureStore;
  nativeChecked = true;
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    nativeSecureStore = require('expo-secure-store') as SecureStoreModule;
  } catch {
    nativeSecureStore = null;
  }
  return nativeSecureStore;
}

async function isNativeSecureStoreAvailable(): Promise<boolean> {
  if (!nativeAvailablePromise) {
    nativeAvailablePromise = (async () => {
      const mod = getSecureStore();
      if (!mod || typeof mod.setItemAsync !== 'function' || typeof mod.getItemAsync !== 'function') {
        return false;
      }
      if (typeof mod.isAvailableAsync === 'function') {
        try {
          return await mod.isAvailableAsync();
        } catch {
          return false;
        }
      }
      return true;
    })();
  }
  return nativeAvailablePromise;
}

function canUseBrowserVault(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.indexedDB !== 'undefined' &&
    typeof globalThis.crypto?.subtle !== 'undefined' &&
    typeof globalThis.crypto?.getRandomValues === 'function'
  );
}

function idbRequest<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB request failed'));
  });
}

function openVaultDb(): Promise<IDBDatabase> {
  if (!vaultDbPromise) {
    vaultDbPromise = new Promise<IDBDatabase>((resolve, reject) => {
      const req = window.indexedDB.open(VAULT_DB_NAME, VAULT_DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_KEYS)) {
          db.createObjectStore(STORE_KEYS);
        }
        if (!db.objectStoreNames.contains(STORE_SECRETS)) {
          db.createObjectStore(STORE_SECRETS);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => {
        vaultDbPromise = null;
        reject(req.error ?? new Error('Failed to open WebCrypto vault DB'));
      };
    });
  }
  return vaultDbPromise;
}

async function getOrCreateWebWrappingKey(db: IDBDatabase): Promise<CryptoKey> {
  if (!wrappingKeyPromise) {
    wrappingKeyPromise = (async () => {
      const readTx = db.transaction(STORE_KEYS, 'readonly');
      const existing = await idbRequest<CryptoKey | undefined>(
        readTx.objectStore(STORE_KEYS).get(WRAPPING_KEY_ID)
      );
      if (existing) {
        return existing;
      }

      // Non-extractable AES-GCM 256-bit key: raw bytes cannot be exported via JavaScript
      const created = await globalThis.crypto.subtle.generateKey(
        { name: 'AES-GCM', length: 256 },
        false,
        ['encrypt', 'decrypt']
      );

      const writeTx = db.transaction(STORE_KEYS, 'readwrite');
      await idbRequest(writeTx.objectStore(STORE_KEYS).put(created, WRAPPING_KEY_ID));
      return created;
    })().catch((err) => {
      wrappingKeyPromise = null;
      throw err;
    });
  }
  return wrappingKeyPromise;
}

async function webVaultSetItem(key: string, value: string): Promise<void> {
  const db = await openVaultDb();
  const wrappingKey = await getOrCreateWebWrappingKey(db);
  const iv = new Uint8Array(12);
  globalThis.crypto.getRandomValues(iv);
  const encoded = new TextEncoder().encode(value);
  const encryptedBuf = await globalThis.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    wrappingKey,
    encoded
  );
  const record: WrappedSecretRecord = {
    iv: Array.from(iv),
    cipher: Array.from(new Uint8Array(encryptedBuf)),
  };
  const tx = db.transaction(STORE_SECRETS, 'readwrite');
  await idbRequest(tx.objectStore(STORE_SECRETS).put(record, key));
}

async function webVaultGetItem(key: string): Promise<string | null> {
  const db = await openVaultDb();
  const tx = db.transaction(STORE_SECRETS, 'readonly');
  const record = await idbRequest<WrappedSecretRecord | undefined>(
    tx.objectStore(STORE_SECRETS).get(key)
  );
  if (!record || !Array.isArray(record.iv) || !Array.isArray(record.cipher)) {
    return null;
  }
  const wrappingKey = await getOrCreateWebWrappingKey(db);
  const decryptedBuf = await globalThis.crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: new Uint8Array(record.iv) },
    wrappingKey,
    new Uint8Array(record.cipher)
  );
  return new TextDecoder().decode(decryptedBuf);
}

async function webVaultDeleteItem(key: string): Promise<void> {
  const db = await openVaultDb();
  const tx = db.transaction(STORE_SECRETS, 'readwrite');
  await idbRequest(tx.objectStore(STORE_SECRETS).delete(key));
}

export const SecureStorageService = {
  /** Master encryption key for app-local financial data. Never persisted plaintext in AsyncStorage. */
  async getOrCreateMasterKey(): Promise<string> {
    if (!pendingMasterKeyPromise) {
      pendingMasterKeyPromise = (async () => {
        const existing = await this.getItem(MASTER_ENCRYPTION_KEY);
        if (existing) return existing;

        const freshKey = `omni_enc_${secureRandomHex(32)}`;
        await this.setItem(MASTER_ENCRYPTION_KEY, freshKey);
        return freshKey;
      })().catch((err) => {
        pendingMasterKeyPromise = null;
        throw err;
      });
    }
    return pendingMasterKeyPromise;
  },

  /**
   * Save a sensitive string (master key, sync secret token) using Keychain/Keystore on native,
   * or a non-extractable WebCrypto key in IndexedDB on browser targets.
   */
  async setItem(key: string, value: string): Promise<void> {
    if (await isNativeSecureStoreAvailable()) {
      try {
        const mod = getSecureStore()!;
        await mod.setItemAsync(key, value, {
          keychainAccessible: (mod as any).AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
        });
        return;
      } catch {
        // Fallback below if native hardware keystore rejects (e.g. unauthenticated emulator)
      }
    }

    if (canUseBrowserVault()) {
      try {
        await webVaultSetItem(key, value);
        inMemoryFallback.set(key, value);
        return;
      } catch {
        // Fall through to in-memory session storage
      }
    }

    inMemoryFallback.set(key, value);
  },

  /**
   * Retrieve a sensitive string from hardware-backed secure storage or WebCrypto IndexedDB vault.
   */
  async getItem(key: string): Promise<string | null> {
    if (await isNativeSecureStoreAvailable()) {
      try {
        const val = await getSecureStore()!.getItemAsync(key);
        if (val !== null) return val;
      } catch {
        // Fall through
      }
    }

    if (canUseBrowserVault()) {
      try {
        const val = await webVaultGetItem(key);
        if (val !== null) {
          inMemoryFallback.set(key, val);
          return val;
        }
      } catch {
        // Tampered or unavailable vault entry
      }
    }

    return inMemoryFallback.get(key) ?? null;
  },

  /**
   * Remove an item from secure storage across all backing stores.
   */
  async deleteItem(key: string): Promise<void> {
    if (key === MASTER_ENCRYPTION_KEY) {
      pendingMasterKeyPromise = null;
    }

    if (await isNativeSecureStoreAvailable()) {
      try {
        await getSecureStore()!.deleteItemAsync(key);
      } catch {
        // Ignore
      }
    }

    if (canUseBrowserVault()) {
      try {
        await webVaultDeleteItem(key);
      } catch {
        // Ignore
      }
    }

    inMemoryFallback.delete(key);
  },
};
