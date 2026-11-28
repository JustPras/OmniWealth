# 💎 OmniWealth

### Personal Multi-Asset Wealth & True Net Worth Intelligence

[![Build Native Android APK](https://github.com/JustPras/OmniWealth/actions/workflows/build-native-apk.yml/badge.svg)](https://github.com/JustPras/OmniWealth/actions/workflows/build-native-apk.yml)
[![Platform](https://img.shields.io/badge/Platform-Android%20%7C%20Web-0284C7.svg)](https://github.com/JustPras/OmniWealth)
[![React Native](https://img.shields.io/badge/React%20Native-0.76.9-61DAFB.svg?logo=react&logoColor=white)](https://reactnative.dev/)
[![Expo](https://img.shields.io/badge/Expo-SDK%2052-000020.svg?logo=expo&logoColor=white)](https://expo.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6.svg?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![License](https://img.shields.io/badge/License-AGPL--3.0-2563EB.svg)](LICENSE)

<p align="center">
  <img src="./assets/icon.png" width="120" height="120" alt="OmniWealth icon" />
</p>

OmniWealth is a personal net-worth tracker that unifies bank accounts, e-wallets, Indonesian stocks (IDX) and brokerage cash (RDN), crypto assets, and liabilities in a single balance sheet — wrapped in a *Warm Titanium & Champagne Liquid Glass* interface, with an on-device AI transaction parser and a broker PDF statement reader.

```
True Net Worth = Total Assets (Cash + Stocks + Crypto) − Total Liabilities (Bills + Loans)
```

---

## ✨ Features

OmniWealth is organized around four financial pillars.

### 1. 🏛️ Liquid Cash — Banks & E-Wallets
- **Unified multi-account view:** Indonesian banks (BCA, Mandiri, BRI, BNI, Bank Jago) and e-wallets (GoPay, OVO, DANA, ShopeePay).
- **AI transaction parser (Gemini Flash + regex fallback):** instantly extracts transactions from bank SMS/push notifications or pasted QRIS mutation text — no manual entry.
- **Smart internal-transfer detection:** automatically links transfers between your own accounts so balances are never double-counted.

### 2. 📈 Capital Markets — IDX Stocks & RDN
- **Full IDX coverage:** every listed issuer (`BBCA.JK`, `BMRI.JK`, `TLKM.JK`, …) tracked in **lots** (1 lot = 100 shares).
- **Derivative normalization:** automatic detection of warrants (`-W`, `-W2`) and rights issues (`-R`) with accurate average-buy-price recalculation.
- **In-memory PDF statement parser:** reads official broker *Trade Confirmation* and *Statement of Account* PDFs (Stockbit, IPOT, Ajaib, Mirae) entirely on-device, with FlateDecode stream decompression.
- **RDN cash automation:** stock purchases deduct brokerage cash (RDN) automatically; sales and cash dividends credit it back.

### 3. 🌐 Web3 & Crypto Assets
- **Read-only, non-custodial multi-chain scanner:** paste a public address and OmniWealth reads balances over public RPCs — no private keys or seed phrases, ever.
- **Chains supported:** Ethereum, BSC, Polygon, Arbitrum, and Base (native + ERC-20), plus Solana (SOL + SPL tokens) and Bitcoin.
- **Automatic network detection** from the address format, smart batch extraction of multiple addresses from free text, and real-time IDR/USD valuation with offline fallback.

### 4. 💳 Liabilities & Debt Management
- **Complete obligation tracking:** credit cards, paylater installments, and loans/mortgages.
- **Credit Utilization Ratio (CUR):** early warning when usage exceeds the healthy 30% threshold.
- **Due-date alerts** and **atomic repayment:** paying a bill deducts the source cash account and reduces the outstanding principal in one consistent step.

---

## 🎨 Design System — Warm Titanium & Champagne Liquid Glass

Inspired by Swiss private banking and bullion vaults. Full specification in [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md).

| Token | Specification | Usage |
|---|---|---|
| Canvas / Background | `#0A0A09` (Warm Carbon OLED) | Charcoal-black canvas with a warm tone; OLED-friendly, low eye strain |
| Titanium Spectrum | `#F5F3EF` / `#A39E93` | Brushed natural-titanium accents for typography, labels, iconography |
| Champagne Bullion Gold | `#D4AF37` / `#F2CA50` | Primary jewel color: hero net worth, accents, badges, highlights |
| Asymmetric Specular Rim | 1px top-left specular border | Crystal reflection line, `rgba(212,175,55,0.22)` |
| Quartz & Bullion Glass | `.quartz-card` / `.hero-bullion-card` | Glass cards on `#131311` with asymmetric borders and optical blur |
| Typography | Plus Jakarta Sans & JetBrains Mono | Modern sans paired with tabular-nums monospace for figures |
| Motion | Fluid Circular Arc Draw-on | Loading choreography: 360° gold donut sweep, symmetrical titanium outer arcs, breathing champagne aura glow |
| Brand Mark | *Bullion Nexus* | Pure vector mark in gold & titanium, no solid box |

---

## 🛡️ Security & Privacy

> [!IMPORTANT]
> OmniWealth is built on **Zero Telemetry** and **Local-First Privacy** principles.

- **Zero client secrets:** the Gemini API key is never bundled into the client. All AI inference is proxied through a Supabase Edge Function (`supabase/functions/gemini-proxy`).
- **Encryption at rest:** accounts, transactions, holdings, and liabilities are encrypted locally before being written to `AsyncStorage` (HMAC-SHA256 CTR keystream, encrypt-then-MAC, CSPRNG IVs).
- **Hardware-backed master key:** encryption keys and sync tokens live in the device enclave via `expo-secure-store` (iOS Keychain / Android KeyStore).
- **Native notification auto-sync:** a built-in Android `NotificationListenerService` works 100% on-device (no MacroDroid), and local deep links are protected by secret tokens, single-use nonces, and a 5-minute expiry (anti-replay).
- **Multi-RPC failover:** Web3 balance reads run against clusters of mirrored public nodes with automatic failover on rate limits or timeouts.
- **One-tap Privacy Shield:** instantly masks every figure on screen (`Rp ••••••••`) for use in public spaces.

See [SECURITY.md](SECURITY.md) for the full privacy architecture, outbound-network transparency, and vulnerability reporting.

---

## 🛠️ Tech Stack

- **Framework:** React Native 0.76.9 + Expo SDK 52 (Hermes, New Architecture)
- **Routing:** Expo Router v4 (file-based)
- **Language:** TypeScript 5.7 (strict)
- **Styling:** custom Liquid Glass engine + `expo-blur`
- **Storage:** `AsyncStorage` (encrypted, offline-first) + `expo-secure-store` (hardware enclave)
- **Backend (optional):** Supabase Edge Functions — Gemini proxy only; the app runs fully offline without any API key

### Project Structure

```
omniwealth/
├── app/                            # Expo Router v4 navigation
│   ├── _layout.tsx                 # Root layout, theme controller, ambient background
│   └── (tabs)/                     # Floating capsule bottom bar
│       ├── index.tsx               # Overview dashboard (hero net-worth card, bento grid)
│       ├── accounts.tsx            # Bank cash & AI transaction parsing
│       ├── portfolio.tsx           # IDX stocks, RDN & crypto
│       └── sync.tsx                # Statement ingestion dropzones
├── src/
│   ├── components/                 # Glass cards, loaders, header, form modals
│   ├── constants/                  # Demo data fixtures
│   ├── services/
│   │   ├── ai-parser.ts            # Gemini Flash OCR + deterministic regex engine
│   │   ├── gemini-proxy-service.ts # Edge Function client (no key on device)
│   │   ├── secure-storage-service.ts
│   │   ├── notification-sync-service.ts
│   │   ├── crypto-wallet-service.ts  # Multi-chain read-only wallet scanner
│   │   ├── market-service.ts       # Live tickers & fallback engine
│   │   ├── storage-service.ts      # Offline-first encrypted storage engine
│   │   └── rdn-pipeline/           # PDF extraction, reconciliation, warrant handlers
│   ├── store/wealth-context.tsx    # State management & True Net Worth math
│   ├── theme/                      # Warm Titanium & Champagne Gold tokens
│   ├── types/                      # TypeScript definitions
│   └── utils/                      # Currency formatting, lot math, haptics
├── assets/                         # App icon, adaptive icon, splash, favicon
├── supabase/functions/gemini-proxy/
├── tests/                          # Node.js test suites (11 files)
├── DESIGN_SYSTEM.md
└── .github/workflows/              # CI: native Android APK builds
```

---

## 🧪 Testing

The automated suite uses Node's built-in test runner (`node:test` + `node:assert`) — no heavy test framework. Its 11 suites cover, among others:

- Number parsing (Indonesian & international formats) and bank e-statement reconciliation (BCA, Bank Jago), including corrupted-statement detection
- Multi-chain address validation (EVM, Solana, Bitcoin) and multi-RPC failover
- True Net Worth calculation, credit utilization, and due-date alerts
- Two-legged internal-transfer matching and notification deduplication
- PDF FlateDecode decompression; warrant/rights average-price recalculation
- Financial-data encryption/decryption with tamper detection; deep-link anti-replay validation

```bash
npm test
```

---

## 💻 Getting Started

### Prerequisites
- [Node.js](https://nodejs.org/) v18, v20, or v22
- npm or pnpm
- Expo Go on a phone, or an Android/iOS emulator

### 1. Clone
```bash
git clone https://github.com/JustPras/OmniWealth.git
cd OmniWealth
```

### 2. Environment (optional)
```bash
cp .env.example .env
```
The app works 100% offline without any API key filled in.

### 3. Install dependencies
```bash
npm install --legacy-peer-deps
```

### 4. Run
```bash
# Web preview in the browser
npm run web

# Android (device or emulator)
npm run android

# Test suite
npm test
```

---

## 📱 Download the Android APK

Release APKs are compiled automatically by GitHub Actions:

1. Open the repository's **[Actions](https://github.com/JustPras/OmniWealth/actions)** tab.
2. Select the latest **Build Native Android APK** run.
3. Download the **`OmniWealth-TrueNative-Android-APK`** artifact.
4. Install the `.apk` on your Android device.

---

## ⚖️ License

OmniWealth is open-source software released under the **[GNU AGPL-3.0](LICENSE)**, developed by [@JustPras](https://github.com/JustPras).

All UI code, local cryptography, the native Android notification listener, and the Rust crate are openly auditable in this repository. Contributions are welcome — note that any modification or redistribution (including derived web/server services) must keep the source available under AGPL-3.0.
