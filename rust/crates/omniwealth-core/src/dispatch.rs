use crate::{
    bank_statement::{
        categorize, parse_bank_statement, parse_number, reconcile_with_ledger,
        BankStatementMutation,
    },
    crypto::{
        compute_file_checksum, decrypt_payload, encrypt_payload_with_iv, generate_transaction_hash,
        hmac_sha256, sha256,
    },
    liability::{
        calculate_true_net_worth, calculate_utilization, get_due_alerts, validate_payment,
    },
    mutation::{deterministic_bank_parse, deterministic_broker_parse},
    rdn::{
        categorize_rdn, clean_number, detect_institution, detect_statement_type, evaluate_records,
        normalize_rdn_date, normalize_record, normalize_ticker, parse_bank_mutation,
        parse_trade_confirmation, recalibrate_stock_holdings, reconcile_balances, RawParsedRow,
        StandardizedRDNRecord,
    },
    transfer::{
        check_already_reconciled, check_direct_single_transfer, compute_notification_hash,
        find_two_legged_match, validate_deep_link, AutoSyncNotificationConfig,
    },
    types::{Account, BankMutationResult, CryptoNetworkType, Liability, StockAsset, Transaction},
    wallet::{detect_network_type, extract_addresses, is_valid_address, truncate_address},
};
use serde::Deserialize;

fn parse_req<T: for<'de> Deserialize<'de>>(json: &str) -> Result<T, String> {
    serde_json::from_str(json).map_err(|e| format!("Invalid JSON input: {e}"))
}

