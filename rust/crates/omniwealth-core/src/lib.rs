#![forbid(unsafe_code)]

use regex::Regex;
use std::sync::OnceLock;

pub mod bank_statement;
pub mod crypto;
pub mod decimal;
pub mod dispatch;
pub mod liability;
pub mod mutation;
pub mod pdf;
pub mod rdn;
pub mod transfer;
pub mod types;
pub mod wallet;

pub(crate) fn compile_cached<'a>(
    slot: &'a OnceLock<Option<Regex>>,
    pat: &str,
) -> Option<&'a Regex> {
    slot.get_or_init(|| Regex::new(pat).ok()).as_ref()
}
