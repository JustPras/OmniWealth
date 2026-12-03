/**
 * Pure TypeScript SHA-256 Hash Implementation
 * Completely portable across React Native (Hermes/JSC), Browser, Node.js and Jest.
 * Accelerated transparently via compiled Rust WebAssembly (`rupya_wasm`) when available.
 */
import { callRustJson } from '../rust-bridge/wasm-runtime';

function isAsciiString(str: string): boolean {
  for (let i = 0; i < str.length; i++) {
    if (str.charCodeAt(i) > 0x7f) return false;
  }
  return true;
}

function rightRotate(value: number, amount: number): number {
  return (value >>> amount) | (value << (32 - amount));
}

// Precompute SHA-256 constants ONCE at module load instead of every call (huge speedup on Hermes)
const SHA256_H_INIT = new Int32Array(8);
const SHA256_K = new Int32Array(64);
const SHA256_W = new Int32Array(64);
const HEX_TABLE: string[] = new Array(256);

(() => {
  const maxWord = 4294967296;
  let primeCounter = 0;
  for (let candidate = 2; primeCounter < 64; candidate++) {
    let isPrime = true;
    const max = Math.sqrt(candidate);
    for (let factor = 2; factor <= max; factor++) {
      if (candidate % factor === 0) {
        isPrime = false;
        break;
      }
    }
    if (isPrime) {
      if (primeCounter < 8) {
        SHA256_H_INIT[primeCounter] = (Math.pow(candidate, 0.5) * maxWord) | 0;
      }
      SHA256_K[primeCounter] = (Math.pow(candidate, 1 / 3) * maxWord) | 0;
      primeCounter++;
    }
  }
  for (let i = 0; i < 256; i++) {
    HEX_TABLE[i] = (i < 16 ? '0' : '') + i.toString(16);
  }
})();

function hexDigit(code: number): number {
  if (code >= 48 && code <= 57) return code - 48;
  if (code >= 97 && code <= 102) return code - 87;
  if (code >= 65 && code <= 70) return code - 55;
  return 0;
}

function hexToBytes(hex: string): Uint8Array {
  const len = hex.length >> 1;
  const out = new Uint8Array(len);
  for (let i = 0, j = 0; i < len; i++, j += 2) {
    out[i] = (hexDigit(hex.charCodeAt(j)) << 4) | hexDigit(hex.charCodeAt(j + 1));
  }
  return out;
}

function bytesToHex(bytes: Uint8Array): string {
  const parts: string[] = new Array(bytes.length);
  for (let i = 0; i < bytes.length; i++) {
    parts[i] = HEX_TABLE[bytes[i]];
  }
  return parts.join('');
}

function sha256Words(msgByteLen: number, words: Int32Array, wordCount: number): string {
  const hash = new Int32Array(SHA256_H_INIT);
  const w = SHA256_W;
  const k = SHA256_K;

  for (let j = 0; j < wordCount; j += 16) {
    let a = hash[0];
    let b = hash[1];
    let c = hash[2];
    let d = hash[3];
    let e = hash[4];
    let f = hash[5];
    let g = hash[6];
    let h = hash[7];

    for (let i = 0; i < 16; i++) {
      w[i] = words[j + i] | 0;
    }
    for (let i = 16; i < 64; i++) {
      const w15 = w[i - 15];
      const w2 = w[i - 2];
      const s0 = rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3);
      const s1 = rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
    }

    for (let i = 0; i < 64; i++) {
      const s1 = rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + s1 + ch + k[i] + w[i]) | 0;
      const s0 = rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (s0 + maj) | 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) | 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) | 0;
    }

    hash[0] = (hash[0] + a) | 0;
    hash[1] = (hash[1] + b) | 0;
    hash[2] = (hash[2] + c) | 0;
    hash[3] = (hash[3] + d) | 0;
    hash[4] = (hash[4] + e) | 0;
    hash[5] = (hash[5] + f) | 0;
    hash[6] = (hash[6] + g) | 0;
    hash[7] = (hash[7] + h) | 0;
  }

  let result = '';
  for (let i = 0; i < 8; i++) {
    const val = hash[i];
    result +=
      HEX_TABLE[(val >>> 24) & 255] +
      HEX_TABLE[(val >>> 16) & 255] +
      HEX_TABLE[(val >>> 8) & 255] +
      HEX_TABLE[val & 255];
  }
  void msgByteLen;
  return result;
}

