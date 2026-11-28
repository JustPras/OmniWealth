use crate::compile_cached;
use crate::types::{Account, Transaction};
use regex::Regex;
use serde::{Deserialize, Serialize};
use std::sync::OnceLock;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BankStatementMutation {
    pub id: String,
    pub date: String,
    pub raw_date: String,
    pub description: String,
    #[serde(rename = "type")]
    pub tx_type: String,
    pub amount: f64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub balance: Option<f64>,
    pub category: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub is_internal_transfer: Option<bool>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub destination_account_hint: Option<String>,
    pub status: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BankStatementParseResult {
    pub bank_name: String,
    pub account_number: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub account_holder: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub period_start: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub period_end: Option<String>,
    pub currency: String,
    pub opening_balance: f64,
    pub closing_balance: f64,
    pub total_inflow: f64,
    pub total_outflow: f64,
    pub calculated_closing_balance: f64,
    pub discrepancy: f64,
    pub status: String,
    pub mutations: Vec<BankStatementMutation>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub raw_text: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StatementReconciliationOutput {
    pub reconciled_mutations: Vec<BankStatementMutation>,
    pub new_count: usize,
    pub duplicate_count: usize,
}

pub fn parse_number(input: Option<&str>) -> f64 {
    let Some(s) = input else {
        return 0.0;
    };
    let clean: String = s
        .chars()
        .filter(|c| c.is_ascii_digit() || *c == '.' || *c == ',')
        .collect();
    let clean = clean.trim();
    if clean.is_empty() {
        return 0.0;
    }

    let has_comma = clean.contains(',');
    let has_dot = clean.contains('.');

    if has_comma && has_dot {
        let last_comma = clean.rfind(',').unwrap_or(0);
        let last_dot = clean.rfind('.').unwrap_or(0);
        let normalized = if last_comma > last_dot {
            clean.replace('.', "").replace(',', ".")
        } else {
            clean.replace(',', "")
        };
        return normalized.parse::<f64>().unwrap_or(0.0);
    }

    if has_comma {
        if let Some((_, tail)) = clean.rsplit_once(',') {
            if tail.len() == 2 {
                return clean.replace(',', ".").parse::<f64>().unwrap_or(0.0);
            }
        }
        return clean.replace(',', "").parse::<f64>().unwrap_or(0.0);
    }

    if has_dot {
        if let Some((_, tail)) = clean.rsplit_once('.') {
            if tail.len() == 2 {
                return clean.parse::<f64>().unwrap_or(0.0);
            }
        }
        return clean.replace('.', "").parse::<f64>().unwrap_or(0.0);
    }

    clean.parse::<f64>().unwrap_or(0.0)
}

pub fn categorize(desc: &str, tx_type: &str) -> String {
    let lower = desc.to_lowercase();

    if tx_type == "INCOME" {
        if lower.contains("gaji") || lower.contains("salary") || lower.contains("payroll") {
            return "Salary & Freelance".to_string();
        }
        if lower.contains("bunga") || lower.contains("interest") || lower.contains("bagi hasil") {
            return "Interest & Dividends".to_string();
        }
        if lower.contains("cashback") || lower.contains("reward") {
            return "Cashback & Rewards".to_string();
        }
        if lower.contains("dividen") || lower.contains("dividend") {
            return "Interest & Dividends".to_string();
        }
        return "Income".to_string();
    }

    if tx_type == "TRANSFER" {
        if lower.contains("rdn") || lower.contains("stockbit") || lower.contains("ajaib") {
            return "Investment Top-Up".to_string();
        }
        return "Internal Transfer".to_string();
    }

    if lower.contains("biaya adm")
        || lower.contains("adm bulanan")
        || lower.contains("pajak bunga")
        || lower.contains("fee")
    {
        return "Bank Admin & Fees".to_string();
    }
    if lower.contains("kopi")
        || lower.contains("coffee")
        || lower.contains("resto")
        || lower.contains("cafe")
        || lower.contains("makan")
        || lower.contains("gofood")
        || lower.contains("shopeefood")
        || lower.contains("f&b")
    {
        return "Food & Beverage".to_string();
    }
    if lower.contains("grab")
        || lower.contains("gojek")
        || lower.contains("goride")
        || lower.contains("gocar")
        || lower.contains("bensin")
        || lower.contains("pertamina")
        || lower.contains("toll")
        || lower.contains("tol")
        || lower.contains("m-tix")
    {
        return "Transport".to_string();
    }
    if lower.contains("alfamart")
        || lower.contains("indomaret")
        || lower.contains("supermarket")
        || lower.contains("hypermart")
        || lower.contains("market")
    {
        return "Groceries".to_string();
    }
    if lower.contains("pln")
        || lower.contains("listrik")
        || lower.contains("pdam")
        || lower.contains("pulsa")
        || lower.contains("paket data")
        || lower.contains("telkom")
        || lower.contains("indihome")
    {
        return "Bills & Utilities".to_string();
    }

    "Shopping".to_string()
}

pub fn normalize_statement_date(raw_date: &str, default_year: i32) -> String {
    if raw_date.contains('/') {
        let parts: Vec<&str> = raw_date.split('/').collect();
        if parts.len() >= 2 {
            let day = format!("{:0>2}", parts[0]);
            let month = format!("{:0>2}", parts[1]);
            let year = match parts.get(2).copied() {
                Some(y) if y.len() == 2 => format!("20{y}"),
                Some(y) if !y.is_empty() => y.to_string(),
                _ => default_year.to_string(),
            };
            return format!("{year}-{month}-{day}");
        }
    }

    if raw_date.contains('-') && raw_date.len() == 10 {
        return raw_date.to_string();
    }

    let words: Vec<&str> = raw_date.split_whitespace().collect();
    if words.len() >= 2 {
        let day = format!("{:0>2}", words[0]);
        let mon_key: String = words[1].to_lowercase().chars().take(3).collect();
        let month = match mon_key.as_str() {
            "jan" => "01",
            "feb" => "02",
            "mar" => "03",
            "apr" => "04",
            "mei" | "may" => "05",
            "jun" => "06",
            "jul" => "07",
            "agu" | "aug" => "08",
            "sep" => "09",
            "okt" | "oct" => "10",
            "nov" => "11",
            "des" | "dec" => "12",
            _ => "01",
        };
        let year = words
            .get(2)
            .copied()
            .filter(|y| !y.is_empty())
            .map(|y| y.to_string())
            .unwrap_or_else(|| default_year.to_string());
        return format!("{year}-{month}-{day}");
    }

    format!("{default_year}-01-01")
}

pub fn parse_bank_statement(
    raw_text: &str,
    default_year: i32,
    id_stamp: i64,
) -> BankStatementParseResult {
    let text = raw_text.trim();
    let lower = text.to_lowercase();

    let raw_lines: Vec<&str> = text
        .lines()
        .map(str::trim)
        .filter(|l| !l.is_empty())
        .collect();
    let title_lines = raw_lines
        .iter()
        .take(3)
        .copied()
        .collect::<Vec<_>>()
        .join(" ")
        .to_lowercase();

    let mut bank_name = "BCA Tahapan".to_string();
    if title_lines.contains("jago") || title_lines.contains("kantong") {
        bank_name = if lower.contains("nabung") {
            "Bank Jago (Kantong Nabung)".to_string()
        } else {
            "Bank Jago (Kantong Utama)".to_string()
        };
    } else if title_lines.contains("mandiri") || title_lines.contains("livin") {
        bank_name = "Mandiri Livin'".to_string();
    } else if title_lines.contains("bca") || title_lines.contains("tahapan") {
        bank_name = "BCA Tahapan".to_string();
    } else if title_lines.contains("brimo")
        || title_lines.contains("bri")
        || title_lines.contains("bank rakyat indonesia")
    {
        bank_name = "BRImo".to_string();
    } else if title_lines.contains("bni") {
        bank_name = "BNI Mobile".to_string();
    } else {
        let mut candidates: Vec<(&str, usize)> = [
            ("BCA Tahapan", lower.find("bca")),
            ("Bank Jago (Kantong Utama)", lower.find("jago")),
            ("Mandiri Livin'", lower.find("mandiri")),
            ("BRImo", lower.find("bri")),
        ]
        .into_iter()
        .filter_map(|(name, idx)| idx.map(|i| (name, i)))
        .collect();
        candidates.sort_by_key(|(_, idx)| *idx);
        if let Some((earliest, _)) = candidates.first() {
            bank_name = (*earliest).to_string();
        }
    }

    static ACC_RE1: OnceLock<Option<Regex>> = OnceLock::new();
    static ACC_RE2: OnceLock<Option<Regex>> = OnceLock::new();
    let mut account_number = "Aktif".to_string();
    if let Some(caps) = compile_cached(
        &ACC_RE1,
        r"(?i)(?:no\.?\s*rekening|nomor\s*kantong|account\s*no|rekening)\s*[:\s]+([0-9]{8,16})",
    )
    .and_then(|re| re.captures(text))
    .or_else(|| compile_cached(&ACC_RE2, r"\b([0-9]{10,13})\b").and_then(|re| re.captures(text)))
    {
        if let Some(m) = caps.get(1) {
            account_number = m.as_str().trim().to_string();
        }
    }

    static NAME_RE: OnceLock<Option<Regex>> = OnceLock::new();
    static NAME_STRIP_RE: OnceLock<Option<Regex>> = OnceLock::new();
    let account_holder = compile_cached(
        &NAME_RE,
        r"(?i)(?:nama\s*nasabah|nama|account\s*holder|kantong)\s*[:\s]+([^\n\r]+)",
    )
    .and_then(|re| re.captures(text))
    .and_then(|caps| caps.get(1))
    .map(|m| {
        let s = m.as_str();
        let stripped = compile_cached(
            &NAME_STRIP_RE,
            r"(?i)(?:no\.?\s*rekening|nomor|periode|saldo).*",
        )
        .map(|re| re.replace(s, "").into_owned())
        .unwrap_or_else(|| s.to_string());
        stripped.trim().to_string()
    });

    static PERIOD_RE: OnceLock<Option<Regex>> = OnceLock::new();
    static PERIOD_SPLIT_RE: OnceLock<Option<Regex>> = OnceLock::new();
    let mut period_start: Option<String> = None;
    let mut period_end: Option<String> = None;
    if let Some(p) = compile_cached(&PERIOD_RE, r"(?i)(?:periode|period)\s*[:\s]+([^\n\r]+)")
        .and_then(|re| re.captures(text))
        .and_then(|caps| caps.get(1))
    {
        let p_str = p.as_str().trim();
        let split: Vec<&str> = match compile_cached(&PERIOD_SPLIT_RE, r"(?i)\s*-\s*|\s*s/d\s*") {
            Some(re) => re.split(p_str).collect(),
            None => vec![p_str],
        };
        if split.len() >= 2 {
            period_start = Some(split[0].trim().to_string());
            period_end = Some(split[1].trim().to_string());
        } else {
            period_start = Some(p_str.to_string());
        }
    }

    static OPEN_RE: OnceLock<Option<Regex>> = OnceLock::new();
    static CLOSE_RE: OnceLock<Option<Regex>> = OnceLock::new();
    let mut opening_balance = compile_cached(
        &OPEN_RE,
        r"(?i)saldo\s*awal\s*[:\s]+(?:rp\.?\s*)?([0-9.,]+)",
    )
    .and_then(|re| re.captures(text))
    .and_then(|c| c.get(1))
    .map(|m| parse_number(Some(m.as_str())))
    .unwrap_or(0.0);

    let mut closing_balance = compile_cached(
        &CLOSE_RE,
        r"(?i)saldo\s*akhir\s*[:\s]+(?:rp\.?\s*)?([0-9.,]+)",
    )
    .and_then(|re| re.captures(text))
    .and_then(|c| c.get(1))
    .map(|m| parse_number(Some(m.as_str())))
    .unwrap_or(0.0);

    static BCA_RE: OnceLock<Option<Regex>> = OnceLock::new();
    static MANDIRI_RE: OnceLock<Option<Regex>> = OnceLock::new();
    static JAGO_RE: OnceLock<Option<Regex>> = OnceLock::new();
    static GENERIC_RE: OnceLock<Option<Regex>> = OnceLock::new();

    let mut mutations: Vec<BankStatementMutation> = Vec::new();
    for line in &raw_lines {
        if let Some(m) = compile_cached(
            &BCA_RE,
            r"(?i)^(\d{2}/\d{2}(?:/\d{4})?)\s+(.+?)\s+(CR|DB|D|K)\s+([0-9.,]+)(?:\s+([0-9.,]+))?$",
        )
        .and_then(|re| re.captures(line))
        {
            let raw_date = m.get(1).map(|x| x.as_str()).unwrap_or("");
            let desc = m.get(2).map(|x| x.as_str().trim()).unwrap_or("");
            let ind = m
                .get(3)
                .map(|x| x.as_str().to_uppercase())
                .unwrap_or_default();
            let amt = parse_number(m.get(4).map(|x| x.as_str()));
            let bal = m.get(5).map(|x| parse_number(Some(x.as_str())));

            let is_credit = ind == "CR" || ind == "K";
            let mut tx_type = if is_credit { "INCOME" } else { "EXPENSE" };
            let ld = desc.to_lowercase();
            if ld.contains("rdn")
                || ld.contains("top up")
                || ld.contains("ke jago")
                || ld.contains("ke gopay")
                || ld.contains("ke mandiri")
            {
                tx_type = "TRANSFER";
            }

            mutations.push(BankStatementMutation {
                id: format!("stmt-{id_stamp}-{}", mutations.len() + 1),
                date: normalize_statement_date(raw_date, default_year),
                raw_date: raw_date.to_string(),
                description: desc.to_string(),
                tx_type: tx_type.to_string(),
                amount: amt,
                balance: bal,
                category: categorize(desc, tx_type),
                is_internal_transfer: Some(tx_type == "TRANSFER"),
                destination_account_hint: None,
                status: "NEW".to_string(),
            });
            continue;
        }

        if let Some(m) = compile_cached(
            &MANDIRI_RE,
            r"(?i)^(\d{2}/\d{2}(?:/\d{4})?)\s+(.+?)\s+([0-9.,]+)\s+(D|K|CR|DB)(?:\s+([0-9.,]+))?$",
        )
        .and_then(|re| re.captures(line))
        {
            let raw_date = m.get(1).map(|x| x.as_str()).unwrap_or("");
            let desc = m.get(2).map(|x| x.as_str().trim()).unwrap_or("");
            let amt = parse_number(m.get(3).map(|x| x.as_str()));
            let ind = m
                .get(4)
                .map(|x| x.as_str().to_uppercase())
                .unwrap_or_default();
            let bal = m.get(5).map(|x| parse_number(Some(x.as_str())));

            let is_credit = ind == "K" || ind == "CR";
            let mut tx_type = if is_credit { "INCOME" } else { "EXPENSE" };
            let ld = desc.to_lowercase();
            if ld.contains("rdn")
                || ld.contains("top up")
                || ld.contains("ke bca")
                || ld.contains("ke jago")
                || ld.contains("ke gopay")
            {
                tx_type = "TRANSFER";
            }

            mutations.push(BankStatementMutation {
                id: format!("stmt-{id_stamp}-{}", mutations.len() + 1),
                date: normalize_statement_date(raw_date, default_year),
                raw_date: raw_date.to_string(),
                description: desc.to_string(),
                tx_type: tx_type.to_string(),
                amount: amt,
                balance: bal,
                category: categorize(desc, tx_type),
                is_internal_transfer: Some(tx_type == "TRANSFER"),
                destination_account_hint: None,
                status: "NEW".to_string(),
            });
            continue;
        }

        if let Some(m) = compile_cached(
            &JAGO_RE,
            r"(?i)^(\d{1,2}\s+[A-Za-z]{3}(?:\s+\d{4})?)\s+(.+?)\s+(?:Rp\.?\s*)?([0-9.,]+)(?:\s+(?:Rp\.?\s*)?([0-9.,]+))?$",
        )
        .and_then(|re| re.captures(line))
        {
            let raw_date = m.get(1).map(|x| x.as_str()).unwrap_or("");
            let desc = m.get(2).map(|x| x.as_str().trim()).unwrap_or("");
            let amt = parse_number(m.get(3).map(|x| x.as_str()));
            let bal = m.get(4).map(|x| parse_number(Some(x.as_str())));

            let ld = desc.to_lowercase();
            let mut tx_type = "EXPENSE";
            if ld.contains("masuk")
                || ld.contains("bunga")
                || ld.contains("cashback")
                || ld.contains("terima")
            {
                tx_type = "INCOME";
            } else if ld.contains("top up rdn")
                || ld.contains("pindah kantong")
                || ld.contains("transfer ke")
            {
                tx_type = "TRANSFER";
            }

            mutations.push(BankStatementMutation {
                id: format!("stmt-{id_stamp}-{}", mutations.len() + 1),
                date: normalize_statement_date(raw_date, default_year),
                raw_date: raw_date.to_string(),
                description: desc.to_string(),
                tx_type: tx_type.to_string(),
                amount: amt,
                balance: bal,
                category: categorize(desc, tx_type),
                is_internal_transfer: Some(tx_type == "TRANSFER"),
                destination_account_hint: None,
                status: "NEW".to_string(),
            });
            continue;
        }

        if let Some(m) = compile_cached(
            &GENERIC_RE,
            r"(?i)^(\d{4}-\d{2}-\d{2}|\d{2}[-/]\d{2}[-/]\d{2,4})\s+(.+?)\s+([0-9.,]+)\s*(CR|DB|D|K)?$",
        )
        .and_then(|re| re.captures(line))
        {
            let Some(amt_match) = m.get(3) else {
                continue;
            };
            let raw_date = m.get(1).map(|x| x.as_str()).unwrap_or("");
            let desc = m.get(2).map(|x| x.as_str().trim()).unwrap_or("");
            let amt = parse_number(Some(amt_match.as_str()));
            let ind = m
                .get(4)
                .map(|x| x.as_str().to_uppercase())
                .unwrap_or_default();

            let ld = desc.to_lowercase();
            let mut tx_type = "EXPENSE";
            if ind == "CR"
                || ind == "K"
                || ld.contains("masuk")
                || ld.contains("bunga")
                || ld.contains("gaji")
            {
                tx_type = "INCOME";
            } else if ld.contains("rdn") || ld.contains("top up") {
                tx_type = "TRANSFER";
            }

            mutations.push(BankStatementMutation {
                id: format!("stmt-{id_stamp}-{}", mutations.len() + 1),
                date: normalize_statement_date(raw_date, default_year),
                raw_date: raw_date.to_string(),
                description: desc.to_string(),
                tx_type: tx_type.to_string(),
                amount: amt,
                balance: None,
                category: categorize(desc, tx_type),
                is_internal_transfer: Some(tx_type == "TRANSFER"),
                destination_account_hint: None,
                status: "NEW".to_string(),
            });
        }
    }

    let mut total_inflow = 0.0;
    let mut total_outflow = 0.0;
    for m in &mutations {
        if m.tx_type == "INCOME" {
            total_inflow += m.amount;
        } else {
            total_outflow += m.amount;
        }
    }

    if opening_balance == 0.0 {
        if let Some(first) = mutations.first() {
            if let Some(bal) = first.balance {
                opening_balance = if first.tx_type == "INCOME" {
                    bal - first.amount
                } else {
                    bal + first.amount
                };
            }
        }
    }

    if closing_balance == 0.0 && !mutations.is_empty() {
        if let Some(bal) = mutations.last().and_then(|l| l.balance) {
            closing_balance = bal;
        } else {
            closing_balance = opening_balance + total_inflow - total_outflow;
        }
    }

    let calculated_closing_balance = opening_balance + total_inflow - total_outflow;
    let discrepancy = calculated_closing_balance - closing_balance;
    let is_verified = discrepancy.abs() < 1.0;

    BankStatementParseResult {
        bank_name,
        account_number,
        account_holder,
        period_start,
        period_end,
        currency: "IDR".to_string(),
        opening_balance,
        closing_balance,
        total_inflow,
        total_outflow,
        calculated_closing_balance,
        discrepancy,
        status: if is_verified {
            "VERIFIED".to_string()
        } else {
            "NEEDS_REVIEW".to_string()
        },
        mutations,
        raw_text: Some(text.to_string()),
    }
}

/// Convert `YYYY-MM-DD` (or ISO `YYYY-MM-DDTHH:MM:SS...Z`) into UTC epoch milliseconds.
/// Zero external crates; uses Howard Hinnant's civil-to-days algorithm.
pub fn parse_iso_date_ms(iso: &str) -> Option<i64> {
    let date_part = iso.split('T').next()?.trim();
    let mut segs = date_part.split('-');
    let y: i64 = segs.next()?.parse().ok()?;
    let m: i64 = segs.next()?.parse().ok()?;
    let d: i64 = segs.next()?.parse().ok()?;
    if !(1..=12).contains(&m) || !(1..=31).contains(&d) {
        return None;
    }
    let y_adj = y - i64::from(m <= 2);
    let era = if y_adj >= 0 { y_adj } else { y_adj - 399 } / 400;
    let yoe = y_adj - era * 400;
    let doy = (153 * (m + if m > 2 { -3 } else { 9 }) + 2) / 5 + d - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    let days_since_epoch = era * 146_097 + doe - 719_468;

    let mut extra_ms: i64 = 0;
    if let Some(time_part) = iso.split('T').nth(1) {
        let time_core = time_part
            .trim_end_matches('Z')
            .split('.')
            .next()
            .unwrap_or("");
        let t_segs: Vec<&str> = time_core.split(':').collect();
        if t_segs.len() >= 2 {
            let hh: i64 = t_segs[0].parse().unwrap_or(0);
            let mm: i64 = t_segs[1].parse().unwrap_or(0);
            let ss: i64 = t_segs.get(2).and_then(|s| s.parse().ok()).unwrap_or(0);
            extra_ms = ((hh * 60 + mm) * 60 + ss) * 1000;
        }
    }

    Some(days_since_epoch * 86_400_000 + extra_ms)
}

pub fn reconcile_with_ledger(
    mutations: &[BankStatementMutation],
    target_account: &Account,
    existing_transactions: &[Transaction],
) -> StatementReconciliationOutput {
    let mut new_count = 0usize;
    let mut duplicate_count = 0usize;

    let account_txs: Vec<&Transaction> = existing_transactions
        .iter()
        .filter(|tx| tx.account_id == target_account.id)
        .collect();

    let mut reconciled_mutations = Vec::with_capacity(mutations.len());
    for mutation in mutations {
        let mut_ms = parse_iso_date_ms(&mutation.date);

        let is_duplicate = account_txs.iter().any(|tx| {
            if (tx.amount - mutation.amount).abs() != 0.0 {
                return false;
            }
            let type_match = tx.tx_type == mutation.tx_type
                || (tx.tx_type == "TRANSFER" && mutation.is_internal_transfer == Some(true))
                || (tx.tx_type == "EXPENSE" && mutation.tx_type == "TRANSFER");
            if !type_match {
                return false;
            }

            let tx_ms = parse_iso_date_ms(&tx.transaction_date);
            let days_diff = match (mut_ms, tx_ms) {
                (Some(a), Some(b)) => (a - b).abs() as f64 / 86_400_000.0,
                _ => f64::INFINITY,
            };
            if days_diff > 2.5 {
                return false;
            }

            let desc_a = tx.description.to_lowercase();
            let desc_b = mutation.description.to_lowercase();
            let desc_similar = desc_a.contains(&desc_b)
                || desc_b.contains(&desc_a)
                || (desc_a.contains("qris") && desc_b.contains("qris"))
                || (desc_a.contains("bi-fast") && desc_b.contains("bi-fast"));

            desc_similar || days_diff <= 1.0
        });

        let mut updated = mutation.clone();
        if is_duplicate {
            duplicate_count += 1;
            updated.status = "DUPLICATE_SKIPPED".to_string();
        } else {
            new_count += 1;
            updated.status = "NEW".to_string();
        }
        reconciled_mutations.push(updated);
    }

    StatementReconciliationOutput {
        reconciled_mutations,
        new_count,
        duplicate_count,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_indonesian_and_international_numbers() {
        assert_eq!(parse_number(Some("10.500.000,50")), 10_500_000.50);
        assert_eq!(parse_number(Some("10,500,000.50")), 10_500_000.50);
        assert_eq!(parse_number(Some("Rp 500.000")), 500_000.0);
        assert_eq!(parse_number(Some("5000,00")), 5_000.0);
    }

    #[test]
    fn parses_bca_statement_and_verifies_balance() {
        let sample = "
BCA TAHAPAN
No. Rekening : 1234567890
Saldo Awal : Rp 10.500.000,00
02/09 TRSF E-BANKING CR 500,000.00 11,000,000.00
05/09 QRIS KOPI KENANGAN DB 48,500.00 10,951,500.00
Saldo Akhir : Rp 10.951.500,00
";
        let res = parse_bank_statement(sample, 2026, 1);
        assert_eq!(res.bank_name, "BCA Tahapan");
        assert_eq!(res.status, "VERIFIED");
        assert_eq!(res.mutations.len(), 2);
        assert_eq!(res.closing_balance, 10_951_500.0);
    }
}
