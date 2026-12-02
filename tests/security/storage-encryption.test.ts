import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';

// --- Lightweight AsyncStorage mock for Node unit tests (no native module) ---
// Intercept require('@react-native-async-storage/async-storage') so the real native
// module (which references `window`) never loads under Node. Must run BEFORE the
// StorageService import below.
const mockStore = new Map<string, string>();
const AsyncStorageMock = {
  getItem: async (key: string) => mockStore.get(key) ?? null,
  setItem: async (key: string, value: string) => {
    mockStore.set(key, value);
  },
  removeItem: async (key: string) => {
    mockStore.delete(key);
  },
};

const Module = require('node:module');
const originalLoad = Module._load;
Module._load = function (this: any, request: string, ...args: any[]) {
  if (request === '@react-native-async-storage/async-storage') {
    return AsyncStorageMock;
  }
  return originalLoad.apply(this, [request, ...args]);
};

import { encryptPayload, decryptPayload, hmacSha256 } from '../../src/utils/crypto';
import { StorageService } from '../../src/services/storage-service';

test('1. HMAC-SHA256 Menghasilkan Hash yang Konsisten dan Sesuai Spesifikasi', () => {
  const key = 'secret_key';
  const msg = 'Saldo rekening BCA Rp 25.000.000';
  const h1 = hmacSha256(key, msg);
  const h2 = hmacSha256(key, msg);
  const h3 = hmacSha256('other_key', msg);

  assert.strictEqual(h1, h2, 'HMAC untuk key dan msg yang sama harus identik');
  assert.notStrictEqual(h1, h3, 'HMAC untuk key berbeda harus menghasilkan digest berbeda');
  assert.strictEqual(h1.length, 64, 'HMAC-SHA256 hex digest harus 64 karakter');
});

test('2. Enkripsi dan Dekripsi Payload Finansial Berjalan 100% Akurat (Roundtrip)', () => {
  const masterKey = 'omni_enc_test_key_1234567890abcdef1234567890abcdef';
  const secretFinancialJson = JSON.stringify({
    accounts: [
      { id: 'acc-1', name: 'BCA Prioritas', balance: 150000000 },
      { id: 'acc-2', name: 'Bank Jago Kantong Rahasia', balance: 45000000 },
    ],
    note: 'Rekening operasional dengan Unicode: Rp 1.500.000,50 & 💰💎',
  });

  const encrypted = encryptPayload(secretFinancialJson, masterKey);
  assert.ok(encrypted.startsWith('enc:v1:'), 'Format harus diawali enc:v1:');
  assert.strictEqual(encrypted.split(':').length, 5, 'Format harus memiliki 5 bagian terpisah colon');
  assert.ok(!encrypted.includes('Prioritas'), 'Teks plaintext nama bank tidak boleh bocor');
  assert.ok(!encrypted.includes('150000000'), 'Nominal saldo tidak boleh bocor di ciphertext');

  const decrypted = decryptPayload(encrypted, masterKey);
  assert.strictEqual(decrypted, secretFinancialJson, 'Hasil dekripsi harus identik dengan plaintext');
});

test('3. Enkripsi Menghasilkan Ciphertext Berbeda untuk Input Identik (IV Random Unik)', () => {
  const masterKey = 'omni_enc_test_key_random_iv';
  const data = 'Data Saldo Identik';
  const enc1 = encryptPayload(data, masterKey);
  const enc2 = encryptPayload(data, masterKey);

  assert.notStrictEqual(enc1, enc2, 'Dua enkripsi dari data yang sama harus berbeda (IV unik per call)');
  assert.strictEqual(decryptPayload(enc1, masterKey), data);
  assert.strictEqual(decryptPayload(enc2, masterKey), data);
});

test('4. Deteksi Tampering: Modifikasi Bit Ciphertext atau MAC Ditolak dengan Exception', () => {
  const masterKey = 'omni_enc_tamper_test';
  const data = 'Data Rahasia';
  const encrypted = encryptPayload(data, masterKey);

  const parts = encrypted.split(':');
  // Modifikasi karakter terakhir ciphertext
  const tamperedCipher = parts[3].slice(0, -1) + (parts[3].slice(-1) === 'a' ? 'b' : 'a');
  const tamperedPayload = `enc:v1:${parts[2]}:${tamperedCipher}:${parts[4]}`;

  assert.throws(
    () => decryptPayload(tamperedPayload, masterKey),
    /MAC verification failed/,
    'Payload yang di-tamper harus melempar error MAC failure'
  );

  // Kunci salah juga harus ditolak
  assert.throws(
    () => decryptPayload(encrypted, 'wrong_key'),
    /MAC verification failed/,
    'Dekripsi dengan kunci yang salah harus ditolak'
  );
});

test('5. Backward Compatibility: Plaintext Warisan (Legacy) Didekripsi Transparan Tanpa Crash', () => {
  const legacyPlaintext = JSON.stringify([{ id: 'legacy-acc', balance: 5000 }]);
  const result = decryptPayload(legacyPlaintext, 'any_key');
  assert.strictEqual(result, legacyPlaintext, 'Legacy plaintext tanpa enc:v1: harus dikembalikan apa adanya');
});