function sha256FromBytes(bytes: Uint8Array): string {
  const len = bytes.length;
  const bitLen = len * 8;
  const paddedLen = ((len + 9 + 63) >> 6) << 6;
  const wordCount = paddedLen >> 2;
  const words = new Int32Array(wordCount);

  for (let i = 0; i < len; i++) {
    words[i >> 2] |= bytes[i] << ((3 - (i & 3)) * 8);
  }
  words[len >> 2] |= 0x80 << ((3 - (len & 3)) * 8);
  words[wordCount - 2] = Math.floor(bitLen / 4294967296);
  words[wordCount - 1] = bitLen >>> 0;

  return sha256Words(len, words, wordCount);
}

export function sha256(ascii: string): string {
  if (isAsciiString(ascii)) {
    const rustHash = callRustJson<string>('sha256', { input: ascii });
    if (rustHash !== undefined) return rustHash;
  }

  const len = ascii.length;
  const bitLen = len * 8;
  const paddedLen = ((len + 9 + 63) >> 6) << 6;
  const wordCount = paddedLen >> 2;
  const words = new Int32Array(wordCount);

  for (let i = 0; i < len; i++) {
    words[i >> 2] |= (ascii.charCodeAt(i) & 0xff) << ((3 - (i & 3)) * 8);
  }
  words[len >> 2] |= 0x80 << ((3 - (len & 3)) * 8);
  words[wordCount - 2] = Math.floor(bitLen / 4294967296);
  words[wordCount - 1] = bitLen >>> 0;

  return sha256Words(len, words, wordCount);
}

/**
 * Generate standard Idempotency Hash for RDN transactions
 * Format: SHA-256(accountId + transactionDate + category + netAmount + runningBalance + ticker)
 */
export function generateTransactionHash(params: {
  accountId: string;
  transactionDate: string;
  category: string;
  netAmount: number | string;
  runningBalance?: number | string | null;
  ticker?: string | null;
}): string {
  if (
    isAsciiString(params.accountId) &&
    isAsciiString(params.transactionDate) &&
    isAsciiString(params.category) &&
    (!params.ticker || isAsciiString(params.ticker))
  ) {
    const rustDigest = callRustJson<string>('generateTransactionHash', {
      accountId: params.accountId,
      transactionDate: params.transactionDate,
      category: params.category,
      netAmount: Number(params.netAmount),
      runningBalance:
        params.runningBalance !== undefined && params.runningBalance !== null
          ? Number(params.runningBalance)
          : null,
      ticker: params.ticker ?? null,
    });
    if (rustDigest !== undefined) return rustDigest;
  }

  const normDate = params.transactionDate.split('T')[0];
  const normAmount = Number(params.netAmount).toFixed(2);
  const normBalance =
    params.runningBalance !== undefined && params.runningBalance !== null
      ? Number(params.runningBalance).toFixed(2)
      : 'NONE';
  const normTicker = params.ticker ? params.ticker.trim().toUpperCase() : 'NONE';

  const raw = `${params.accountId}|${normDate}|${params.category.toUpperCase()}|${normAmount}|${normBalance}|${normTicker}`;
  return sha256(raw);
}

/**
 * Compute SHA-256 Checksum for file content
 */
export function computeFileChecksum(content: string): string {
  return sha256(content);
}

const hmacKeyCache = new Map<string, { iPad: Uint8Array; oPad: Uint8Array }>();

function getHmacPads(key: string): { iPad: Uint8Array; oPad: Uint8Array } {
  const cached = hmacKeyCache.get(key);
  if (cached) return cached;

  const BLOCK_SIZE = 64;
  let k = key;
  if (k.length > BLOCK_SIZE) {
    k = sha256(k);
  }
  const iPad = new Uint8Array(BLOCK_SIZE);
  const oPad = new Uint8Array(BLOCK_SIZE);
  for (let i = 0; i < BLOCK_SIZE; i++) {
    const code = i < k.length ? k.charCodeAt(i) & 0xff : 0;
    iPad[i] = code ^ 0x36;
    oPad[i] = code ^ 0x5c;
  }
  if (hmacKeyCache.size > 8) hmacKeyCache.clear();
  const entry = { iPad, oPad };
  hmacKeyCache.set(key, entry);
  return entry;
}

