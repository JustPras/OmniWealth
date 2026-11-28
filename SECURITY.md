# Kebijakan Keamanan & Audit Privasi — OmniWealth v1.0

OmniWealth v1.0 berlisensi **GNU Affero General Public License v3.0 (`AGPL-3.0-only`)** agar seluruh kode aplikasi mobile, web, mesin Rust, dan fungsi edge dapat diaudit secara terbuka oleh siapa saja.

---

## 1. Jaminan Arsitektur Local-First & Kriptografi

1. **Enkripsi Data Finansial At-Rest (`src/utils/crypto.ts`, `src/services/storage-service.ts`):**
   - Seluruh data akun kas, portofolio saham IDX, kepemilikan kripto, liabilitas, mutasi, dan log sinkronisasi dienkripsi sebelum disimpan di `AsyncStorage` menggunakan skema `enc:v1:<iv_hex>:<ciphertext_hex>:<mac_hex>` (keystream HMAC-SHA256 CTR + Encrypt-then-MAC + verifikasi MAC *constant-time*).
   - `iv_hex` dibangkitkan memakai Web Crypto CSPRNG (`globalThis.crypto.getRandomValues`).
2. **Isolasi Master Key di Hardware Enclave (`src/services/secure-storage-service.ts`):**
   - **Android / iOS:** Master encryption key dan token sinkronisasi disimpan di Android KeyStore / iOS Keychain lewat `expo-secure-store`.
   - **Web:** Master key dibungkus dengan non-extractable Web Crypto `AES-GCM` key yang disimpan di IndexedDB (`omniwealth_secure_vault_v1`).
   - `android:allowBackup="false"` ditegakkan di `app.json` dan `AndroidManifest.xml`.
3. **Mesin Inti Safe Rust (`rust/crates/omniwealth-core`):**
   - Dikompilasi dengan `#![forbid(unsafe_code)]`, tanpa `panic!`/`unwrap()` pada API publik, dan diverifikasi paritasnya terhadap implementasi TypeScript.
4. **Native Android Notification Listener (`OmniNotificationListenerService.kt`):**
   - Menggunakan `NotificationListenerService` bawaan Android tanpa aplikasi perantara (tanpa MacroDroid/Tasker).
   - Hanya membaca notifikasi dari daftar paket bank & e-wallet yang diaktifkan pengguna (`setMonitoredPackages`), dan hanya memprosesnya secara lokal di perangkat.
   - Opsi deep-link lokal (`omniwealth://notification`) dilindungi oleh handshake token acak non-default, batas waktu maksimum 5 menit, dan anti-replay *single-use nonce*.

---

## 2. Matriks Transparansi Jaringan Keluar (Outbound Network Calls)

OmniWealth **tidak** menyertakan SDK analitik, crash tracker pihak ketiga, maupun iklan. Koneksi jaringan keluar hanya terjadi untuk fitur berikut:

| Tujuan Endpoint | File Terkait | Data yang Dikirim | Sifat |
| --- | --- | --- | --- |
| `query1.finance.yahoo.com` | `src/services/market-service.ts` | Simbol ticker saham (mis. `BBCA.JK`) | Harga pasar publik |
| `api.coingecko.com` | `src/services/market-service.ts` | ID koin publik (mis. `bitcoin`) | Harga pasar publik |
| Public RPC EVM / Solana / `blockchain.info` / `blockstream.info` | `src/services/crypto-wallet-service.ts` | **Alamat publik saja** (zero private key / seed phrase) | Saldo on-chain *read-only* |
| Supabase Edge Function `gemini-proxy` | `src/services/gemini-proxy-service.ts`, `supabase/functions/gemini-proxy/index.ts` | Teks/dokumen yang dikirim ke AI OCR/parser | **Opsional** (hanya aktif jika dikonfigurasi via `.env`; tanpa konfigurasi, app berjalan memakai parser deterministik lokal) |

---

## 3. Hasil Audit Keamanan Kode & Dependensi

Pemeriksaan dilakukan pada repo lokal:

- **Pemindaian Secrets & Riwayat Git:** Tidak ditemukan file `.env`, keystore `.jks`/`.keystore`, maupun API key (`AIza...`, token JWT, `storePassword`) pada commit aktif maupun riwayat git.
- **Rust Static Analysis & Unit Tests:** `cargo clippy --all-targets -- -D warnings` lolos dengan **0 peringatan** dan `cargo test` lolos **15/15**.
- **TypeScript & Bridge Tests:** `npx tsc --noEmit` lolos tanpa error dan `npm test` lolos **53/53**.
- **Hardening Izin Android:** Menghapus izin legacy `READ_EXTERNAL_STORAGE` / `WRITE_EXTERNAL_STORAGE` dari konfigurasi manifest karena impor dokumen PDF memakai Storage Access Framework.
- **Hardening Edge Proxy (`gemini-proxy`):** Menambahkan batas ukuran payload dan menghapus kebocoran pesan error mentah (`detail`) pada respons HTTP `502`.
- **Audit Dependensi (`npm audit --omit=dev`):** Advisories yang muncul (`@expo/cli`, `tar`, `node-forge`, `postcss`, `puppeteer-core` di devDependencies, dan dependensi transitif Expo SDK 52) seluruhnya berasal dari tooling bundler/CLI atau rilis mayor Expo SDK — tidak ada kredensial/backdoor yang disuntikkan di kode aplikasi OmniWealth. Peningkatan Expo SDK mayor dijadwalkan terpisah.

---

## 4. Pelaporan Kerentanan

Jika menemukan celah keamanan, potensi kebocoran data, atau bug kriptografi:
1. **Jangan** membuka *public issue* untuk kerentanan yang belum ditambal.
2. Laporkan melalui fitur **GitHub Security Advisories** pada repositori resmi `https://github.com/JustPras/omniwealth/security/advisories/new`.
3. Sertakan langkah reproduksi, versi commit/APK, dan dampak keamanan agar dapat segera diperbaiki beserta rilis checksum SHA-256 terverifikasi.