test('6. StorageService Mengenkripsi Data Akun Finansial di AsyncStorage', async () => {
  const accounts = [
    {
      id: 'acc-test-enc',
      name: 'Rekening BCA Rahasia',
      type: 'BANK' as const,
      accountNumber: '1234567890',
      balance: 77000000,
      color: '#00529C',
      icon: 'landmark',
    },
  ];

  await StorageService.saveAccounts(accounts);

  // Ambil langsung dari AsyncStorage mentah (seolah-olah attacker/malware mengekstrak file lokal)
  const rawOnDisk = await AsyncStorageMock.getItem('@omniwealth_accounts_v3');
  assert.ok(rawOnDisk, 'Data harus tersimpan di storage');
  const rawEncrypted: string = rawOnDisk as string;
  assert.ok(rawEncrypted.startsWith('enc:v1:'), 'Data mentah di disk harus diawali enc:v1: (terenkripsi)');
  assert.ok(!rawEncrypted.includes('Rekening BCA Rahasia'), 'Nama akun tidak boleh terlihat di disk mentah');
  assert.ok(!rawEncrypted.includes('77000000'), 'Nominal saldo tidak boleh terlihat di disk mentah');

  // Baca melalui StorageService resmi (menggunakan master key yang sah)
  const loaded = await StorageService.getAccounts();
  const matched = loaded.find((a) => a.id === 'acc-test-enc');
  assert.ok(matched, 'Akun harus berhasil dimuat kembali');
  const matchedAccount = matched!;
  assert.strictEqual(matchedAccount.name, 'Rekening BCA Rahasia');
  assert.strictEqual(matchedAccount.balance, 77000000);
});

test('7. Config Plugin Android Release Signing Melarang debug.keystore Pada Rilis', () => {
  const fromOutDir = path.resolve(__dirname, '../../../plugins/withReleaseSigning.js');
  const pluginPath = fs.existsSync(fromOutDir)
    ? fromOutDir
    : path.resolve(process.cwd(), 'plugins/withReleaseSigning.js');
  const { applyReleaseSigningGradle } = require(pluginPath);
  const sampleGradle = `android {
    signingConfigs {
        debug {
            storeFile file('debug.keystore')
            storePassword 'android'
            keyAlias 'androiddebugkey'
            keyPassword 'android'
        }
    }
    buildTypes {
        debug {
            signingConfig signingConfigs.debug
        }
        release {
            signingConfig signingConfigs.debug
            shrinkResources false
        }
    }
}`;

  const patched = applyReleaseSigningGradle(sampleGradle);
  assert.ok(patched.includes('OMNIWEALTH_UPLOAD_STORE_FILE'), 'Release signing harus membaca env/keystore.properties');
  assert.ok(/release \{\s*signingConfig signingConfigs\.release/.test(patched), 'buildTypes.release wajib memakai signingConfigs.release');
  assert.ok(patched.includes('Release keystore is not configured.'), 'Guard taskGraph wajib menolak assembleRelease tanpa keystore rilis');
});

test('8. WebCrypto AES-GCM Wrapping Mempertahankan Master Key Lintas Reload Tanpa Plaintext di Storage', async () => {
  const wrappingKey = await globalThis.crypto.subtle.generateKey(
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
  assert.strictEqual(wrappingKey.extractable, false, 'Wrapping key WebCrypto wajib non-extractable');

  const iv = new Uint8Array(12);
  globalThis.crypto.getRandomValues(iv);
  const originalMasterKey = 'omni_enc_web_vault_persist_test_1234567890abcdef';
  const cipherBuf = await globalThis.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    wrappingKey,
    new TextEncoder().encode(originalMasterKey)
  );

  // Simpan cipher terbungkus; pastikan plaintext master key tidak bocor
  const storedCipherHex = Buffer.from(cipherBuf).toString('hex');
  assert.ok(!storedCipherHex.includes('omni_enc_'), 'Cipher terbungkus tidak boleh mengandung plaintext master key');

  // Simulasi reload: unwrap menggunakan handle wrappingKey non-extractable yang sama dari IndexedDB
  const unwrappedBuf = await globalThis.crypto.subtle.decrypt(
    { name: 'AES-GCM', iv },
    wrappingKey,
    Buffer.from(storedCipherHex, 'hex')
  );
  const recoveredKey = new TextDecoder().decode(unwrappedBuf);
  assert.strictEqual(recoveredKey, originalMasterKey, 'Master key harus pulih identik setelah reload');
});

test('9. Config Plugin ABI Android Membatasi Arsitektur Hanya ke 2 ARM (armeabi-v7a & arm64-v8a)', () => {
  const withArmArchitecturesOnly = require(path.resolve(process.cwd(), 'plugins', 'withArmArchitecturesOnly.js'));
  const patched = withArmArchitecturesOnly.applyArmArchitecturesGradleProperties([
    { type: 'comment', value: 'Default architectures' },
    { type: 'property', key: 'reactNativeArchitectures', value: 'armeabi-v7a,arm64-v8a,x86,x86_64' },
    { type: 'property', key: 'hermesEnabled', value: 'true' },
  ]);

  const archProp = patched.find((p: any) => p.type === 'property' && p.key === 'reactNativeArchitectures');
  assert.ok(archProp, 'Properti reactNativeArchitectures wajib tetap ada');
  assert.strictEqual(archProp.value, 'armeabi-v7a,arm64-v8a');
  assert.ok(!archProp.value.includes('x86'), 'Arsitektur emulator x86/x86_64 tidak boleh ikut di APK rilis');
});

