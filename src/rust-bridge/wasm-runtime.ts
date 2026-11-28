import { OMNIWEALTH_WASM_BASE64 } from './wasm-binary';

interface OmniWasmExports {
  memory: WebAssembly.Memory;
  omni_alloc: (len: number) => number;
  omni_dealloc: (ptr: number, len: number) => void;
  omni_result_ptr: () => number;
  omni_result_len: () => number;
  omni_call_json: (opPtr: number, opLen: number, inPtr: number, inLen: number) => number;
  omni_extract_pdf_bytes: (inPtr: number, inLen: number) => number;
}

const utf8Encoder = typeof TextEncoder !== 'undefined' ? new TextEncoder() : null;
const utf8Decoder = typeof TextDecoder !== 'undefined' ? new TextDecoder('utf-8') : null;

function encodeUtf8(str: string): Uint8Array {
  if (utf8Encoder) {
    return utf8Encoder.encode(str);
  }
  const bytes: number[] = [];
  for (let i = 0; i < str.length; i++) {
    let cp = str.charCodeAt(i);
    if (cp < 0x80) {
      bytes.push(cp);
    } else if (cp < 0x800) {
      bytes.push(0xc0 | (cp >> 6), 0x80 | (cp & 0x3f));
    } else if (cp < 0xd800 || cp >= 0xe000) {
      bytes.push(0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
    } else {
      i++;
      cp = 0x10000 + (((cp & 0x3ff) << 10) | (str.charCodeAt(i) & 0x3ff));
      bytes.push(
        0xf0 | (cp >> 18),
        0x80 | ((cp >> 12) & 0x3f),
        0x80 | ((cp >> 6) & 0x3f),
        0x80 | (cp & 0x3f),
      );
    }
  }
  return new Uint8Array(bytes);
}

function decodeUtf8(bytes: Uint8Array): string {
  if (utf8Decoder) {
    return utf8Decoder.decode(bytes);
  }
  let out = '';
  for (let i = 0; i < bytes.length; ) {
    const b0 = bytes[i++];
    if (b0 < 0x80) {
      out += String.fromCharCode(b0);
    } else if (b0 < 0xe0) {
      out += String.fromCharCode(((b0 & 0x1f) << 6) | (bytes[i++] & 0x3f));
    } else if (b0 < 0xf0) {
      out += String.fromCharCode(((b0 & 0x0f) << 12) | ((bytes[i++] & 0x3f) << 6) | (bytes[i++] & 0x3f));
    } else {
      const cp =
        (((b0 & 0x07) << 18) |
          ((bytes[i++] & 0x3f) << 12) |
          ((bytes[i++] & 0x3f) << 6) |
          (bytes[i++] & 0x3f)) -
        0x10000;
      out += String.fromCharCode(0xd800 + (cp >> 10), 0xdc00 + (cp & 0x3ff));
    }
  }
  return out;
}

function decodeBase64ToBytes(b64: string): Uint8Array | null {
  if (!b64) return null;
  if (typeof Buffer !== 'undefined') {
    return new Uint8Array(Buffer.from(b64, 'base64'));
  }
  if (typeof atob === 'function') {
    const bin = atob(b64);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      arr[i] = bin.charCodeAt(i);
    }
    return arr;
  }
  return null;
}

let wasmExports: OmniWasmExports | null = null;
let asyncInitPromise: Promise<boolean> | null = null;

function bindExports(instance: WebAssembly.Instance): OmniWasmExports {
  return instance.exports as unknown as OmniWasmExports;
}

function tryInitSync(): void {
  if (wasmExports || typeof WebAssembly === 'undefined' || !OMNIWEALTH_WASM_BASE64) {
    return;
  }
  const bytes = decodeBase64ToBytes(OMNIWEALTH_WASM_BASE64);
  if (!bytes || bytes.length === 0) return;

  try {
    const mod = new WebAssembly.Module(bytes as BufferSource);
    const inst = new WebAssembly.Instance(mod, {});
    wasmExports = bindExports(inst);
  } catch {
    // Browsers enforcing async WebAssembly compile limits fall back to background instantiate
    void initRustWasmAsync();
  }
}

