# OmniWealth Domain Glossary (TS <-> Rust)

| Istilah Domain | TypeScript Type / Simbol | Rust Type / Modul | Catatan |
|---|---|---|---|
| Saldo Fixed-Point | `Decimal` (`SCALE = 10000n`) | `Decimal` (`i128`, `SCALE = 10_000`) | Presisi 4 desimal untuk nilai rupiah & saham |
| Payload Terenkripsi | `enc:v1:<iv>:<cipher>:<mac>` | `crypto::encrypt_payload` / `decrypt_payload` | Keystream SHA-256 CTR + HMAC-SHA256 |
| Hash Deduplikasi | `generateTransactionHash` | `crypto::generate_transaction_hash` | 16 hex uppercase (atau hex sha256) sesuai input |
| Ekstraksi PDF | `PDFExtractorService.extractTextFromBuffer` | `pdf::extract_text_from_buffer` | Inflate stream zlib + operator `Tj` / `TJ` |
| Mutasi Bank | `BankStatementParseResult` | `bank_statement::BankStatementParseResult` | Rekonsiliasi `opening + inflow - outflow == closing` |
| Saham / Waran / Rights | `ticker.endsWith('.JK')`, `-W`, `-R` | `rdn::normalize_ticker` | Format IDX `.JK`, contoh `BBRI.JK`, `PJHB-W.JK` |
| Transfer Internal 2-Leg | `InternalTransferMatchPlan` | `transfer::InternalTransferMatchPlan` | Cocokkan nominal identik atau selisih biaya admin |
