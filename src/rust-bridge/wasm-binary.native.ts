// Native Android/iOS (Hermes) runtimes have no WebAssembly global and use pure JS/C-ABI fallbacks.
// Keeping the 1.26 MB web-only WASM base64 blob out of the native bundle dramatically speeds up cold start.
export const OMNIWEALTH_WASM_BYTE_LENGTH = 0;
export const OMNIWEALTH_WASM_BASE64 = '';
