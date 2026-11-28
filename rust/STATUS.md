# OmniWealth Rust Porting Status

Workspace khusus Rust [`rust/`](./Cargo.toml) aktif dan terhubung ke runtime aplikasi melalui [`src/rust-bridge/wasm-runtime.ts`](../src/rust-bridge/wasm-runtime.ts) (dengan fallback TypeScript otomatis untuk runtime tanpa `WebAssembly`, misalnya Hermes Android/iOS sebelum integrasi JNI NDK).

## Toolchain & Target Terverifikasi
- `rustc 1.99.1` / `cargo 1.99.1`
- Targets terpasang: `x86_64-pc-windows-gnu`, `wasm32-unknown-unknown`, `aarch64-linux-android`, `armv7-linux-androideabi`, `x86_64-linux-android`
- Release WebAssembly artifact: `omniwealth_wasm.wasm` (`1,262,427` bytes) disinkronkan ke `src/rust-bridge/wasm-binary.ts`
- Cross-check FFI Android (`cargo check -p omniwealth-ffi`) lolos untuk `aarch64-linux-android`, `armv7-linux-androideabi`, dan `x86_64-linux-android` (linking binary `.so` membutuhkan Android NDK di host CI/lokal).

## Benchmark Native Release (`omniwealth-cli --release -- --bench`, 5.000 iterasi)
- 5.000x SHA-256 + HMAC-SHA256: `52.561 ms`
- 1.000x Encrypt + Decrypt `enc:v1:`: `75.213 ms`
- 500x Statement Parser + Mutation Parser + Wallet Extractor: `162.423 ms`
