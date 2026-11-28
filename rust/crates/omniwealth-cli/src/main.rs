#![forbid(unsafe_code)]

use omniwealth_core::{
    bank_statement::parse_bank_statement,
    crypto::{decrypt_payload, encrypt_payload_with_iv, hmac_sha256, sha256},
    dispatch::dispatch_json,
    mutation::deterministic_bank_parse,
    wallet::extract_addresses,
};
use std::env;
use std::io::{self, Read};
use std::time::Instant;

fn run_benchmark(iterations: usize) {
    let secret = "omniwealth-benchmark-key-2026";
    let iv = "0123456789abcdef0123456789abcdef";
    let payload = r#"{"account":"BCA Tahapan","balance":25500000,"ticker":"BBRI.JK"}"#;
    let stmt = "BCA TAHAPAN\nSaldo Awal : Rp 10.500.000,00\n02/09 TRSF E-BANKING CR 500,000.00 11,000,000.00\n05/09 QRIS KOPI KENANGAN DB 48,500.00 10,951,500.00\nSaldo Akhir : Rp 10.951.500,00";
    let notif = "Top up saldo RDN Rp 1.000.000 dari Kantong Utama ke RDN Stockbit Jago berhasil";
    let wallet_text = "Treasury 0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045 and bc1qxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlh";

    let t0 = Instant::now();
    let mut checksum = 0usize;
    for _ in 0..iterations {
        let h = sha256(notif);
        let mac = hmac_sha256(secret, &h);
        checksum ^= mac.len();
    }
    let crypto_ms = t0.elapsed().as_secs_f64() * 1000.0;

    let t1 = Instant::now();
    for _ in 0..(iterations / 5).max(1) {
        if let Ok(enc) = encrypt_payload_with_iv(payload, secret, iv) {
            if let Ok(dec) = decrypt_payload(&enc, secret) {
                checksum ^= dec.len();
            }
        }
    }
    let enc_ms = t1.elapsed().as_secs_f64() * 1000.0;

    let t2 = Instant::now();
    for _ in 0..(iterations / 10).max(1) {
        let parsed = parse_bank_statement(stmt, 2026, 1);
        let mut_res = deterministic_bank_parse(notif, Some("jago"));
        let addrs = extract_addresses(wallet_text);
        checksum ^= parsed.mutations.len() ^ (mut_res.amount as usize) ^ addrs.len();
    }
    let parse_ms = t2.elapsed().as_secs_f64() * 1000.0;

    println!(
        "{{\"iterations\":{iterations},\"cryptoHashHmacMs\":{crypto_ms:.3},\"encryptDecryptMs\":{enc_ms:.3},\"statementMutationWalletMs\":{parse_ms:.3},\"checksum\":{checksum}}}"
    );
}

fn main() {
    let args: Vec<String> = env::args().collect();
    if args.iter().any(|a| a == "--bench") {
        run_benchmark(5_000);
        return;
    }

    if let Some(pos) = args.iter().position(|a| a == "--op") {
        let Some(op) = args.get(pos + 1) else {
            eprintln!("Missing operation name after --op");
            std::process::exit(1);
        };
        let mut input = String::new();
        if let Err(e) = io::stdin().read_to_string(&mut input) {
            eprintln!("Failed reading stdin: {e}");
            std::process::exit(1);
        }
        match dispatch_json(op, &input) {
            Ok(out) => println!("{out}"),
            Err(err) => {
                eprintln!("{err}");
                std::process::exit(1);
            }
        }
        return;
    }

    println!("omniwealth-cli v2.0.0 — usage: omniwealth-cli --bench | omniwealth-cli --op <name>");
}
