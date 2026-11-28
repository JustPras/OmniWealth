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

fn evm_exact_re() -> Option<&'static Regex> {
    static RE: OnceLock<Option<Regex>> = OnceLock::new();
    RE.get_or_init(|| Regex::new(r"^0x[a-fA-F0-9]{40}$").ok())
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

fn evm_scan_re() -> Option<&'static Regex> {
    static RE: OnceLock<Option<Regex>> = OnceLock::new();
    RE.get_or_init(|| Regex::new(r"0x[a-fA-F0-9]{40}").ok())
        .as_ref()
}

fn btc_scan_re() -> Option<&'static Regex> {
    static RE: OnceLock<Option<Regex>> = OnceLock::new();
    RE.get_or_init(|| {
        Regex::new(r"\b(bc1[a-zA-HJ-NP-Z0-9]{25,62}|[13][a-km-zA-HJ-NP-Z1-9]{25,34})\b").ok()
    })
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

    let is_evm = evm_exact_re().is_some_and(|re| re.is_match(clean));
    let is_sol = sol_exact_re().is_some_and(|re| re.is_match(clean));
    let is_btc = btc_exact_re().is_some_and(|re| re.is_match(clean));

    match network_type {
        Some(CryptoNetworkType::Evm) => is_evm,
        Some(CryptoNetworkType::Solana) => is_sol,
        Some(CryptoNetworkType::Bitcoin) => is_btc,
        None => is_evm || is_sol || is_btc,
    }
}

pub fn detect_network_type(address: &str) -> Option<CryptoNetworkType> {
    let clean = address.trim();
    if evm_exact_re().is_some_and(|re| re.is_match(clean)) {
        return Some(CryptoNetworkType::Evm);
    }
    if btc_exact_re().is_some_and(|re| re.is_match(clean)) {
        return Some(CryptoNetworkType::Bitcoin);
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

pub fn extract_addresses(text: &str) -> Vec<ExtractedWalletAddress> {
    let raw = text.trim();
    if raw.is_empty() {
        return Vec::new();
    }

    let mut seen_evm = HashSet::new();
    let mut evm_matches = Vec::new();
    if let Some(re) = evm_scan_re() {
        for m in re.find_iter(raw) {
            let s = m.as_str().to_string();
            if seen_evm.insert(s.clone()) {
                evm_matches.push(s);
            }
        }
    }

    let mut seen_btc = HashSet::new();
    let mut btc_matches = Vec::new();
    if let Some(re) = btc_scan_re() {
        for m in re.find_iter(raw) {
            let s = m.as_str().to_string();
            if !seen_evm.contains(&s) && seen_btc.insert(s.clone()) {
                btc_matches.push(s);
            }
        }
    }

    let mut seen_sol = HashSet::new();
    let mut sol_matches = Vec::new();
    if let Some(re) = sol_scan_re() {
        for m in re.find_iter(raw) {
            let s = m.as_str().to_string();
            if !seen_evm.contains(&s) && !seen_btc.contains(&s) && seen_sol.insert(s.clone()) {
                sol_matches.push(s);
            }
        }
    }

    let mut results = Vec::with_capacity(evm_matches.len() + sol_matches.len() + btc_matches.len());
    for addr in evm_matches {
        results.push(ExtractedWalletAddress {
            address: addr,
            network_type: CryptoNetworkType::Evm,
        });
    }
    for addr in sol_matches {
        results.push(ExtractedWalletAddress {
            address: addr,
            network_type: CryptoNetworkType::Solana,
        });
    }
    for addr in btc_matches {
        results.push(ExtractedWalletAddress {
            address: addr,
            network_type: CryptoNetworkType::Bitcoin,
        });
    }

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

        assert!(is_valid_address(evm, Some(&CryptoNetworkType::Evm)));
        assert!(is_valid_address(sol, Some(&CryptoNetworkType::Solana)));
        assert!(is_valid_address(btc, Some(&CryptoNetworkType::Bitcoin)));

        assert_eq!(detect_network_type(evm), Some(CryptoNetworkType::Evm));
        assert_eq!(detect_network_type(sol), Some(CryptoNetworkType::Solana));
        assert_eq!(detect_network_type(btc), Some(CryptoNetworkType::Bitcoin));
        assert_eq!(truncate_address(evm, 6, 4), "0xd8dA...6045");

        let extracted = extract_addresses(&format!("Send to {evm}, {btc}, and {sol}"));
        assert_eq!(extracted.len(), 3);
        assert_eq!(extracted[0].network_type, CryptoNetworkType::Evm);
        assert_eq!(extracted[1].network_type, CryptoNetworkType::Solana);
        assert_eq!(extracted[2].network_type, CryptoNetworkType::Bitcoin);
    }
}