tryInitSync();

export async function initRustWasmAsync(): Promise<boolean> {
  if (wasmExports) return true;
  if (typeof WebAssembly === 'undefined' || !OMNIWEALTH_WASM_BASE64) {
    return false;
  }
  if (!asyncInitPromise) {
    asyncInitPromise = (async () => {
      try {
        const bytes = decodeBase64ToBytes(OMNIWEALTH_WASM_BASE64);
        if (!bytes || bytes.length === 0) return false;
        const result = await WebAssembly.instantiate(bytes as BufferSource, {});
        wasmExports = bindExports(result.instance);
        return true;
      } catch {
        return false;
      }
    })();
  }
  return asyncInitPromise;
}

export function isRustWasmActive(): boolean {
  tryInitSync();
  return wasmExports !== null;
}

function readResultUtf8(exp: OmniWasmExports): string {
  const ptr = exp.omni_result_ptr() >>> 0;
  const len = exp.omni_result_len() >>> 0;
  if (len === 0) return '';
  const slice = new Uint8Array(exp.memory.buffer, ptr, len);
  return decodeUtf8(slice);
}

/**
 * Execute a pure core function inside compiled Rust WebAssembly.
 * Returns `undefined` when WebAssembly is unavailable on the host runtime (e.g. Hermes native),
 * allowing callers to fall back transparently to pure TypeScript.
 * Domain errors raised by Rust (`status !== 0`) are re-thrown to match TS contract.
 */
export function callRustJson<T>(op: string, payload: unknown): T | undefined {
  tryInitSync();
  const exp = wasmExports;
  if (!exp) return undefined;

  const opBytes = encodeUtf8(op);
  const inBytes = encodeUtf8(JSON.stringify(payload));
  const opPtr = opBytes.length > 0 ? exp.omni_alloc(opBytes.length) : 0;
  const inPtr = inBytes.length > 0 ? exp.omni_alloc(inBytes.length) : 0;

  let status = 1;
  let resultText = '';
  try {
    if (opPtr !== 0) {
      new Uint8Array(exp.memory.buffer, opPtr, opBytes.length).set(opBytes);
    }
    if (inPtr !== 0) {
      new Uint8Array(exp.memory.buffer, inPtr, inBytes.length).set(inBytes);
    }
    status = exp.omni_call_json(opPtr, opBytes.length, inPtr, inBytes.length);
    resultText = readResultUtf8(exp);
  } finally {
    if (opPtr !== 0) exp.omni_dealloc(opPtr, opBytes.length);
    if (inPtr !== 0) exp.omni_dealloc(inPtr, inBytes.length);
  }

  if (status !== 0) {
    throw new Error(resultText || `Rust WASM error during operation "${op}"`);
  }
  return JSON.parse(resultText) as T;
}

/**
 * Extract readable text from raw PDF binary buffer using Rust `flate2` + PDF scanner.
 * Returns `undefined` if WASM is unavailable on the host runtime.
 */
export function extractPdfTextRust(pdfBytes: Uint8Array): string | undefined {
  tryInitSync();
  const exp = wasmExports;
  if (!exp) return undefined;
  if (pdfBytes.length === 0) return '';

  const inPtr = exp.omni_alloc(pdfBytes.length);
  let status = 1;
  let resultText = '';
  try {
    if (inPtr !== 0) {
      new Uint8Array(exp.memory.buffer, inPtr, pdfBytes.length).set(pdfBytes);
    }
    status = exp.omni_extract_pdf_bytes(inPtr, pdfBytes.length);
    resultText = readResultUtf8(exp);
  } finally {
    if (inPtr !== 0) exp.omni_dealloc(inPtr, pdfBytes.length);
  }

  if (status !== 0) {
    throw new Error(resultText || 'Rust WASM PDF extraction failed');
  }
  return resultText;
}
