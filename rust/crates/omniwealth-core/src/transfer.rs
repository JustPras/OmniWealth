use crate::bank_statement::parse_iso_date_ms;
use crate::types::{Account, BankMutationResult, Transaction};
use regex::Regex;
use serde::{Deserialize, Serialize};
use std::sync::OnceLock;

pub const KNOWN_ADMIN_FEES: [f64; 4] = [1000.0, 2000.0, 2500.0, 6500.0];
pub const DEEPLINK_MAX_AGE_MS: i64 = 5 * 60 * 1000;
pub const INSECURE_DEFAULT_TOKENS: [&str; 3] = ["omni_sec_8f2a99", "omni_sec_default", ""];

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct InternalTransferMatchPlan {
    pub is_matched: bool,
    pub match_type: String,
    pub source_account: Account,
    pub destination_account: Account,
    pub transfer_amount: f64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub fee_amount: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub matched_transaction_id: Option<String>,
    pub consolidated_transaction: Transaction,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub notes: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AutoSyncNotificationConfig {
    pub enabled: bool,
    pub auto_commit: bool,
    pub monitored_apps: Vec<String>,
    pub clipboard_detection: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub internal_transfer_matching: Option<bool>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub sync_secret_token: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DeepLinkValidationResult {
    pub is_valid: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub reason: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub accepted_nonce: Option<String>,
}

fn find_bank_prefer_type(pool: &[&Account], keys: &[&str]) -> Option<Account> {
    pool.iter()
        .find(|a| {
            let nl = a.name.to_lowercase();
            a.account_type == "BANK" && keys.iter().any(|k| nl.contains(k))
        })
        .or_else(|| {
            pool.iter().find(|a| {
                let nl = a.name.to_lowercase();
                keys.iter().any(|k| nl.contains(k))
            })
        })
        .map(|a| (*a).clone())
}

pub fn match_account_by_hint(
    hint: Option<&str>,
    accounts: &[Account],
    exclude_account_id: Option<&str>,
) -> Option<Account> {
    let hint_str = hint?.trim();
    if hint_str.is_empty() {
        return None;
    }
    let lower = hint_str.to_lowercase();

    let pool: Vec<&Account> = match exclude_account_id {
        Some(ex) => accounts.iter().filter(|a| a.id != ex).collect(),
        None => accounts.iter().collect(),
    };

    if let Some(exact) = pool.iter().find(|a| a.name.to_lowercase() == lower) {
        return Some((*exact).clone());
    }

    if lower.contains("kantong nabung") || lower.contains("nabung") {
        if let Some(acc) = pool.iter().find(|a| {
            let nl = a.name.to_lowercase();
            nl.contains("jago") && nl.contains("nabung")
        }) {
            return Some((*acc).clone());
        }
    }
    if lower.contains("kantong belanja") || lower.contains("belanja") {
        if let Some(acc) = pool.iter().find(|a| {
            let nl = a.name.to_lowercase();
            nl.contains("jago") && nl.contains("belanja")
        }) {
            return Some((*acc).clone());
        }
    }
    if lower.contains("kantong utama") || lower.contains("jago utama") {
        if let Some(acc) = pool.iter().find(|a| {
            let nl = a.name.to_lowercase();
            nl.contains("jago") && nl.contains("utama")
        }) {
            return Some((*acc).clone());
        }
    }

    if lower.contains("rdn") || lower.contains("stockbit") || lower.contains("ajaib") {
        if let Some(acc) = pool.iter().find(|a| {
            let nl = a.name.to_lowercase();
            a.account_type == "RDN" || nl.contains("rdn") || nl.contains("stockbit")
        }) {
            return Some((*acc).clone());
        }
    }

    if lower.contains("gopay") || lower.contains("gojek") {
        if let Some(acc) = pool
            .iter()
            .find(|a| a.name.to_lowercase().contains("gopay"))
        {
            return Some((*acc).clone());
        }
    }
    if lower.contains("ovo") {
        if let Some(acc) = pool.iter().find(|a| a.name.to_lowercase().contains("ovo")) {
            return Some((*acc).clone());
        }
    }
    if lower.contains("dana") {
        if let Some(acc) = pool.iter().find(|a| a.name.to_lowercase().contains("dana")) {
            return Some((*acc).clone());
        }
    }
    if lower.contains("shopee") || lower.contains("shopeepay") {
        if let Some(acc) = pool.iter().find(|a| {
            let nl = a.name.to_lowercase();
            nl.contains("shopee") || nl.contains("shopeepay")
        }) {
            return Some((*acc).clone());
        }
    }

    if lower.contains("bca") {
        if let Some(acc) = find_bank_prefer_type(&pool, &["bca"]) {
            return Some(acc);
        }
    }
    if lower.contains("mandiri") || lower.contains("livin") {
        if let Some(acc) = find_bank_prefer_type(&pool, &["mandiri", "livin"]) {
            return Some(acc);
        }
    }
    if lower.contains("bri") || lower.contains("brimo") {
        if let Some(acc) = find_bank_prefer_type(&pool, &["bri", "brimo"]) {
            return Some(acc);
        }
    }
    if lower.contains("bni") {
        if let Some(acc) = find_bank_prefer_type(&pool, &["bni"]) {
            return Some(acc);
        }
    }
    if lower.contains("jago") {
        if let Some(acc) = find_bank_prefer_type(&pool, &["jago"]) {
            return Some(acc);
        }
    }

    pool.iter()
        .find(|a| {
            let nl = a.name.to_lowercase();
            nl.contains(&lower) || lower.contains(&nl)
        })
        .map(|a| (*a).clone())
}

pub fn create_auto_provisioned_account(
    hint: &str,
    id_stamp: i64,
    now_iso: &str,
) -> Option<Account> {
    let lower = hint.to_lowercase().trim().to_string();
    let id = format!("acc-auto-{id_stamp}-rust");

    let build = |name: &str, acc_type: &str, color: &str, icon: &str| Account {
        id: id.clone(),
        name: name.to_string(),
        account_type: acc_type.to_string(),
        account_number: Some("Aktif".to_string()),
        balance: 0.0,
        color: Some(color.to_string()),
        icon: Some(icon.to_string()),
        auto_commit_verified_email: None,
        updated_at: Some(now_iso.to_string()),
        extra: std::collections::BTreeMap::new(),
    };

    if lower.contains("gopay") || lower.contains("gojek") {
        Some(build("GoPay Utama", "E-WALLET", "#00AED6", "wallet"))
    } else if lower.contains("ovo") {
        Some(build("OVO Cash", "E-WALLET", "#4C3494", "wallet"))
    } else if lower.contains("dana") {
        Some(build("DANA Indonesia", "E-WALLET", "#118EEA", "wallet"))
    } else if lower.contains("shopee") || lower.contains("shopeepay") {
        Some(build("ShopeePay", "E-WALLET", "#EE4D2D", "wallet"))
    } else if lower.contains("kantong nabung") || lower.contains("nabung") {
        Some(build(
            "Bank Jago (Kantong Nabung)",
            "BANK",
            "#8B5CF6",
            "smartphone",
        ))
    } else if lower.contains("jago") {
        Some(build(
            "Bank Jago (Kantong Utama)",
            "BANK",
            "#8B5CF6",
            "smartphone",
        ))
    } else if lower.contains("rdn") || lower.contains("stockbit") {
        Some(build("RDN Stockbit", "RDN", "#10B981", "trending-up"))
    } else {
        None
    }
}

pub fn check_direct_single_transfer(
    parsed: &BankMutationResult,
    text: &str,
    accounts: &[Account],
    id_stamp: i64,
    now_iso: &str,
) -> Option<InternalTransferMatchPlan> {
    let lower = text.to_lowercase();
    let is_transfer_action = parsed.tx_type == "TRANSFER"
        || lower.contains("transfer")
        || lower.contains("top up")
        || lower.contains("topup")
        || lower.contains("isi saldo")
        || lower.contains("pindah kantong");

    if !is_transfer_action {
        return None;
    }

    static TOP_UP_RE: OnceLock<Option<Regex>> = OnceLock::new();
    let top_up_re = TOP_UP_RE
        .get_or_init(|| {
            Regex::new(
                r"(?i)\b(?:top\s*up|topup|isi\s*saldo)\s+(?:saldo\s+)?([a-zA-Z0-9\s()&'-]+?)(?:\s+(?:sebesar|rp|idr|dari|via|berhasil|sukses)|$)",
            )
            .ok()
        })
        .as_ref();

    let mut dest_account =
        match_account_by_hint(parsed.destination_hint.as_deref(), accounts, None);
    if dest_account.is_none() {
        if let Some(m) = top_up_re
            .and_then(|re| re.captures(text))
            .and_then(|c| c.get(1))
        {
            let h = m.as_str().trim();
            dest_account = match_account_by_hint(Some(h), accounts, None)
                .or_else(|| create_auto_provisioned_account(h, id_stamp, now_iso));
        }
    }
    if dest_account.is_none() {
        if let Some(m) = parsed.merchant_or_sender.as_deref() {
            if parsed.source_hint.as_deref() != Some(m) {
                dest_account = match_account_by_hint(Some(m), accounts, None);
            }
        }
    }
    if dest_account.is_none() {
        if lower.contains("ke rdn") || lower.contains("top up rdn") || lower.contains("ke stockbit")
        {
            dest_account = accounts
                .iter()
                .find(|a| a.account_type == "RDN")
                .cloned()
                .or_else(|| create_auto_provisioned_account("rdn", id_stamp, now_iso));
        } else if lower.contains("ke gopay") || lower.contains("top up gopay") {
            dest_account = accounts
                .iter()
                .find(|a| a.name.to_lowercase().contains("gopay"))
                .cloned()
                .or_else(|| create_auto_provisioned_account("gopay", id_stamp, now_iso));
        } else if lower.contains("ke ovo") || lower.contains("top up ovo") {
            dest_account = accounts
                .iter()
                .find(|a| a.name.to_lowercase().contains("ovo"))
                .cloned()
                .or_else(|| create_auto_provisioned_account("ovo", id_stamp, now_iso));
        } else if lower.contains("ke dana") || lower.contains("top up dana") {
            dest_account = accounts
                .iter()
                .find(|a| a.name.to_lowercase().contains("dana"))
                .cloned()
                .or_else(|| create_auto_provisioned_account("dana", id_stamp, now_iso));
        } else if lower.contains("ke shopeepay") || lower.contains("top up shopee") {
            dest_account = accounts
                .iter()
                .find(|a| a.name.to_lowercase().contains("shopee"))
                .cloned()
                .or_else(|| create_auto_provisioned_account("shopeepay", id_stamp, now_iso));
        } else if lower.contains("ke kantong nabung") {
            dest_account = accounts
                .iter()
                .find(|a| a.name.to_lowercase().contains("nabung"))
                .cloned()
                .or_else(|| create_auto_provisioned_account("kantong nabung", id_stamp, now_iso));
        } else if lower.contains("ke jago") || lower.contains("ke bank jago") {
            dest_account = accounts
                .iter()
                .find(|a| a.name.to_lowercase().contains("jago"))
                .cloned()
                .or_else(|| create_auto_provisioned_account("jago", id_stamp, now_iso));
        } else if lower.contains("ke bca") || lower.contains("ke rekening bca") {
            dest_account = accounts
                .iter()
                .find(|a| a.name.to_lowercase().contains("bca"))
                .cloned();
        } else if lower.contains("ke mandiri") || lower.contains("ke livin") {
            dest_account = accounts
                .iter()
                .find(|a| a.name.to_lowercase().contains("mandiri"))
                .cloned();
        }
    }

    let exclude_dest = dest_account.as_ref().map(|d| d.id.as_str());
    let mut source_account =
        match_account_by_hint(parsed.source_hint.as_deref(), accounts, exclude_dest);
    if source_account.is_none() {
        source_account = match_account_by_hint(Some(&parsed.bank_name), accounts, exclude_dest);
    }
    if source_account.is_none() {
        if let Some(dest) = &dest_account {
            let bank_lower = parsed.bank_name.to_lowercase();
            source_account = accounts
                .iter()
                .find(|a| a.id != dest.id && a.name.to_lowercase().contains(&bank_lower))
                .cloned();
        }
    }
    if source_account.is_none() && !accounts.is_empty() {
        source_account = accounts
            .iter()
            .find(|a| a.account_type == "BANK")
            .or_else(|| accounts.first())
            .cloned();
    }

    if let (Some(src), Some(dst)) = (source_account, dest_account) {
        if src.id != dst.id {
            let consolidated = Transaction {
                id: format!("tx-transfer-{id_stamp}"),
                account_id: src.id.clone(),
                account_name: Some(src.name.clone()),
                tx_type: "TRANSFER".to_string(),
                amount: parsed.amount,
                category: "Internal Transfer".to_string(),
                description: format!("Transfer {} ➔ {}", src.name, dst.name),
                raw_notification_text: Some(text.to_string()),
                source: "ANDROID_AUTO".to_string(),
                destination_account_id: Some(dst.id.clone()),
                destination_account_name: Some(dst.name.clone()),
                transaction_date: now_iso.to_string(),
                transaction_hash: None,
                is_internal_transfer: Some(true),
                extra: std::collections::BTreeMap::new(),
            };

            return Some(InternalTransferMatchPlan {
                is_matched: true,
                match_type: "DIRECT_SINGLE".to_string(),
                notes: Some(format!(
                    "Direct internal transfer parsed from notification: {} -> {}",
                    src.name, dst.name
                )),
                source_account: src,
                destination_account: dst,
                transfer_amount: parsed.amount,
                fee_amount: None,
                matched_transaction_id: None,
                consolidated_transaction: consolidated,
            });
        }
    }

    None
}

fn mentions_bank(text_lower: &str, account_name: &str) -> bool {
    let acc_lower = account_name.to_lowercase();
    if text_lower.contains(&acc_lower) {
        return true;
    }
    for kw in ["bca", "mandiri", "jago", "bri", "gopay"] {
        if acc_lower.contains(kw) && text_lower.contains(kw) {
            return true;
        }
    }
    false
}

pub fn find_two_legged_match(
    incoming: &BankMutationResult,
    text: &str,
    current_account: &Account,
    recent_transactions: &[Transaction],
    user_accounts: &[Account],
    now_ms: i64,
    window_ms: i64,
) -> Option<InternalTransferMatchPlan> {
    let incoming_is_credit = incoming.tx_type == "INCOME";

    for tx in recent_transactions {
        let tx_ms = parse_iso_date_ms(&tx.transaction_date)?;
        if now_ms - tx_ms > window_ms {
            continue;
        }
        if tx.account_id == current_account.id {
            continue;
        }
        if tx.is_internal_transfer == Some(true) {
            continue;
        }

        let existing_is_debit = tx.tx_type == "EXPENSE" || tx.tx_type == "TRANSFER";
        let existing_is_credit = tx.tx_type == "INCOME";
        if incoming_is_credit && !existing_is_debit {
            continue;
        }
        if !incoming_is_credit && !existing_is_credit {
            continue;
        }

        let diff = (tx.amount - incoming.amount).abs();
        let is_exact = diff == 0.0;
        let is_fee_match = KNOWN_ADMIN_FEES.iter().any(|&f| (f - diff).abs() < 1e-6);
        if !is_exact && !is_fee_match {
            continue;
        }

        let Some(existing_account) = user_accounts.iter().find(|a| a.id == tx.account_id) else {
            continue;
        };

        let incoming_lower = text.to_lowercase();
        let existing_lower = tx
            .raw_notification_text
            .as_deref()
            .unwrap_or(&tx.description)
            .to_lowercase();

        let mentions_existing = mentions_bank(&incoming_lower, &existing_account.name);
        let mentions_incoming = mentions_bank(&existing_lower, &current_account.name);
        let time_diff_ms = (now_ms - tx_ms).abs();

        if mentions_existing || mentions_incoming || (is_exact && time_diff_ms < 5 * 60 * 1000) {
            let (source_account, destination_account) = if incoming_is_credit {
                (existing_account.clone(), current_account.clone())
            } else {
                (current_account.clone(), existing_account.clone())
            };
            let transfer_amount = tx.amount.min(incoming.amount);
            let fee_amount = if is_fee_match { Some(diff) } else { None };
            let raw_merged = format!(
                "{} | {text}",
                tx.raw_notification_text
                    .as_deref()
                    .unwrap_or(&tx.description)
            );

            let consolidated = Transaction {
                id: tx.id.clone(),
                account_id: source_account.id.clone(),
                account_name: Some(source_account.name.clone()),
                tx_type: "TRANSFER".to_string(),
                amount: transfer_amount,
                category: "Internal Transfer".to_string(),
                description: format!(
                    "Transfer {} ➔ {}",
                    source_account.name, destination_account.name
                ),
                raw_notification_text: Some(raw_merged),
                source: "ANDROID_AUTO".to_string(),
                destination_account_id: Some(destination_account.id.clone()),
                destination_account_name: Some(destination_account.name.clone()),
                transaction_date: tx.transaction_date.clone(),
                transaction_hash: None,
                is_internal_transfer: Some(true),
                extra: std::collections::BTreeMap::new(),
            };

            return Some(InternalTransferMatchPlan {
                is_matched: true,
                match_type: if is_fee_match {
                    "FEE_ADJUSTED".to_string()
                } else {
                    "TWO_LEGGED_PAIR".to_string()
                },
                notes: Some(format!(
                    "Two-legged transfer reconciled: {} -> {} (Delta {diff})",
                    source_account.name, destination_account.name
                )),
                source_account,
                destination_account,
                transfer_amount,
                fee_amount,
                matched_transaction_id: Some(tx.id.clone()),
                consolidated_transaction: consolidated,
            });
        }
    }

    None
}

pub fn check_already_reconciled(
    incoming: &BankMutationResult,
    current_account: &Account,
    recent_transactions: &[Transaction],
    now_ms: i64,
    window_ms: i64,
) -> bool {
    for tx in recent_transactions {
        if tx.is_internal_transfer != Some(true) {
            continue;
        }
        let Some(tx_ms) = parse_iso_date_ms(&tx.transaction_date) else {
            continue;
        };
        if now_ms - tx_ms > window_ms {
            continue;
        }
        let same_amount = (tx.amount - incoming.amount).abs() == 0.0;
        let related_acc = tx.destination_account_id.as_deref() == Some(&current_account.id)
            || tx.account_id == current_account.id;
        if same_amount && related_acc {
            return true;
        }
    }
    false
}

/// Deterministic 32-bit JS-equivalent hash for 5-minute duplicate notification throttling.
pub fn compute_notification_hash(text: &str) -> String {
    let clean: String = text
        .to_lowercase()
        .chars()
        .filter(|c| c.is_ascii_alphanumeric())
        .collect();
    let mut hash: i32 = 0;
    for unit in clean.encode_utf16() {
        hash = hash
            .wrapping_shl(5)
            .wrapping_sub(hash)
            .wrapping_add(i32::from(unit));
    }
    format!("hash-{hash}")
}

pub fn validate_deep_link(
    token: Option<&str>,
    text: Option<&str>,
    ts_raw: Option<&str>,
    nonce: Option<&str>,
    config: &AutoSyncNotificationConfig,
    seen_nonces: &[String],
    now_ms: i64,
) -> DeepLinkValidationResult {
    if !config.enabled {
        return DeepLinkValidationResult {
            is_valid: false,
            reason: Some("Sync notifikasi dinonaktifkan oleh pengguna".to_string()),
            accepted_nonce: None,
        };
    }

    let secret = config.sync_secret_token.as_deref().unwrap_or("");
    if secret.is_empty() || INSECURE_DEFAULT_TOKENS.contains(&secret) {
        return DeepLinkValidationResult {
            is_valid: false,
            reason: Some(
                "Token sinkronisasi belum diinisialisasi dengan aman. Buka menu Auto-Sync dan buat token baru.".to_string(),
            ),
            accepted_nonce: None,
        };
    }

    if token != Some(secret) {
        return DeepLinkValidationResult {
            is_valid: false,
            reason: Some("Kunci rahasia sinkronisasi (token) tidak cocok atau hilang".to_string()),
            accepted_nonce: None,
        };
    }

    if text.map(str::trim).unwrap_or("").is_empty() {
        return DeepLinkValidationResult {
            is_valid: false,
            reason: Some("Isi teks notifikasi kosong".to_string()),
            accepted_nonce: None,
        };
    }

    if let Some(ts_str) = ts_raw {
        let Ok(ts) = ts_str.trim().parse::<f64>() else {
            return DeepLinkValidationResult {
                is_valid: false,
                reason: Some("Parameter waktu (ts) tidak valid".to_string()),
                accepted_nonce: None,
            };
        };
        if !ts.is_finite() {
            return DeepLinkValidationResult {
                is_valid: false,
                reason: Some("Parameter waktu (ts) tidak valid".to_string()),
                accepted_nonce: None,
            };
        }
        if ((now_ms as f64) - ts).abs() > DEEPLINK_MAX_AGE_MS as f64 {
            return DeepLinkValidationResult {
                is_valid: false,
                reason: Some("Deep link sudah kedaluwarsa (lebih dari 5 menit)".to_string()),
                accepted_nonce: None,
            };
        }
    }

    let mut accepted_nonce = None;
    if let Some(n) = nonce {
        if n.len() < 8 || n.len() > 128 {
            return DeepLinkValidationResult {
                is_valid: false,
                reason: Some("Parameter nonce tidak valid".to_string()),
                accepted_nonce: None,
            };
        }
        if seen_nonces.iter().any(|s| s == n) {
            return DeepLinkValidationResult {
                is_valid: false,
                reason: Some("Deep link ini sudah pernah diproses (anti-replay)".to_string()),
                accepted_nonce: None,
            };
        }
        accepted_nonce = Some(n.to_string());
    }

    DeepLinkValidationResult {
        is_valid: true,
        reason: None,
        accepted_nonce,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rejects_insecure_and_replayed_deep_links() {
        let cfg = AutoSyncNotificationConfig {
            enabled: true,
            auto_commit: true,
            monitored_apps: vec![],
            clipboard_detection: false,
            internal_transfer_matching: Some(true),
            sync_secret_token: Some("secure_tok_987654321".to_string()),
        };

        let ok = validate_deep_link(
            Some("secure_tok_987654321"),
            Some("QRIS Rp 25.000"),
            Some("1700000000000"),
            Some("nonce123456"),
            &cfg,
            &[],
            1_700_000_001_000,
        );
        assert!(ok.is_valid);

        let replay = validate_deep_link(
            Some("secure_tok_987654321"),
            Some("QRIS Rp 25.000"),
            Some("1700000000000"),
            Some("nonce123456"),
            &cfg,
            &["nonce123456".to_string()],
            1_700_000_002_000,
        );
        assert!(!replay.is_valid);
    }
}
