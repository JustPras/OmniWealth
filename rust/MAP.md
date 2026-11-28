# OmniWealth Rust Porting Map

> UI/UX (`app/`, `src/components/`, `src/theme/`, animasi Ring Sweep) tetap 100% di React Native/Expo tanpa perubahan tampilan maupun perilaku.

| Gelombang | Unit / Layanan | Source TypeScript | Modul Rust | Status |
|---|---|---|---|---|
| Wave 1 | Fixed-Point Decimal | `src/utils/decimal.ts` | `omniwealth-core/src/decimal.rs` | Done |
| Wave 1 | Local Vault Crypto & Hash | `src/utils/crypto.ts` | `omniwealth-core/src/crypto.rs` | Done |
| Wave 1 | Liability & Net Worth Math | `src/services/liability-service.ts` | `omniwealth-core/src/liability.rs` | Done |
| Wave 1 | Multi-Chain Wallet Validation/Extract | `src/services/crypto-wallet-service.ts` | `omniwealth-core/src/wallet.rs` | Done |
| Wave 2 | PDF Zlib Stream & Text Extractor | `src/services/pdf-extractor.ts` | `omniwealth-core/src/pdf.rs` | Done |
| Wave 2 | Bank Statement Parser & Reconciler | `src/services/bank-statement-parser-service.ts`, `bank-statement-reconciliation-service.ts` | `omniwealth-core/src/bank_statement.rs` | Done |
| Wave 2 | AI Deterministic Bank & Broker Parser | `src/services/ai-parser.ts` | `omniwealth-core/src/mutation.rs` | Done |
| Wave 2 | Internal Transfer & Deep Link Guard | `src/services/internal-transfer-service.ts`, `notification-sync-service.ts` | `omniwealth-core/src/transfer.rs` | Done |
| Wave 2 | RDN Pipeline (Normalizer, Rules, Commit) | `src/services/rdn-pipeline/*.ts` | `omniwealth-core/src/rdn.rs` | Done |
| Wave 3 | Linear-Memory WASM Engine | `src/rust-bridge/wasm-runtime.ts`, `wasm-binary.ts` | `crates/omniwealth-wasm` | Done |
| Wave 3 | Native C-ABI FFI Library | Android / Desktop | `crates/omniwealth-ffi` | Done |
| Wave 3 | CLI & Parity Benchmark | `rust/scripts/sync-wasm-ts.mjs` | `crates/omniwealth-cli` | Done |
