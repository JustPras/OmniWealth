# OmniWealth (v1.0)
### *Personal Multi-Asset Wealth & True Net Worth Intelligence*

[![Build Native Android APK](https://github.com/JustPras/OmniWealth/actions/workflows/build-native-apk.yml/badge.svg)](https://github.com/JustPras/OmniWealth/actions/workflows/build-native-apk.yml)
[![JS/TS Tests](https://img.shields.io/badge/JS%2FTS%20Tests-53%2F53%20Passed-248A3D.svg)](https://github.com/JustPras/OmniWealth)
[![Rust Core](https://img.shields.io/badge/Rust%20Core-15%2F15%20%7C%200%20Unsafe-007AFF.svg)](rust/Cargo.toml)
[![Security Audited](https://img.shields.io/badge/Security-Local--First%20%7C%20Audited-248A3D.svg)](SECURITY.md)
[![Platform](https://img.shields.io/badge/Platform-Android%207.0%2B%20%7C%20Web-007AFF.svg)](https://omniwealth-psi.vercel.app)
[![React Native](https://img.shields.io/badge/React%20Native-0.76.9-61DAFB.svg?logo=react&logoColor=white)](https://reactnative.dev/)
[![Expo](https://img.shields.io/badge/Expo-SDK%2052-000020.svg?logo=expo&logoColor=white)](https://expo.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6.svg?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![License](https://img.shields.io/badge/License-AGPL--3.0-007AFF.svg)](LICENSE)

---

<p align="center">
  <img src="./assets/logo-transparent.png" width="128" height="128" alt="OmniWealth Logo" />
</p>

<p align="center">
  <b>Aplikasi pelacak kekayaan bersih (True Net Worth) multi-aset lokal-pertama untuk Android &amp; Web.</b><br/>
  Menyatukan kas perbankan nasional, e-wallet, saham BEI (IDX) dalam satuan lot, dompet kripto multi-chain <i>read-only</i>, dan liabilitas dalam antarmuka <b>Apple Liquid Glass</b> dengan mesin inti <b>Rust</b> (<code>#![forbid(unsafe_code)]</code>).
</p>

<p align="center">
  $$\mathbf{True\ Net\ Worth} = \mathbf{Total\ Aset}\ (\text{Kas} + \text{Saham BEI} + \text{Kripto}) - \mathbf{Total\ Liabilitas}\ (\text{Tagihan} + \text{Utang})$$
</p>

> **Situs Showcase & Unduh APK:** [https://omniwealth-psi.vercel.app](https://omniwealth-psi.vercel.app)

---

## Desain Sistem: Apple Liquid Glass & Grouped Surfaces

OmniWealth mengikuti spesifikasi di [`DESIGN.md`](DESIGN.md) dan [`src/theme/tokens.ts`](src/theme/tokens.ts) — bersih, fokus pada keterbacaan angka finansial, dan otomatis menyesuaikan mode **Terang** dan **Gelap OLED**:

| Token Desain | Mode Terang (`light`) | Mode Gelap (`dark`) | Penerapan |
|---|---|---|---|
| **Canvas** | `#F2F2F7` | `#000000` (OLED) | Latar utama grouped surface yang tenang |
| **Kartu Konten (`card`)** | `#FFFFFF` | `#1C1C1E` | Kartu solid bermargin lega tanpa noise visual |
| **Permukaan Bertingkat (`cardElevated`)** | `#F2F2F7` | `#2C2C2E` | Inset list, sub-baris mutasi, dan sheet modal |
| **Aksen Interaksi (`tint`)** | `#007AFF` | `#0A84FF` | Warna tunggal untuk tombol utama, tab aktif, grafik & titik `Live` |
| **Semantik Kenaikan / Penurunan** | `#248A3D` / `#D70015` | `#30D158` / `#FF453A` | Status profit/utilisasi & liabilitas dengan angka `tabular-nums` |
| **Lapisan Kaca (`glass`)** | `rgba(250,250,252,0.78)` | `rgba(30,30,32,0.78)` | Kapsul navigasi bawah melayang (*floating dock*) & toolbar header |
| **Logo & Transisi Tema** | Style #2 Ring Sweep + Blur-Circle | Style #2 Ring Sweep + Blur-Circle | Animasi busur melingkar SVG dan transisi tema 60fps native driver |

---

## Fitur Utama (4 Pilar Finansial)

### 1. Kas Perbankan, E-Wallet & Transfer Internal
- **Multi-Akun Terpadu:** Kelola rekening bank nasional (BCA, Mandiri, BRImo, BNI, Bank Jago) serta e-wallet (GoPay, OVO, DANA, ShopeePay).
- **Native Notification Auto-Sync (On-Device):** Menggunakan `NotificationListenerService` bawaan Android (`OmniNotificationListenerService.kt`) dengan 1-klik izin notifikasi untuk bank/e-wallet terpilih — tanpa aplikasi perantara seperti MacroDroid dan **tanpa izin SMS**.
- **Anti Pencatatan Ganda:** Mengenali transfer antar rekening pribadi (two-leg match) beserta selisih biaya admin BI-FAST secara otomatis.

### 2. Pasar Modal & Saham BEI (IDX)
- **Dukungan Penuh Ekosistem BEI:** Ticker `.JK` dalam satuan **Lot** (`1 Lot = 100 lembar`), lengkap dengan normalisasi **Waran** (`-W`, `-W2`) dan **Right Issue** (`-R`).
- **Pembaca PDF Statement Lokal:** Mengekstrak PDF *Trade Confirmation* dan *Statement of Account* sekuritas langsung di memori perangkat melalui modul Rust `flate2` / `miniz_oxide` (dekompresi *FlateDecode*) dan rekonsiliasi saldo RDN otomatis.

### 3. Web3 & Dompet Kripto (Read-Only)
- **Tanpa Private Key / Seed Phrase:** Cukup tempel alamat publik EVM (Ethereum & L2), Solana, atau Bitcoin Native.
- **Multi-RPC Failover & Batch Extract:** Membaca beberapa alamat sekaligus dari teks bebas dengan kluster node publik failover serta konversi ke Rupiah/USD.

### 4. Liabilitas, Tagihan & Mode Privasi
- **Kontrol Utilisasi Kredit:** Peringatan otomatis saat rasio pemakaian kartu kredit / PayLater melewati batas sehat `30%` dan pengingat tanggal jatuh tempo.
- **Scrubbing Grafik Hero & Sensor Saldo:** Geser jari pada sparkline kekayaan bersih untuk melihat riwayat historis dengan *haptic feedback*, dan samarkan seluruh nominal (`Rp •••••••`) dengan satu ketukan tombol Sensor.

---

## Keamanan, Privasi & Mesin Rust Lokal

Baca audit teknis dan kebijakan privasi lengkap di [`SECURITY.md`](SECURITY.md):
- **Zero Telemetry & Offline-First:** Tidak ada server pelacak, tidak ada pendaftaran akun cloud, dan tidak ada kunci API klien tersemat di bundle aplikasi.
- **Enkripsi At-Rest (`enc:v1:`):** Seluruh akun, mutasi, dan liabilitas dienkripsi sebelum masuk `AsyncStorage` memakai keystream HMAC-SHA256 CTR + Encrypt-then-MAC (`iv` CSPRNG).
- **Hardware-Backed Key:** Master key disimpan terisolasi di **Android Keystore / iOS Keychain** (`expo-secure-store`), dengan `android:allowBackup="false"`.
- **Safe Rust Core (`rust/crates/omniwealth-core`):** Dikompilasi dengan `#![forbid(unsafe_code)]`, tanpa `panic!`/`unwrap()` pada API publik, tersedia untuk target **WebAssembly** (`omniwealth-wasm`) dan **Android C-ABI** (`omniwealth-ffi`).

---

## Struktur Proyek

```text
OmniWealth/
├── app/                              # File-based Routing (Expo Router v4)
│   ├── _layout.tsx                   # Root layout,ThemeProvider & ThemeBlurOverlay
│   └── (tabs)/                       # Kapsul navigasi bawah melayang (Floating Dock)
│       ├── _layout.tsx               # Bar navigasi kaca & animasi tab
│       ├── index.tsx                 # Tab 1: Ringkasan & Hero Scrubbable Sparkline
│       ├── accounts.tsx              # Tab 2: Kas Bank, E-Wallet & Mutasi
│       ├── portfolio.tsx             # Tab 3: Saham BEI, RDN & Kripto
│       └── sync.tsx                  # Tab 4: Impor PDF & Auto-Sync Notifikasi
├── rust/                             # Workspace Rust (#![forbid(unsafe_code)])
│   └── crates/
│       ├── omniwealth-core/          # Kriptografi CTR+MAC, parser PDF/mutasi, aritmetika i128
│       ├── omniwealth-wasm/          # Target WebAssembly untuk Expo Web / Node parity
│       ├── omniwealth-ffi/           # Target Android C-ABI native library
│       └── omniwealth-cli/           # CLI & benchmark runner
├── plugins/                          # Expo Config Plugins
│   ├── android-notification-sync/    # OmniNotificationListenerService.kt & bridge
│   ├── withNativeNotificationSync.js # Konfigurasi AndroidManifest NotificationListener
│   └── withReleaseSigning.js         # Guard release keystore (menolak debug.keystore)
├── src/
│   ├── components/                   # HeaderBar, ThemeBlurOverlay, LogoLoader, GlassCard, Modals
│   ├── services/                     # Crypto wallet, market feed, RDN PDF pipeline, storage encryption
│   ├── store/                        # WealthProvider & state kalkulasi kekayaan bersih
│   ├── theme/                        # tokens.ts & colors.ts (Apple Liquid Glass Light/OLED Dark)
│   └── utils/                        # Formatter Rp/USD, matematika lot, haptic feedback
├── tests/                            # 53 Node.js unit/parity tests (node:test)
├── DESIGN.md                         # Panduan sistem desain Liquid Glass x Apple Modern
├── SECURITY.md                       # Audit keamanan & kebijakan pelaporan kerentanan
└── .github/workflows/                # CI/CD build APK Android rilis ter-sign
```

---

## Menjalankan & Menguji Secara Lokal

### Prasyarat
- **Node.js** v20+ dan **npm**
- **Rust toolchain** (`cargo`, opsional jika ingin membangun/menguji crate `rust/`)

### Langkah Setup
```bash
git clone https://github.com/JustPras/OmniWealth.git
cd OmniWealth
npm install --legacy-peer-deps
```

### Jalankan Aplikasi & Pengujian
```bash
# Preview mode Web
npm run web

# Jalankan pada perangkat/emulator Android (minSdk Android 7.0+ / API 24)
npm run android

# Jalankan seluruh 53 test JS/TS & paritas WASM
npm test

# Jalankan seluruh 15 unit test Rust & Clippy tanpa peringatan
cargo test --manifest-path rust/Cargo.toml
cargo clippy --manifest-path rust/Cargo.toml --all-targets -- -D warnings
```

---

## Unduh APK Android

- **Lewat Situs Resmi:** Unduh berkas `OmniWealth-v1.0.0-Release.apk` (~85 MB, minimum **Android 7.0+**) beserta checksum `.sha256` di **[omniwealth-psi.vercel.app](https://omniwealth-psi.vercel.app)**.
- **Lewat GitHub Actions:** Buka tab **[Actions](https://github.com/JustPras/OmniWealth/actions)** → pilih run terbaru **Build Native Android APK** → unduh artifact **`OmniWealth-TrueNative-Android-APK`**.

*(Catatan distribusi APK sideload: fitur Auto-Sync notifikasi bawaan mendeklarasikan `BIND_NOTIFICATION_LISTENER_SERVICE` di perangkat lokal; beberapa HP Android dengan Google Play Protect Enhanced Fraud Protection bisa meminta instalasi lewat ADB `adb install` atau distribusi resmi Google Play Console).*

---

## Lisensi Open-Source

Proyek ini berlisensi **[GNU Affero General Public License v3.0 (AGPL-3.0-only)](LICENSE)** oleh **[@JustPras](https://github.com/JustPras)**. Seluruh kode antarmuka, enkripsi, dan mesin Rust terbuka untuk diaudit di repositori ini; baca juga [`SECURITY.md`](SECURITY.md).
