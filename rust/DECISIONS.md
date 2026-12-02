# Architecture Decisions — Rupya Rust Port

## ADR-001: Workspace Terpisah di `rust/`
Seluruh kode Rust ditempatkan di folder khusus [`rust/`](./Cargo.toml) agar terisolasi rapi dari source UI Expo/React Native (`app/`, `src/components/`, `src/theme/`). Prototype awal di `rust-core/` digantikan secara penuh oleh workspace modular di `rust/crates/*`.

## ADR-002: `#![forbid(unsafe_code)]` pada Core Logic
Crate inti [`rupya-core`](./crates/rupya-core/Cargo.toml) melarang `unsafe` secara absolut di level kompiler (`#![forbid(unsafe_code)]`) dan menangani seluruh jalur error dengan `Result` / `Option` tanpa `panic!`/`unwrap` pada fungsi publik.

## ADR-003: Pure-Rust Dependencies untuk Multi-Target (WASM + Android + Desktop)
- Kompresi PDF memakai `flate2` dengan fitur `rust_backend` (`miniz_oxide`), tanpa library C (`zlib-sys`), sehingga bisa di-compile langsung ke `wasm32-unknown-unknown` maupun target Android/Desktop.
- Hash dan enkripsi memakai `sha2` murni + implementasi RFC 2104 HMAC-SHA256 dan mode CTR + Encrypt-then-MAC (`enc:v1:...`) yang identik byte-per-byte dengan `src/utils/crypto.ts`.
- Aritmetika uang memakai fixed-point `i128` dengan skala `10_000` (4 desimal) yang selaras dengan `src/utils/decimal.ts`.

## ADR-004: Zero-CLI Linear-Memory WASM ABI (`rupya-wasm`)
Target Web & Node test suite (`npm test`) menggunakan binary `wasm32-unknown-unknown` standar (`rupya_alloc`, `rupya_dealloc`, `rupya_call_json`, `rupya_extract_pdf_bytes`) tanpa ketergantungan pada CLI `wasm-bindgen`/`wasm-pack`. Bridge TypeScript di `src/rust-bridge/` menyediakan fallback otomatis ke implementasi TypeScript murni jika runtime (misalnya Hermes Android/iOS sebelum integrasi JNI NDK) belum memiliki engine `WebAssembly`.

## ADR-005: Target Native Android/Desktop Siap Pakai (`rupya-ffi`)
Crate [`rupya-ffi`](./crates/rupya-ffi/Cargo.toml) menyediakan antarmuka C-ABI standar untuk library native `.so`/`.dll` pada target `aarch64-linux-android`, `armv7-linux-androideabi`, dan `x86_64-linux-android` saat Android NDK tersedia di lingkungan build/CI.