function hmacSha256PureBytes(key: string, message: string): Uint8Array {
  const { iPad, oPad } = getHmacPads(key);
  const msgLen = message.length;
  const innerInput = new Uint8Array(64 + msgLen);
  innerInput.set(iPad, 0);
  for (let i = 0; i < msgLen; i++) {
    innerInput[64 + i] = message.charCodeAt(i) & 0xff;
  }
  const innerHex = sha256FromBytes(innerInput);
  const outerInput = new Uint8Array(64 + 32);
  outerInput.set(oPad, 0);
  for (let i = 0, j = 0; i < 32; i++, j += 2) {
    outerInput[64 + i] = (hexDigit(innerHex.charCodeAt(j)) << 4) | hexDigit(innerHex.charCodeAt(j + 1));
  }
  return hexToBytes(sha256FromBytes(outerInput));
}

/**
 * Pure TypeScript HMAC-SHA256
 */
export function hmacSha256(key: string, message: string): string {
  if (isAsciiString(key) && isAsciiString(message)) {
    const rustMac = callRustJson<string>('hmacSha256', { key, message });
    if (rustMac !== undefined) return rustMac;
  }

  const { iPad, oPad } = getHmacPads(key);
  const msgLen = message.length;
  const innerInput = new Uint8Array(64 + msgLen);
  innerInput.set(iPad, 0);
  for (let i = 0; i < msgLen; i++) {
    innerInput[64 + i] = message.charCodeAt(i) & 0xff;
  }
  const innerHex = sha256FromBytes(innerInput);
  const outerInput = new Uint8Array(64 + 32);
  outerInput.set(oPad, 0);
  for (let i = 0, j = 0; i < 32; i++, j += 2) {
    outerInput[64 + i] = (hexDigit(innerHex.charCodeAt(j)) << 4) | hexDigit(innerHex.charCodeAt(j + 1));
  }
  return sha256FromBytes(outerInput);
}

/**
 * Cryptographically Secure Pseudo-Random Generator (CSPRNG).
 * Uses standard Web Crypto API (globalThis.crypto.getRandomValues) if available
 * (modern Hermes, Node.js 19+, browsers), with deterministic Math.random fallback.
 */
export function secureRandomHex(byteLength: number): string {
  if (typeof globalThis !== 'undefined' && globalThis.crypto && typeof globalThis.crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(byteLength);
    globalThis.crypto.getRandomValues(bytes);
    let hex = '';
    for (let i = 0; i < bytes.length; i++) {
      hex += bytes[i].toString(16).padStart(2, '0');
    }
    return hex;
  }

  // Fallback for older JS engines without global crypto
  const ivChars = '0123456789abcdef';
  let hex = '';
  for (let i = 0; i < byteLength * 2; i++) {
    hex += ivChars.charAt(Math.floor(Math.random() * 16));
  }
  return hex;
}

/**
 * Encrypt a plaintext string using HMAC-SHA256 Keystream (CTR mode) + Encrypt-then-MAC.
 * Output format: enc:v1:<iv_hex>:<ciphertext_hex>:<mac_hex>
 * Portable across Hermes, JSC, V8, Node.js. Zero native C++ dependency.
 */
export function encryptPayload(plaintext: string, masterKey: string): string {
  if (!plaintext) return '';
  if (!masterKey) throw new Error('Master encryption key is required');

  // 1. Generate 16 bytes random IV via CSPRNG
  const ivHex = secureRandomHex(16);

  if (isAsciiString(masterKey)) {
    const rustEnc = callRustJson<string>('encryptPayload', { plaintext, masterKey, ivHex });
    if (rustEnc !== undefined) return rustEnc;
  }

  // 2. Generate keystream via HMAC-SHA256(masterKey, ivHex + counter)
  const utf8Bytes = new TextEncoder().encode(plaintext);
  const outBytes = new Uint8Array(utf8Bytes.length);
  let counter = 0;
  let keystreamBytes: Uint8Array = new Uint8Array(0);
  let keystreamIdx = 0;

  for (let i = 0; i < utf8Bytes.length; i++) {
    if (keystreamIdx >= keystreamBytes.length) {
      keystreamBytes = hmacSha256PureBytes(masterKey, `${ivHex}:${counter++}`);
      keystreamIdx = 0;
    }
    outBytes[i] = utf8Bytes[i] ^ keystreamBytes[keystreamIdx++];
  }

  const cipherHex = bytesToHex(outBytes);
  // 3. Encrypt-then-MAC: HMAC-SHA256(masterKey, ivHex + ":" + cipherHex)
  const mac = hmacSha256(masterKey, `${ivHex}:${cipherHex}`);
  return `enc:v1:${ivHex}:${cipherHex}:${mac}`;
}