fn to_json<T: serde::Serialize>(val: &T) -> Result<String, String> {
    serde_json::to_string(val).map_err(|e| format!("Serialization error: {e}"))
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct TextInputReq {
    input: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct HmacReq {
    key: String,
    message: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct TxHashReq {
    account_id: String,
    transaction_date: String,
    category: String,
    net_amount: f64,
    #[serde(default)]
    running_balance: Option<f64>,
    #[serde(default)]
    ticker: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct ContentReq {
    content: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct EncryptReq {
    plaintext: String,
    master_key: String,
    iv_hex: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct DecryptReq {
    payload: String,
    master_key: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct NetWorthReq {
    gross_assets: f64,
    liabilities: Vec<Liability>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct UtilizationReq {
    outstanding: f64,
    #[serde(default)]
    limit: Option<f64>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct DueAlertsReq {
    liabilities: Vec<Liability>,
    current_day: u32,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct ValidatePaymentReq {
    liability: Liability,
    source_account: Account,
    amount: f64,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct WalletAddressReq {
    address: String,
    #[serde(default)]
    network_type: Option<CryptoNetworkType>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct TruncateWalletReq {
    address: String,
    lead: usize,
    tail: usize,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct ExtractWalletsReq {
    text: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct ParseNumberReq {
    #[serde(default)]
    str: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct CategorizeStmtReq {
    desc: String,
    #[serde(rename = "type")]
    tx_type: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct ParseBankStmtReq {
    raw_text: String,
    default_year: i32,
    id_stamp: i64,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct ReconcileStmtReq {
    mutations: Vec<BankStatementMutation>,
    target_account: Account,
    existing_transactions: Vec<Transaction>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct DetBankParseReq {
    text: String,
    #[serde(default)]
    source_app_hint: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct DetBrokerParseReq {
    text: String,
    #[serde(default)]
    broker_hint: Option<String>,
    default_date: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct DirectTransferReq {
    parsed: BankMutationResult,
    text: String,
    accounts: Vec<Account>,
    id_stamp: i64,
    now_iso: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct TwoLeggedReq {
    incoming: BankMutationResult,
    text: String,
    current_account: Account,
    recent_transactions: Vec<Transaction>,
    user_accounts: Vec<Account>,
    now_ms: i64,
    window_ms: i64,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct AlreadyReconciledReq {
    incoming: BankMutationResult,
    current_account: Account,
    recent_transactions: Vec<Transaction>,
    now_ms: i64,
    window_ms: i64,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct ValidateDeepLinkReq {
    #[serde(default)]
    token: Option<String>,
    #[serde(default)]
    text: Option<String>,
    #[serde(default)]
    ts_raw: Option<String>,
    #[serde(default)]
    nonce: Option<String>,
    config: AutoSyncNotificationConfig,
    seen_nonces: Vec<String>,
    now_ms: i64,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct HeaderTextReq {
    header_text: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct CleanNumReq {
    str: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct RdnParseReq {
    text: String,
    institution: String,
    default_date: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct RdnDateReq {
    #[serde(default)]
    raw_date: Option<String>,
    default_date: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct RdnTickerReq {
    #[serde(default)]
    raw_ticker: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct RdnNormRecordReq {
    row: RawParsedRow,
    account_id: String,
    index: usize,
    default_date: String,
    id_stamp: i64,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct RdnReconcileBalReq {
    records: Vec<StandardizedRDNRecord>,
    #[serde(default)]
    opening_balance: Option<f64>,
    #[serde(default)]
    closing_balance: Option<f64>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct RdnEvalReq {
    records: Vec<StandardizedRDNRecord>,
    batch_id: String,
    existing_transactions: Vec<Transaction>,
    existing_hashes: Vec<String>,
    user_accounts: Vec<Account>,
    id_stamp: i64,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct RdnHoldingsReq {
    current_stocks: Vec<StockAsset>,
    record: StandardizedRDNRecord,
    #[serde(default)]
    rdn_account_id: Option<String>,
    id_stamp: i64,
    now_iso: String,
}

/// Dispatch any supported OmniWealth core operation by name and JSON payload.
pub fn dispatch_json(op: &str, payload_json: &str) -> Result<String, String> {
    match op {
        "sha256" => {
            let req: TextInputReq = parse_req(payload_json)?;
            to_json(&sha256(&req.input))
        }
        "hmacSha256" => {
            let req: HmacReq = parse_req(payload_json)?;
            to_json(&hmac_sha256(&req.key, &req.message))
        }
        "generateTransactionHash" => {
            let req: TxHashReq = parse_req(payload_json)?;
            to_json(&generate_transaction_hash(
                &req.account_id,
                &req.transaction_date,
                &req.category,
                req.net_amount,
                req.running_balance,
                req.ticker.as_deref(),
            ))
        }
        "computeFileChecksum" => {
            let req: ContentReq = parse_req(payload_json)?;
            to_json(&compute_file_checksum(&req.content))
        }
        "encryptPayload" => {
            let req: EncryptReq = parse_req(payload_json)?;
            let res = encrypt_payload_with_iv(&req.plaintext, &req.master_key, &req.iv_hex)?;
            to_json(&res)
        }
        "decryptPayload" => {
            let req: DecryptReq = parse_req(payload_json)?;
            let res = decrypt_payload(&req.payload, &req.master_key)?;
            to_json(&res)
        }
        "calculateTrueNetWorth" => {
            let req: NetWorthReq = parse_req(payload_json)?;
            to_json(&calculate_true_net_worth(
                req.gross_assets,
                &req.liabilities,
            ))
        }
        "calculateUtilization" => {
            let req: UtilizationReq = parse_req(payload_json)?;
            to_json(&calculate_utilization(req.outstanding, req.limit))
        }
        "getDueAlerts" => {
            let req: DueAlertsReq = parse_req(payload_json)?;
            to_json(&get_due_alerts(&req.liabilities, req.current_day))
        }
        "validatePayment" => {
            let req: ValidatePaymentReq = parse_req(payload_json)?;
            to_json(&validate_payment(
                &req.liability,
                &req.source_account,
                req.amount,
            ))
        }
        "isValidWalletAddress" => {
            let req: WalletAddressReq = parse_req(payload_json)?;
            to_json(&is_valid_address(&req.address, req.network_type.as_ref()))
        }
        "detectWalletNetwork" => {
            let req: WalletAddressReq = parse_req(payload_json)?;
            to_json(&detect_network_type(&req.address))
        }
        "truncateWalletAddress" => {
            let req: TruncateWalletReq = parse_req(payload_json)?;
            to_json(&truncate_address(&req.address, req.lead, req.tail))
        }
        "extractWalletAddresses" => {
            let req: ExtractWalletsReq = parse_req(payload_json)?;
            to_json(&extract_addresses(&req.text))
        }
        "parseStatementNumber" => {
            let req: ParseNumberReq = parse_req(payload_json)?;
            to_json(&parse_number(req.str.as_deref()))
        }
        "categorizeStatement" => {
            let req: CategorizeStmtReq = parse_req(payload_json)?;
            to_json(&categorize(&req.desc, &req.tx_type))
        }
        "parseBankStatement" => {
            let req: ParseBankStmtReq = parse_req(payload_json)?;
            to_json(&parse_bank_statement(
                &req.raw_text,
                req.default_year,
                req.id_stamp,
            ))
        }
        "reconcileStatementWithLedger" => {
            let req: ReconcileStmtReq = parse_req(payload_json)?;
            to_json(&reconcile_with_ledger(
                &req.mutations,
                &req.target_account,
                &req.existing_transactions,
            ))
        }
        "deterministicBankParse" => {
            let req: DetBankParseReq = parse_req(payload_json)?;
            to_json(&deterministic_bank_parse(
                &req.text,
                req.source_app_hint.as_deref(),
            ))
        }
        "deterministicBrokerParse" => {
            let req: DetBrokerParseReq = parse_req(payload_json)?;
            to_json(&deterministic_broker_parse(
                &req.text,
                req.broker_hint.as_deref(),
                &req.default_date,
            ))
        }
        "checkDirectSingleTransfer" => {
            let req: DirectTransferReq = parse_req(payload_json)?;
            to_json(&check_direct_single_transfer(
                &req.parsed,
                &req.text,
                &req.accounts,
                req.id_stamp,
                &req.now_iso,
            ))
        }
        "findTwoLeggedMatch" => {
            let req: TwoLeggedReq = parse_req(payload_json)?;
            to_json(&find_two_legged_match(
                &req.incoming,
                &req.text,
                &req.current_account,
                &req.recent_transactions,
                &req.user_accounts,
                req.now_ms,
                req.window_ms,
            ))
        }
        "checkAlreadyReconciled" => {
            let req: AlreadyReconciledReq = parse_req(payload_json)?;
            to_json(&check_already_reconciled(
                &req.incoming,
                &req.current_account,
                &req.recent_transactions,
                req.now_ms,
                req.window_ms,
            ))
        }
        "computeNotificationHash" => {
            let req: TextInputReq = parse_req(payload_json)?;
            to_json(&compute_notification_hash(&req.input))
        }
        "validateDeepLink" => {
            let req: ValidateDeepLinkReq = parse_req(payload_json)?;
            to_json(&validate_deep_link(
                req.token.as_deref(),
                req.text.as_deref(),
                req.ts_raw.as_deref(),
                req.nonce.as_deref(),
                &req.config,
                &req.seen_nonces,
                req.now_ms,
            ))
        }
        "rdnDetectInstitution" => {
            let req: HeaderTextReq = parse_req(payload_json)?;
            to_json(&detect_institution(&req.header_text))
        }
        "rdnDetectStatementType" => {
            let req: HeaderTextReq = parse_req(payload_json)?;
            to_json(&detect_statement_type(&req.header_text))
        }
        "rdnCleanNumber" => {
            let req: CleanNumReq = parse_req(payload_json)?;
            to_json(&clean_number(&req.str))
        }
        "rdnParseBankMutation" => {
            let req: RdnParseReq = parse_req(payload_json)?;
            to_json(&parse_bank_mutation(
                &req.text,
                &req.institution,
                &req.default_date,
            ))
        }
        "rdnParseTradeConfirmation" => {
            let req: RdnParseReq = parse_req(payload_json)?;
            to_json(&parse_trade_confirmation(
                &req.text,
                &req.institution,
                &req.default_date,
            ))
        }
        "rdnCategorize" => {
            let req: RawParsedRow = parse_req(payload_json)?;
            to_json(&categorize_rdn(&req))
        }
        "rdnNormalizeDate" => {
            let req: RdnDateReq = parse_req(payload_json)?;
            to_json(&normalize_rdn_date(
                req.raw_date.as_deref(),
                &req.default_date,
            ))
        }
        "rdnNormalizeTicker" => {
            let req: RdnTickerReq = parse_req(payload_json)?;
            to_json(&normalize_ticker(req.raw_ticker.as_deref()))
        }
        "rdnNormalizeRecord" => {
            let req: RdnNormRecordReq = parse_req(payload_json)?;
            to_json(&normalize_record(
                &req.row,
                &req.account_id,
                req.index,
                &req.default_date,
                req.id_stamp,
            ))
        }
        "rdnReconcileBalances" => {
            let req: RdnReconcileBalReq = parse_req(payload_json)?;
            to_json(&reconcile_balances(
                &req.records,
                req.opening_balance,
                req.closing_balance,
            ))
        }
        "rdnEvaluateRecords" => {
            let req: RdnEvalReq = parse_req(payload_json)?;
            to_json(&evaluate_records(
                &req.records,
                &req.batch_id,
                &req.existing_transactions,
                &req.existing_hashes,
                &req.user_accounts,
                req.id_stamp,
            ))
        }
        "rdnRecalibrateHoldings" => {
            let req: RdnHoldingsReq = parse_req(payload_json)?;
            to_json(&recalibrate_stock_holdings(
                &req.current_stocks,
                &req.record,
                req.rdn_account_id.as_deref(),
                req.id_stamp,
                &req.now_iso,
            ))
        }
        _ => Err(format!("Unsupported OmniWealth Rust operation: {op}")),
    }
}
