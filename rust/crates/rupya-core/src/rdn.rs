use crate::bank_statement::parse_iso_date_ms;
use crate::compile_cached;
use crate::crypto::generate_transaction_hash;
use crate::decimal::Decimal;
use crate::mutation::format_idr;
use crate::types::{Account, StockAsset, Transaction};
use regex::Regex;
use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::sync::OnceLock;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RawParsedRow {
    pub date: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub settlement_date: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub category_hint: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub action: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub ticker: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub lot: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub price: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub gross_amount: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub fee: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub tax: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub net_amount: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub balance: Option<f64>,
    pub description: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RuleBasedParseResult {
    pub institution: String,
    pub statement_type: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub opening_balance: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub closing_balance: Option<f64>,
    pub rows: Vec<RawParsedRow>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StandardizedRDNRecord {
    pub id: String,
    pub transaction_date: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub settlement_date: Option<String>,
    pub category: String,
    pub ticker: Option<String>,
    pub lot: Option<f64>,
    pub execution_price: Option<f64>,
    pub gross_amount: f64,
    pub broker_fee: f64,
    pub tax_amount: f64,
    pub net_amount: f64,
    pub running_balance: Option<f64>,
    pub raw_description: String,
    pub transaction_hash: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ReconciliationSummary {
    pub opening_balance: f64,
    pub total_credit: f64,
    pub total_debit: f64,
    pub calculated_closing: f64,
    pub statement_closing: f64,
    pub discrepancy_amount: f64,
    pub is_balanced: bool,
    pub status: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RDNStagingItem {
    pub id: String,
    pub batch_id: String,
    pub record: StandardizedRDNRecord,
    pub status: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub matched_transfer_account_name: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub matched_transfer_tx_id: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub validation_error: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EvaluateRecordsResult {
    pub items: Vec<RDNStagingItem>,
    pub duplicate_count: usize,
    pub internal_transfer_count: usize,
    pub new_items_count: usize,
}

pub fn detect_institution(header_text: &str) -> String {
    let lower = header_text.to_lowercase();
    if lower.contains("stockbit") {
        "STOCKBIT".to_string()
    } else if lower.contains("ajaib") {
        "AJAIB".to_string()
    } else if lower.contains("indopremier") || lower.contains("ipot") {
        "IPOT".to_string()
    } else if lower.contains("mandiri") {
        "MANDIRI".to_string()
    } else if lower.contains("bca") || lower.contains("klikbca") {
        "BCA".to_string()
    } else if lower.contains("jago") {
        "JAGO".to_string()
    } else if lower.contains("permata") {
        "PERMATA".to_string()
    } else if lower.contains("mirae") {
        "MIRAE".to_string()
    } else {
        "UNKNOWN".to_string()
    }
}

pub fn detect_statement_type(header_text: &str) -> String {
    let lower = header_text.to_lowercase();
    if lower.contains("trade confirmation")
        || lower.contains("konfirmasi transaksi")
        || lower.contains("trade date")
        || lower.contains("bukti transaksi")
    {
        "BROKER_TRADE_CONFIRMATION".to_string()
    } else {
        "BANK_RDN_MUTATION".to_string()
    }
}

pub fn clean_number(s: &str) -> f64 {
    let clean = s.trim();
    if clean.contains(',') && clean.contains('.') {
        let c_idx = clean.find(',').unwrap_or(0);
        let d_idx = clean.find('.').unwrap_or(0);
        if c_idx < d_idx {
            return clean.replace(',', "").parse::<f64>().unwrap_or(0.0);
        }
        return clean
            .replace('.', "")
            .replace(',', ".")
            .parse::<f64>()
            .unwrap_or(0.0);
    }
    if clean.contains('.') {
        let dot_parts: Vec<&str> = clean.split('.').collect();
        if dot_parts.len() == 2 && dot_parts[1].len() != 3 {
            return clean.parse::<f64>().unwrap_or(0.0);
        }
        return clean.replace('.', "").parse::<f64>().unwrap_or(0.0);
    }
    if clean.contains(',') {
        let comma_parts: Vec<&str> = clean.split(',').collect();
        if comma_parts.len() == 2 && comma_parts[1].len() != 3 {
            return clean.replace(',', ".").parse::<f64>().unwrap_or(0.0);
        }
        return clean.replace(',', "").parse::<f64>().unwrap_or(0.0);
    }
    clean.parse::<f64>().unwrap_or(0.0)
}

pub fn parse_bank_mutation(
    text: &str,
    institution: &str,
    default_date: &str,
) -> RuleBasedParseResult {
    static OPEN_RE: OnceLock<Option<Regex>> = OnceLock::new();
    static CLOSE_RE: OnceLock<Option<Regex>> = OnceLock::new();
    static DATE_LINE_RE: OnceLock<Option<Regex>> = OnceLock::new();
    static NUMS_RE: OnceLock<Option<Regex>> = OnceLock::new();
    static CR_RE: OnceLock<Option<Regex>> = OnceLock::new();
    static WS_RE: OnceLock<Option<Regex>> = OnceLock::new();
    static TICKER_RE: OnceLock<Option<Regex>> = OnceLock::new();
    static PERIOD_RE: OnceLock<Option<Regex>> = OnceLock::new();
    static HOLDING_RE: OnceLock<Option<Regex>> = OnceLock::new();
    static WARRANT_RE: OnceLock<Option<Regex>> = OnceLock::new();
    static RIGHT_RE: OnceLock<Option<Regex>> = OnceLock::new();

    let opening_balance = compile_cached(
        &OPEN_RE,
        r"(?i)(?:saldo awal|opening balance|beginning balance|saldo kas awal)[\s:]*([0-9]{1,3}(?:[,.][0-9]{3})*(?:\.[0-9]+)?|[0-9]+)",
    )
    .and_then(|re| re.captures(text))
    .and_then(|c| c.get(1))
    .map(|m| clean_number(m.as_str()));

    let mut closing_balance = compile_cached(
        &CLOSE_RE,
        r"(?i)(?:saldo akhir|closing balance|ending balance|saldo kas akhir|cash balance|t\s*o\s*t\s*a\s*l)[\s:]*([0-9]{1,3}(?:[,.][0-9]{3})*(?:\.[0-9]+)?|[0-9]+)",
    )
    .and_then(|re| re.captures(text))
    .and_then(|c| c.get(1))
    .map(|m| clean_number(m.as_str()));

    if closing_balance.is_none() {
        closing_balance = opening_balance;
    }

    let mut rows: Vec<RawParsedRow> = Vec::new();
    for raw_line in text.lines() {
        let line = raw_line.trim();
        if line.is_empty() {
            continue;
        }
        let Some(dm) = compile_cached(
            &DATE_LINE_RE,
            r"^([0-9]{1,2}[/\-.][0-9]{1,2}[/\-.][0-9]{2,4}|[0-9]{4}[/\-.][0-9]{1,2}[/\-.][0-9]{1,2})",
        )
        .and_then(|re| re.captures(line))
        .and_then(|c| c.get(1))
        else {
            continue;
        };

        let date_str = dm.as_str();
        let rest = line[date_str.len()..].trim();

        let Some(num_re) = compile_cached(
            &NUMS_RE,
            r"(?:[0-9]{1,3}(?:[,.][0-9]{3})+(?:\.[0-9]+)?|[0-9]+(?:\.[0-9]+)?)",
        ) else {
            continue;
        };
        let parsed_amounts: Vec<f64> = num_re
            .find_iter(rest)
            .map(|m| clean_number(m.as_str()))
            .filter(|n| *n > 0.0)
            .collect();
        if parsed_amounts.is_empty() {
            continue;
        }

        let amount = parsed_amounts[0];
        let balance = if parsed_amounts.len() > 1 {
            Some(*parsed_amounts.last().unwrap_or(&0.0))
        } else {
            None
        };

        let desc_raw = num_re.replace_all(rest, "").into_owned();
        let desc = match compile_cached(&WS_RE, r"\s+") {
            Some(ws) => ws.replace_all(desc_raw.trim(), " ").into_owned(),
            None => desc_raw.trim().to_string(),
        };

        let is_credit = compile_cached(&CR_RE, r"(?i)(cr|kredit|setoran|masuk|top up|topup)")
            .is_some_and(|re| re.is_match(rest));
        let ticker = compile_cached(&TICKER_RE, r"\b([A-Z]{4}(?:-[A-Z0-9]{1,3})?)\b")
            .and_then(|re| re.captures(&desc))
            .and_then(|c| c.get(1))
            .map(|m| m.as_str().to_string());

        let desc_lower = desc.to_lowercase();
        let category_hint = if desc_lower.contains("dividen") {
            "DIVIDEND"
        } else if desc_lower.contains("bunga") {
            "INTEREST"
        } else if desc_lower.contains("pajak")
            || desc_lower.contains("admin")
            || desc_lower.contains("meterai")
        {
            "ADMIN_TAX"
        } else if desc_lower.contains("beli") {
            "BUY"
        } else if desc_lower.contains("jual") {
            "SELL"
        } else if is_credit {
            "TOPUP"
        } else {
            "WITHDRAWAL"
        };

        rows.push(RawParsedRow {
            date: date_str.to_string(),
            settlement_date: None,
            category_hint: Some(category_hint.to_string()),
            action: None,
            ticker,
            lot: None,
            price: None,
            gross_amount: Some(amount),
            fee: None,
            tax: None,
            net_amount: Some(amount),
            balance,
            description: if desc.is_empty() {
                format!("Mutasi Kas RDN {institution}")
            } else {
                desc
            },
        });
    }

    if rows.is_empty() {
        let mut doc_date = default_date.to_string();
        if let Some(p) = compile_cached(
            &PERIOD_RE,
            r"(?i)(?:date|periode)[\s:]*([0-9]{1,2}[/\-.][0-9]{1,2}[/\-.][0-9]{2,4})\s*(?:-|s/d|to)\s*([0-9]{1,2}[/\-.][0-9]{1,2}[/\-.][0-9]{2,4})",
        )
        .and_then(|re| re.captures(text))
        .and_then(|c| c.get(2))
        {
            let parts: Vec<&str> = p.as_str().split(['/', '-', '.']).collect();
            if parts.len() == 3 {
                let d = format!("{:0>2}", parts[0]);
                let m = format!("{:0>2}", parts[1]);
                let y = if parts[2].len() == 2 {
                    format!("20{}", parts[2])
                } else {
                    parts[2].to_string()
                };
                doc_date = format!("{y}-{m}-{d}");
            }
        }

        if let Some(re) = compile_cached(
            &HOLDING_RE,
            r"\b([A-Z]{4}(?:-[A-Z0-9]{1,3})?)\s+([A-Za-z0-9.,\s&'\-]+?)\s+([0-9]{1,3}(?:,[0-9]{3})*|[0-9]+)\s+([0-9]{1,3}(?:,[0-9]{3})*(?:\.[0-9]+)?|[0-9]+(?:\.[0-9]+)?)\s+([0-9]{1,3}(?:,[0-9]{3})*|[0-9]+)\s+([0-9]{1,3}(?:,[0-9]{3})*|[0-9]+)\s+([0-9]{1,3}(?:,[0-9]{3})*|[0-9]+)",
        ) {
            for sm in re.captures_iter(text) {
                let ticker = sm.get(1).map(|m| m.as_str()).unwrap_or("");
                let company = sm.get(2).map(|m| m.as_str().trim()).unwrap_or("");
                let shares = sm.get(3).map(|m| clean_number(m.as_str())).unwrap_or(0.0);
                let buy_price = sm.get(4).map(|m| clean_number(m.as_str())).unwrap_or(0.0);
                let buy_value = sm.get(6).map(|m| clean_number(m.as_str())).unwrap_or(0.0);
                let lots = if shares >= 100.0 {
                    shares / 100.0
                } else {
                    shares
                };

                let is_warrant = compile_cached(&WARRANT_RE, r"(?i)-W[0-9A-Z]*$")
                    .is_some_and(|w| w.is_match(ticker));
                let is_right = compile_cached(&RIGHT_RE, r"(?i)-R[0-9A-Z]*$")
                    .is_some_and(|r| r.is_match(ticker));
                let type_desc = if is_warrant {
                    "Warrant"
                } else if is_right {
                    "Right Issue"
                } else {
                    "Saham"
                };

                rows.push(RawParsedRow {
                    date: doc_date.clone(),
                    settlement_date: None,
                    category_hint: Some("BUY".to_string()),
                    action: None,
                    ticker: Some(if ticker.ends_with(".JK") {
                        ticker.to_string()
                    } else {
                        format!("{ticker}.JK")
                    }),
                    lot: Some(lots),
                    price: Some(buy_price),
                    gross_amount: Some(buy_value),
                    fee: None,
                    tax: None,
                    net_amount: Some(buy_value),
                    balance: None,
                    description: format!(
                        "Portofolio {type_desc}: {ticker} ({company}) {lots} lot @ Rp {}",
                        format_idr(buy_price)
                    ),
                });
            }
        }
    }

    RuleBasedParseResult {
        institution: institution.to_string(),
        statement_type: "BANK_RDN_MUTATION".to_string(),
        opening_balance,
        closing_balance,
        rows,
    }
}

pub fn parse_trade_confirmation(
    text: &str,
    institution: &str,
    default_date: &str,
) -> RuleBasedParseResult {
    static DOC_DATE_RE: OnceLock<Option<Regex>> = OnceLock::new();
    static M1_RE: OnceLock<Option<Regex>> = OnceLock::new();
    static TABLE_RE: OnceLock<Option<Regex>> = OnceLock::new();

    let doc_date = compile_cached(
        &DOC_DATE_RE,
        r"(?i)(?:trade date|tanggal transaksi|tgl trs)[\s:]*([0-9]{1,2}[/\-.][0-9]{1,2}[/\-.][0-9]{2,4}|[0-9]{4}[/\-.][0-9]{1,2}[/\-.][0-9]{1,2})",
    )
    .and_then(|re| re.captures(text))
    .and_then(|c| c.get(1))
    .map(|m| m.as_str().to_string())
    .unwrap_or_else(|| default_date.to_string());

    let mut rows: Vec<RawParsedRow> = Vec::new();
    for raw_line in text.lines() {
        let line = raw_line.trim();
        if line.is_empty() {
            continue;
        }

        if let Some(m1) = compile_cached(
            &M1_RE,
            r"(?i)(beli|buy|jual|sell)\s+([0-9]+(?:\.[0-9]+)?)\s*(?:lot)?\s+([A-Za-z0-9\-]+(?:\.JK)?)\s*@?\s*(?:rp)?\s*([0-9]{1,3}(?:[,.][0-9]{3})+|[0-9]+(?:\.[0-9]+)?)",
        )
        .and_then(|re| re.captures(line))
        {
            let action = if m1
                .get(1)
                .map(|m| m.as_str().to_lowercase().starts_with('b'))
                .unwrap_or(true)
            {
                "BUY"
            } else {
                "SELL"
            };
            let lot = m1
                .get(2)
                .and_then(|m| m.as_str().parse::<f64>().ok())
                .unwrap_or(0.0);
            let ticker = m1
                .get(3)
                .map(|m| m.as_str().to_uppercase())
                .unwrap_or_default();
            let price = m1.get(4).map(|m| clean_number(m.as_str())).unwrap_or(0.0);
            let gross = lot * 100.0 * price;
            let fee_rate = if action == "BUY" { 0.0015 } else { 0.0025 };
            let fee = (gross * fee_rate).round();
            let net = if action == "BUY" {
                gross + fee
            } else {
                gross - fee
            };

            rows.push(RawParsedRow {
                date: doc_date.clone(),
                settlement_date: None,
                category_hint: None,
                action: Some(action.to_string()),
                ticker: Some(ticker.clone()),
                lot: Some(lot),
                price: Some(price),
                gross_amount: Some(gross),
                fee: Some(fee),
                tax: Some(0.0),
                net_amount: Some(net),
                balance: None,
                description: format!("{action} {lot} Lot {ticker} @ Rp {}", format_idr(price)),
            });
            continue;
        }

        if let Some(tm) = compile_cached(
            &TABLE_RE,
            r"(?i)\b([A-Z]{4}(?:-[A-Z0-9]{1,3})?)(?:\.JK)?\b\s+(BUY|SELL|B|S|BELI|JUAL)\s+([0-9,.]+)\s+([0-9,.]+)",
        )
        .and_then(|re| re.captures(line))
        {
            let ticker = tm
                .get(1)
                .map(|m| m.as_str().to_uppercase())
                .unwrap_or_default();
            let raw_action = tm
                .get(2)
                .map(|m| m.as_str().to_uppercase())
                .unwrap_or_default();
            let action = if raw_action.starts_with('B') {
                "BUY"
            } else {
                "SELL"
            };
            let num1 = tm.get(3).map(|m| clean_number(m.as_str())).unwrap_or(0.0);
            let num2 = tm.get(4).map(|m| clean_number(m.as_str())).unwrap_or(0.0);

            let mut lot = if num1 >= 100.0 && (num1 % 100.0).abs() < f64::EPSILON {
                num1 / 100.0
            } else {
                num1
            };
            let mut price = num2;
            if num1 > 100.0 && num2 <= 1000.0 && (num1 % 100.0).abs() >= f64::EPSILON {
                price = num1;
                lot = num2;
            }

            let gross = lot * 100.0 * price;
            let fee_rate = if action == "BUY" { 0.0015 } else { 0.0025 };
            let fee = (gross * fee_rate).round();
            let net = if action == "BUY" {
                gross + fee
            } else {
                gross - fee
            };

            rows.push(RawParsedRow {
                date: doc_date.clone(),
                settlement_date: None,
                category_hint: None,
                action: Some(action.to_string()),
                ticker: Some(ticker.clone()),
                lot: Some(lot),
                price: Some(price),
                gross_amount: Some(gross),
                fee: Some(fee),
                tax: Some(0.0),
                net_amount: Some(net),
                balance: None,
                description: format!("{action} {lot} Lot {ticker} @ Rp {}", format_idr(price)),
            });
        }
    }

    RuleBasedParseResult {
        institution: institution.to_string(),
        statement_type: "BROKER_TRADE_CONFIRMATION".to_string(),
        opening_balance: None,
        closing_balance: None,
        rows,
    }
}

pub fn categorize_rdn(row: &RawParsedRow) -> String {
    let desc = row.description.to_lowercase();
    let hint = row
        .category_hint
        .as_deref()
        .or(row.action.as_deref())
        .unwrap_or("")
        .to_uppercase();

    if hint == "DIVIDEND" || desc.contains("dividen") || desc.contains("dividend") {
        "DIVIDEND".to_string()
    } else if hint == "COUPON" || desc.contains("kupon") || desc.contains("coupon") {
        "COUPON".to_string()
    } else if hint == "INTEREST" || desc.contains("bunga") || desc.contains("interest") {
        "INTEREST".to_string()
    } else if hint == "FEE"
        || hint == "TAX"
        || desc.contains("pajak")
        || desc.contains("admin")
        || desc.contains("biaya materai")
        || desc.contains("pembulatan")
    {
        "ADMIN_TAX".to_string()
    } else if hint == "BUY"
        || desc.contains("beli")
        || desc.contains("buy ")
        || desc.contains("pembelian")
    {
        "BUY".to_string()
    } else if hint == "SELL"
        || desc.contains("jual")
        || desc.contains("sell ")
        || desc.contains("penjualan")
    {
        "SELL".to_string()
    } else if hint == "TOPUP"
        || desc.contains("setoran")
        || desc.contains("transfer masuk")
        || desc.contains("top up")
        || desc.contains("topup")
        || desc.contains("cr ")
        || desc.contains("credit")
    {
        "TOPUP".to_string()
    } else if hint == "WITHDRAWAL"
        || desc.contains("penarikan")
        || desc.contains("transfer keluar")
        || desc.contains("tarik dana")
        || desc.contains("db ")
        || desc.contains("debit")
    {
        "WITHDRAWAL".to_string()
    } else {
        "TOPUP".to_string()
    }
}

pub fn normalize_rdn_date(raw_date: Option<&str>, default_date: &str) -> String {
    static DMY_RE: OnceLock<Option<Regex>> = OnceLock::new();
    static YMD_RE: OnceLock<Option<Regex>> = OnceLock::new();

    let Some(raw) = raw_date.map(str::trim).filter(|s| !s.is_empty()) else {
        return default_date.to_string();
    };

    if let Some(c) = compile_cached(&DMY_RE, r"^([0-9]{1,2})[/\-.]([0-9]{1,2})[/\-.]([0-9]{4})")
        .and_then(|re| re.captures(raw))
    {
        let d = format!("{:0>2}", c.get(1).map(|m| m.as_str()).unwrap_or("01"));
        let m = format!("{:0>2}", c.get(2).map(|m| m.as_str()).unwrap_or("01"));
        let y = c.get(3).map(|m| m.as_str()).unwrap_or("2026");
        return format!("{y}-{m}-{d}");
    }

    if let Some(c) = compile_cached(&YMD_RE, r"^([0-9]{4})[/\-.]([0-9]{1,2})[/\-.]([0-9]{1,2})")
        .and_then(|re| re.captures(raw))
    {
        let y = c.get(1).map(|m| m.as_str()).unwrap_or("2026");
        let m = format!("{:0>2}", c.get(2).map(|m| m.as_str()).unwrap_or("01"));
        let d = format!("{:0>2}", c.get(3).map(|m| m.as_str()).unwrap_or("01"));
        return format!("{y}-{m}-{d}");
    }

    default_date.to_string()
}

pub fn normalize_ticker(raw_ticker: Option<&str>) -> Option<String> {
    static STRIP_WRAPPER_RE: OnceLock<Option<Regex>> = OnceLock::new();
    static WR_RE: OnceLock<Option<Regex>> = OnceLock::new();

    let raw = raw_ticker?.trim().to_uppercase();
    if raw == "NONE" || raw == "CASH" || raw == "-" || raw.is_empty() {
        return None;
    }

    let mut clean = match compile_cached(&STRIP_WRAPPER_RE, r#"^[(\["']+|[)\]"']+$"#) {
        Some(re) => re.replace_all(&raw, "").into_owned(),
        None => raw,
    };

    if let Some(re) = compile_cached(&WR_RE, r"(?i)\s*[/\-]\s*([WR][0-9A-Z]*)") {
        clean = re.replace(&clean, "-$1").into_owned();
    }

    if !clean.ends_with(".JK") {
        clean.push_str(".JK");
    }

    Some(clean)
}

pub fn normalize_record(
    row: &RawParsedRow,
    account_id: &str,
    index: usize,
    default_date: &str,
    id_stamp: i64,
) -> StandardizedRDNRecord {
    let category = categorize_rdn(row);
    let tx_date = normalize_rdn_date(Some(&row.date), default_date);
    let settlement_date = row
        .settlement_date
        .as_deref()
        .map(|s| normalize_rdn_date(Some(s), default_date));
    let ticker = normalize_ticker(row.ticker.as_deref());

    let lot_dec = row.lot.filter(|v| *v != 0.0).map(Decimal::from_f64);
    let price_dec = row.price.filter(|v| *v != 0.0).map(Decimal::from_f64);

    let mut gross = Decimal::from_f64(row.gross_amount.unwrap_or(0.0));
    let fee = Decimal::from_f64(row.fee.unwrap_or(0.0));
    let tax = Decimal::from_f64(row.tax.unwrap_or(0.0));
    let mut net = Decimal::from_f64(row.net_amount.unwrap_or(0.0));

    if gross.is_zero() {
        if let (Some(l), Some(p)) = (lot_dec, price_dec) {
            gross = l.times(Decimal::from_int(100)).times(p);
        }
    }

    if net.is_zero() {
        net = if category == "BUY" {
            gross.plus(fee).plus(tax)
        } else if category == "SELL" {
            gross.minus(fee).minus(tax)
        } else {
            gross
        };
    }

    let running_balance = row.balance.map(|b| Decimal::from_f64(b).to_f64());
    let hash = generate_transaction_hash(
        account_id,
        &tx_date,
        &category,
        net.to_f64(),
        running_balance,
        ticker.as_deref(),
    );

    let short_hash: String = hash.chars().take(8).collect();
    StandardizedRDNRecord {
        id: format!("rdn-rec-{id_stamp}-{index}-{short_hash}"),
        transaction_date: tx_date,
        settlement_date,
        category,
        ticker,
        lot: lot_dec.map(Decimal::to_f64),
        execution_price: price_dec.map(Decimal::to_f64),
        gross_amount: gross.to_f64(),
        broker_fee: fee.to_f64(),
        tax_amount: tax.to_f64(),
        net_amount: net.to_f64(),
        running_balance,
        raw_description: row.description.trim().to_string(),
        transaction_hash: hash,
    }
}

pub fn reconcile_balances(
    records: &[StandardizedRDNRecord],
    opening_balance: Option<f64>,
    closing_balance: Option<f64>,
) -> ReconciliationSummary {
    let mut credit_sum = Decimal::from_int(0);
    let mut debit_sum = Decimal::from_int(0);

    for rec in records {
        let net = Decimal::from_f64(rec.net_amount);
        if rec.category == "TOPUP"
            || rec.category == "SELL"
            || rec.category == "DIVIDEND"
            || rec.category == "INTEREST"
        {
            credit_sum = credit_sum.plus(net);
        } else {
            debit_sum = debit_sum.plus(net);
        }
    }

    let open_dec = Decimal::from_f64(opening_balance.unwrap_or(0.0));
    let calculated_closing = open_dec.plus(credit_sum).minus(debit_sum);

    if let Some(statement_close) = closing_balance {
        let statement_close_dec = Decimal::from_f64(statement_close);
        let diff = calculated_closing.minus(statement_close_dec);
        let discrepancy = diff.abs().to_f64();
        let is_balanced = diff.is_zero() || discrepancy < 1.0;

        return ReconciliationSummary {
            opening_balance: open_dec.to_f64(),
            total_credit: credit_sum.to_f64(),
            total_debit: debit_sum.to_f64(),
            calculated_closing: calculated_closing.to_f64(),
            statement_closing: statement_close_dec.to_f64(),
            discrepancy_amount: if is_balanced { 0.0 } else { discrepancy },
            is_balanced,
            status: if is_balanced {
                "VERIFIED".to_string()
            } else {
                "NEEDS_REVIEW".to_string()
            },
        };
    }

    ReconciliationSummary {
        opening_balance: open_dec.to_f64(),
        total_credit: credit_sum.to_f64(),
        total_debit: debit_sum.to_f64(),
        calculated_closing: calculated_closing.to_f64(),
        statement_closing: calculated_closing.to_f64(),
        discrepancy_amount: 0.0,
        is_balanced: true,
        status: "VERIFIED".to_string(),
    }
}

pub fn evaluate_records(
    records: &[StandardizedRDNRecord],
    batch_id: &str,
    existing_transactions: &[Transaction],
    existing_hashes: &[String],
    user_accounts: &[Account],
    id_stamp: i64,
) -> EvaluateRecordsResult {
    let hash_set: HashSet<&str> = existing_hashes.iter().map(String::as_str).collect();
    let mut items = Vec::with_capacity(records.len());
    let mut duplicate_count = 0usize;
    let mut internal_transfer_count = 0usize;
    let mut new_items_count = 0usize;
    let one_day_ms: i64 = 24 * 60 * 60 * 1000;

    for rec in records {
        if hash_set.contains(rec.transaction_hash.as_str()) {
            duplicate_count += 1;
            items.push(RDNStagingItem {
                id: format!("item-{id_stamp}-{}", rec.id),
                batch_id: batch_id.to_string(),
                record: rec.clone(),
                status: "DUPLICATE_SKIPPED".to_string(),
                matched_transfer_account_name: None,
                matched_transfer_tx_id: None,
                validation_error: Some(
                    "Transaksi sudah pernah dicatat di buku besar (SHA-256 hash cocok)."
                        .to_string(),
                ),
            });
            continue;
        }

        let mut matched_tx: Option<&Transaction> = None;
        let mut matched_account: Option<&Account> = None;

        if rec.category == "TOPUP" || rec.category == "WITHDRAWAL" {
            let target_amount = rec.net_amount.round() as i64;
            if let Some(rec_ms) = parse_iso_date_ms(&rec.transaction_date) {
                matched_tx = existing_transactions.iter().find(|tx| {
                    let is_matching_type = if rec.category == "TOPUP" {
                        tx.tx_type == "EXPENSE" || tx.tx_type == "TRANSFER"
                    } else {
                        tx.tx_type == "INCOME" || tx.tx_type == "TRANSFER"
                    };
                    if !is_matching_type || (tx.amount.round() as i64) != target_amount {
                        return false;
                    }
                    let Some(tx_ms) = parse_iso_date_ms(&tx.transaction_date) else {
                        return false;
                    };
                    (rec_ms - tx_ms).abs() as f64 <= one_day_ms as f64 * 1.5
                });

                if let Some(tx) = matched_tx {
                    matched_account = user_accounts.iter().find(|a| a.id == tx.account_id);
                }
            }
        }

        if let (Some(tx), Some(acc)) = (matched_tx, matched_account) {
            internal_transfer_count += 1;
            items.push(RDNStagingItem {
                id: format!("item-{id_stamp}-{}", rec.id),
                batch_id: batch_id.to_string(),
                record: rec.clone(),
                status: "INTERNAL_TRANSFER".to_string(),
                matched_transfer_account_name: Some(acc.name.clone()),
                matched_transfer_tx_id: Some(tx.id.clone()),
                validation_error: None,
            });
        } else {
            new_items_count += 1;
            items.push(RDNStagingItem {
                id: format!("item-{id_stamp}-{}", rec.id),
                batch_id: batch_id.to_string(),
                record: rec.clone(),
                status: "READY".to_string(),
                matched_transfer_account_name: None,
                matched_transfer_tx_id: None,
                validation_error: None,
            });
        }
    }

    EvaluateRecordsResult {
        items,
        duplicate_count,
        internal_transfer_count,
        new_items_count,
    }
}

pub fn recalibrate_stock_holdings(
    current_stocks: &[StockAsset],
    rec: &StandardizedRDNRecord,
    rdn_account_id: Option<&str>,
    id_stamp: i64,
    now_iso: &str,
) -> Vec<StockAsset> {
    static WARRANT_END_RE: OnceLock<Option<Regex>> = OnceLock::new();
    static RIGHT_END_RE: OnceLock<Option<Regex>> = OnceLock::new();

    let Some(raw_ticker) = rec.ticker.as_deref() else {
        return current_stocks.to_vec();
    };
    if rec.category != "BUY" && rec.category != "SELL" {
        return current_stocks.to_vec();
    }

    let mut updated = current_stocks.to_vec();
    let up = raw_ticker.to_uppercase();
    let ticker_clean = if up.ends_with(".JK") {
        up
    } else {
        format!("{up}.JK")
    };

    let stock_idx = updated
        .iter()
        .position(|s| s.ticker.to_uppercase() == ticker_clean);
    let trade_lots_dec = Decimal::from_f64(rec.lot.unwrap_or(0.0));
    let trade_shares_dec = trade_lots_dec.times(Decimal::from_int(100));
    let net_dec = Decimal::from_f64(rec.net_amount);

    if rec.category == "BUY" {
        if let Some(idx) = stock_idx {
            let old = &updated[idx];
            let old_lots_dec = Decimal::from_f64(old.lots);
            let old_shares_dec = old_lots_dec.times(Decimal::from_int(100));
            let old_avg_dec = Decimal::from_f64(old.avg_buy_price);
            let new_total_shares_dec = old_shares_dec.plus(trade_shares_dec);

            let total_cost_dec = old_shares_dec.times(old_avg_dec).plus(net_dec);
            let new_avg_dec = if new_total_shares_dec.is_positive() {
                total_cost_dec
                    .divided_by(new_total_shares_dec)
                    .unwrap_or(old_avg_dec)
            } else {
                old_avg_dec
            };

            let new_lots = new_total_shares_dec
                .divided_by(Decimal::from_int(100))
                .map(Decimal::to_f64)
                .unwrap_or(old.lots);

            let mut item = old.clone();
            item.lots = new_lots;
            item.avg_buy_price = new_avg_dec.to_f64().round();
            item.updated_at = Some(now_iso.to_string());
            updated[idx] = item;
        } else {
            let avg_price = if trade_shares_dec.is_positive() {
                net_dec
                    .divided_by(trade_shares_dec)
                    .map(|d| d.to_f64().round())
                    .unwrap_or(0.0)
            } else {
                rec.execution_price.unwrap_or(0.0).round()
            };

            let is_warrant = compile_cached(&WARRANT_END_RE, r"(?i)-W[0-9A-Z]*\.JK$")
                .is_some_and(|w| w.is_match(&ticker_clean));
            let is_right = compile_cached(&RIGHT_END_RE, r"(?i)-R[0-9A-Z]*\.JK$")
                .is_some_and(|r| r.is_match(&ticker_clean));
            let suffix = if is_warrant {
                "Warrant"
            } else if is_right {
                "Right Issue"
            } else {
                "Assets"
            };

            updated.push(StockAsset {
                id: format!("stock-{id_stamp}-{ticker_clean}"),
                ticker: ticker_clean.clone(),
                name: format!("{} {suffix}", ticker_clean.replace(".JK", "")),
                lots: trade_lots_dec.to_f64(),
                avg_buy_price: avg_price,
                current_price: rec.execution_price.unwrap_or(avg_price),
                change24h: 0.0,
                currency: "IDR".to_string(),
                rdn_account_id: rdn_account_id.map(|s| s.to_string()),
                updated_at: Some(now_iso.to_string()),
                extra: std::collections::BTreeMap::new(),
            });
        }
    } else if rec.category == "SELL" {
        if let Some(idx) = stock_idx {
            let old = &updated[idx];
            let new_lots_dec = Decimal::from_f64(old.lots).minus(trade_lots_dec);
            let mut item = old.clone();
            item.lots = new_lots_dec.to_f64().max(0.0);
            item.updated_at = Some(now_iso.to_string());
            updated[idx] = item;
        }
    }

    updated
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn normalizes_warrants_rights_and_recalibrates_holdings() {
        assert_eq!(
            normalize_ticker(Some(" (goto/w) ")).as_deref(),
            Some("GOTO-W.JK")
        );
        assert_eq!(
            normalize_ticker(Some("BBRI - R")).as_deref(),
            Some("BBRI-R.JK")
        );

        let rec = normalize_record(
            &RawParsedRow {
                date: "15/10/2026".to_string(),
                settlement_date: None,
                category_hint: Some("BUY".to_string()),
                action: Some("BUY".to_string()),
                ticker: Some("BBRI".to_string()),
                lot: Some(10.0),
                price: Some(4500.0),
                gross_amount: Some(4_500_000.0),
                fee: Some(6_750.0),
                tax: Some(0.0),
                net_amount: Some(4_506_750.0),
                balance: Some(5_000_000.0),
                description: "Buy 10 lot BBRI".to_string(),
            },
            "acc-rdn",
            0,
            "2026-10-15",
            1,
        );

        let stocks =
            recalibrate_stock_holdings(&[], &rec, Some("acc-rdn"), 1, "2026-10-15T00:00:00Z");
        assert_eq!(stocks.len(), 1);
        assert_eq!(stocks[0].ticker, "BBRI.JK");
        assert_eq!(stocks[0].lots, 10.0);
        assert_eq!(stocks[0].avg_buy_price, 4507.0);
    }
}