/**
 * Decrypt a payload produced by encryptPayload.
 * If the string does NOT start with `enc:v1:`, returns the string as-is (backward compatible with legacy plaintext).
 */
export function decryptPayload(payload: string, masterKey: string): string {
  if (!payload) return '';
  if (!payload.startsWith('enc:v1:')) {
    // Legacy plaintext: return as-is for transparent migration
    return payload;
  }

  if (isAsciiString(masterKey)) {
    const rustPlain = callRustJson<string>('decryptPayload', { payload, masterKey });
    if (rustPlain !== undefined) return rustPlain;
  }

  const parts = payload.split(':');
  if (parts.length !== 5) {
    throw new Error('Invalid encrypted payload format');
  }

  const ivHex = parts[2];
  const cipherHex = parts[3];
  const expectedMac = parts[4];

  // 1. Verify MAC (Constant-time comparison)
  const actualMac = hmacSha256(masterKey, `${ivHex}:${cipherHex}`);
  let diff = actualMac.length ^ expectedMac.length;
  const maxLen = Math.max(actualMac.length, expectedMac.length);
  for (let i = 0; i < maxLen; i++) {
    const a = i < actualMac.length ? actualMac.charCodeAt(i) : 0;
    const b = i < expectedMac.length ? expectedMac.charCodeAt(i) : 0;
    diff |= a ^ b;
  }
  if (diff !== 0) {
    throw new Error('Encrypted payload MAC verification failed (tampered data or wrong key)');
  }

  // 2. Keystream XOR decrypt
  const cipherBytes = hexToBytes(cipherHex);
  const decryptedBytes = new Uint8Array(cipherBytes.length);
  let counter = 0;
  let keystreamBytes: Uint8Array = new Uint8Array(0);
  let keystreamIdx = 0;

  for (let i = 0; i < cipherBytes.length; i++) {
    if (keystreamIdx >= keystreamBytes.length) {
      keystreamBytes = hmacSha256PureBytes(masterKey, `${ivHex}:${counter++}`);
      keystreamIdx = 0;
    }
    decryptedBytes[i] = cipherBytes[i] ^ keystreamBytes[keystreamIdx++];
  }

  // 3. UTF-8 decode
  if (typeof TextDecoder !== 'undefined') {
    return new TextDecoder('utf-8').decode(decryptedBytes);
  }

  let str = '';
  for (let i = 0; i < decryptedBytes.length; ) {
    const b0 = decryptedBytes[i++];
    if (b0 < 0x80) {
      str += String.fromCharCode(b0);
    } else if (b0 < 0xe0) {
      const b1 = decryptedBytes[i++];
      str += String.fromCharCode(((b0 & 0x1f) << 6) | (b1 & 0x3f));
    } else if (b0 < 0xf0) {
      const b1 = decryptedBytes[i++];
      const b2 = decryptedBytes[i++];
      str += String.fromCharCode(((b0 & 0x0f) << 12) | ((b1 & 0x3f) << 6) | (b2 & 0x3f));
    } else {
      const b1 = decryptedBytes[i++];
      const b2 = decryptedBytes[i++];
      const b3 = decryptedBytes[i++];
      let cp =
        ((b0 & 0x07) << 18) |
        ((b1 & 0x3f) << 12) |
        ((b2 & 0x3f) << 6) |
        (b3 & 0x3f);
      cp -= 0x10000;
      str += String.fromCharCode(0xd800 + (cp >> 10), 0xdc00 + (cp & 0x3ff));
    }
  }
  return str;
}
