use crate::types::CryptoNetworkType;
use regex::Regex;
use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::sync::OnceLock;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExtractedWalletAddress {
    pub address: String,
    pub network_type: CryptoNetworkType,
}

fn sui_exact_re() -> Option<&'static Regex> {
    static RE: OnceLock<Option<Regex>> = OnceLock::new();
    RE.get_or_init(|| Regex::new(r"^0x[a-fA-F0-9]{64}$").ok())
        .as_ref()
}

fn evm_exact_re() -> Option<&'static Regex> {
    static RE: OnceLock<Option<Regex>> = OnceLock::new();
    RE.get_or_init(|| Regex::new(r"^0x[a-fA-F0-9]{40}$").ok())
        .as_ref()
}

fn tron_exact_re() -> Option<&'static Regex> {
    static RE: OnceLock<Option<Regex>> = OnceLock::new();
    RE.get_or_init(|| Regex::new(r"^T[1-9A-HJ-NP-Za-km-z]{33}$").ok())
        .as_ref()
}

fn ton_exact_re() -> Option<&'static Regex> {
    static RE: OnceLock<Option<Regex>> = OnceLock::new();
    RE.get_or_init(|| Regex::new(r"^(EQ|UQ)[A-Za-z0-9_-]{46}$").ok())
        .as_ref()
}

fn sol_exact_re() -> Option<&'static Regex> {
    static RE: OnceLock<Option<Regex>> = OnceLock::new();
    RE.get_or_init(|| Regex::new(r"^[1-9A-HJ-NP-Za-km-z]{32,44}$").ok())
        .as_ref()
}

fn btc_exact_re() -> Option<&'static Regex> {
    static RE: OnceLock<Option<Regex>> = OnceLock::new();
    RE.get_or_init(|| Regex::new(r"^(bc1|[13])[a-zA-HJ-NP-Z0-9]{25,62}$").ok())
        .as_ref()
}

fn sui_scan_re() -> Option<&'static Regex> {
    static RE: OnceLock<Option<Regex>> = OnceLock::new();
    RE.get_or_init(|| Regex::new(r"\b0x[a-fA-F0-9]{64}\b").ok())
        .as_ref()
}

fn evm_scan_re() -> Option<&'static Regex> {
    static RE: OnceLock<Option<Regex>> = OnceLock::new();
    RE.get_or_init(|| Regex::new(r"\b0x[a-fA-F0-9]{40}\b").ok())
        .as_ref()
}

fn btc_scan_re() -> Option<&'static Regex> {
    static RE: OnceLock<Option<Regex>> = OnceLock::new();
    RE.get_or_init(|| {
        Regex::new(r"\b(bc1[a-zA-HJ-NP-Z0-9]{25,62}|[13][a-km-zA-HJ-NP-Z1-9]{25,34})\b").ok()
    })
    .as_ref()
}

fn tron_scan_re() -> Option<&'static Regex> {
    static RE: OnceLock<Option<Regex>> = OnceLock::new();
    RE.get_or_init(|| Regex::new(r"\bT[1-9A-HJ-NP-Za-km-z]{33}\b").ok())
        .as_ref()
}

fn ton_scan_re() -> Option<&'static Regex> {
    static RE: OnceLock<Option<Regex>> = OnceLock::new();
    RE.get_or_init(|| Regex::new(r"(?:^|[^A-Za-z0-9_-])((?:EQ|UQ)[A-Za-z0-9_-]{46})(?:$|[^A-Za-z0-9_-])").ok())
        .as_ref()
}

fn sol_scan_re() -> Option<&'static Regex> {
    static RE: OnceLock<Option<Regex>> = OnceLock::new();
    RE.get_or_init(|| Regex::new(r"\b[1-9A-HJ-NP-Za-km-z]{32,44}\b").ok())
        .as_ref()
}

pub fn is_valid_address(address: &str, network_type: Option<&CryptoNetworkType>) -> bool {
    let clean = address.trim();
    if clean.is_empty() {
        return false;
    }

    let is_sui = sui_exact_re().is_some_and(|re| re.is_match(clean));
    let is_evm = evm_exact_re().is_some_and(|re| re.is_match(clean));
    let is_btc = btc_exact_re().is_some_and(|re| re.is_match(clean));
    let is_ton = ton_exact_re().is_some_and(|re| re.is_match(clean));
    let is_tron = tron_exact_re().is_some_and(|re| re.is_match(clean));
    let is_sol = sol_exact_re().is_some_and(|re| re.is_match(clean));

    match network_type {
        Some(CryptoNetworkType::Sui) => is_sui,
        Some(CryptoNetworkType::Evm) => is_evm,
        Some(CryptoNetworkType::Bitcoin) => is_btc,
        Some(CryptoNetworkType::Ton) => is_ton,
        Some(CryptoNetworkType::Tron) => is_tron,
        Some(CryptoNetworkType::Solana) => is_sol,
        None => is_sui || is_evm || is_btc || is_ton || is_tron || is_sol,
    }
}

pub fn detect_network_type(address: &str) -> Option<CryptoNetworkType> {
    let clean = address.trim();
    if sui_exact_re().is_some_and(|re| re.is_match(clean)) {
        return Some(CryptoNetworkType::Sui);
    }
    if evm_exact_re().is_some_and(|re| re.is_match(clean)) {
        return Some(CryptoNetworkType::Evm);
    }
    if btc_exact_re().is_some_and(|re| re.is_match(clean)) {
        return Some(CryptoNetworkType::Bitcoin);
    }
    if ton_exact_re().is_some_and(|re| re.is_match(clean)) {
        return Some(CryptoNetworkType::Ton);
    }
    if tron_exact_re().is_some_and(|re| re.is_match(clean)) {
        return Some(CryptoNetworkType::Tron);
    }
    if sol_exact_re().is_some_and(|re| re.is_match(clean)) {
        return Some(CryptoNetworkType::Solana);
    }
    None
}

pub fn truncate_address(address: &str, lead: usize, tail: usize) -> String {
    let clean = address.trim();
    let chars: Vec<char> = clean.chars().collect();
    if chars.len() <= lead + tail {
        return clean.to_string();
    }
    let prefix: String = chars[..lead].iter().collect();
    let suffix: String = chars[chars.len() - tail..].iter().collect();
    format!("{prefix}...{suffix}")
}

fn push_unique_matches(
    raw: &str,
    re: Option<&Regex>,
    group: usize,
    network_type: CryptoNetworkType,
    seen: &mut HashSet<String>,
    results: &mut Vec<ExtractedWalletAddress>,
) {
    let Some(regex) = re else { return };
    for caps in regex.captures_iter(raw) {
        let Some(m) = caps.get(group) else { continue };
        let addr = m.as_str().to_string();
        if seen.insert(addr.clone()) {
            results.push(ExtractedWalletAddress {
                address: addr,
                network_type: network_type.clone(),
            });
        }
    }
}

pub fn extract_addresses(text: &str) -> Vec<ExtractedWalletAddress> {
    let raw = text.trim();
    if raw.is_empty() {
        return Vec::new();
    }

    let mut seen = HashSet::new();
    let mut results = Vec::new();

    // Order matters: longer/prefixed formats (Sui 64-hex, BTC, TON, TRON T...) before generic Base58 Solana
    push_unique_matches(raw, sui_scan_re(), 0, CryptoNetworkType::Sui, &mut seen, &mut results);
    push_unique_matches(raw, evm_scan_re(), 0, CryptoNetworkType::Evm, &mut seen, &mut results);
    push_unique_matches(raw, btc_scan_re(), 0, CryptoNetworkType::Bitcoin, &mut seen, &mut results);
    push_unique_matches(raw, ton_scan_re(), 1, CryptoNetworkType::Ton, &mut seen, &mut results);
    push_unique_matches(raw, tron_scan_re(), 0, CryptoNetworkType::Tron, &mut seen, &mut results);
    push_unique_matches(raw, sol_scan_re(), 0, CryptoNetworkType::Solana, &mut seen, &mut results);

    results
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn validates_and_detects_multichain_addresses() {
        let evm = "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045";
        let sol = "vines1vzrYbzLMRdu58ou5XTby4qAqVRLmqo36NKPTg";
        let btc = "bc1qxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlh";
        let sui = "0x02a212de6a9dfa3a69e22387acfbafbb1a9e591bd9d636e7895dcfc8de05f331";
        let tron = "TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t";
        let ton = "EQCD39VS5jcptHL8vMjEXrzGaRcCVYto7HUn4bpAOg8xqB2N";

        assert!(is_valid_address(evm, Some(&CryptoNetworkType::Evm)));
        assert!(is_valid_address(sol, Some(&CryptoNetworkType::Solana)));
        assert!(is_valid_address(btc, Some(&CryptoNetworkType::Bitcoin)));
        assert!(is_valid_address(sui, Some(&CryptoNetworkType::Sui)));
        assert!(is_valid_address(tron, Some(&CryptoNetworkType::Tron)));
        assert!(is_valid_address(ton, Some(&CryptoNetworkType::Ton)));

        assert_eq!(detect_network_type(evm), Some(CryptoNetworkType::Evm));
        assert_eq!(detect_network_type(sol), Some(CryptoNetworkType::Solana));
        assert_eq!(detect_network_type(btc), Some(CryptoNetworkType::Bitcoin));
        assert_eq!(detect_network_type(sui), Some(CryptoNetworkType::Sui));
        assert_eq!(detect_network_type(tron), Some(CryptoNetworkType::Tron));
        assert_eq!(detect_network_type(ton), Some(CryptoNetworkType::Ton));
        assert_eq!(truncate_address(evm, 6, 4), "0xd8dA...6045");

        let extracted = extract_addresses(&format!(
            "Send to {evm}, {btc}, {sol}, {sui}, {tron}, and {ton}"
        ));
        assert_eq!(extracted.len(), 6);
        assert!(extracted
            .iter()
            .any(|e| e.network_type == CryptoNetworkType::Sui && e.address == sui));
        assert!(extracted
            .iter()
            .any(|e| e.network_type == CryptoNetworkType::Evm && e.address == evm));
        assert!(extracted
            .iter()
            .any(|e| e.network_type == CryptoNetworkType::Bitcoin && e.address == btc));
        assert!(extracted
            .iter()
            .any(|e| e.network_type == CryptoNetworkType::Ton && e.address == ton));
        assert!(extracted
            .iter()
            .any(|e| e.network_type == CryptoNetworkType::Tron && e.address == tron));
        assert!(extracted
            .iter()
            .any(|e| e.network_type == CryptoNetworkType::Solana && e.address == sol));
    }
}
