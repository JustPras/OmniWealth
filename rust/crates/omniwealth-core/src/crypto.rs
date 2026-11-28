use sha2::{Digest, Sha256};

const BLOCK_SIZE: usize = 64;

fn encode_hex(bytes: &[u8]) -> String {
    const HEX_DIGITS: &[u8; 16] = b"0123456789abcdef";
    let mut out = String::with_capacity(bytes.len() * 2);
    for &b in bytes {
        out.push(HEX_DIGITS[(b >> 4) as usize] as char);
        out.push(HEX_DIGITS[(b & 0x0f) as usize] as char);
    }
    out
}

fn decode_hex(hex: &str) -> Result<Vec<u8>, String> {
    if !hex.len().is_multiple_of(2) {
        return Err("Invalid hex length".to_string());
    }
    let bytes = hex.as_bytes();
    let mut out = Vec::with_capacity(bytes.len() / 2);
    for chunk in bytes.as_chunks::<2>().0 {
        let hi = hex_nibble(chunk[0])?;
        let lo = hex_nibble(chunk[1])?;
        out.push((hi << 4) | lo);
    }
    Ok(out)
}

fn hex_nibble(b: u8) -> Result<u8, String> {
    match b {
        b'0'..=b'9' => Ok(b - b'0'),
        b'a'..=b'f' => Ok(b - b'a' + 10),
        b'A'..=b'F' => Ok(b - b'A' + 10),
        _ => Err("Invalid hex character".to_string()),
    }
}

fn constant_time_eq(a: &str, b: &str) -> bool {
    let ab = a.as_bytes();
    let bb = b.as_bytes();
    if ab.len() != bb.len() {
        return false;
    }
    let mut diff: u8 = 0;
    for (&x, &y) in ab.iter().zip(bb.iter()) {
        diff |= x ^ y;
    }
    diff == 0
}

/// Compute lowercase hex SHA-256 over UTF-8 bytes.
pub fn sha256_bytes(data: &[u8]) -> String {
    let digest = Sha256::digest(data);
    encode_hex(&digest)
}

/// Compute lowercase hex SHA-256 matching `src/utils/crypto.ts::sha256` for ASCII/UTF-8 strings.
pub fn sha256(input: &str) -> String {
    sha256_bytes(input.as_bytes())
}

/// Compute file checksum (`computeFileChecksum`).
pub fn compute_file_checksum(content: &str) -> String {
    sha256(content)
}

/// Compute idempotency hash for RDN/bank records matching `generateTransactionHash`.
pub fn generate_transaction_hash(
    account_id: &str,
    transaction_date: &str,
    category: &str,
    net_amount: f64,
    running_balance: Option<f64>,
    ticker: Option<&str>,
) -> String {
    let norm_date = transaction_date
        .split('T')
        .next()
        .unwrap_or(transaction_date);
    let norm_amount = format!("{net_amount:.2}");
    let norm_balance = match running_balance {
        Some(bal) if bal.is_finite() => format!("{bal:.2}"),
        _ => "NONE".to_string(),
    };
    let norm_ticker = match ticker {
        Some(t) if !t.trim().is_empty() => t.trim().to_uppercase(),
        _ => "NONE".to_string(),
    };

    let raw = format!(
        "{}|{}|{}|{}|{}|{}",
        account_id,
        norm_date,
        category.to_uppercase(),
        norm_amount,
        norm_balance,
        norm_ticker
    );
    sha256(&raw)
}

/// Compute HMAC-SHA256 matching `src/utils/crypto.ts::hmacSha256` byte-for-byte.
/// Preserves TS behavior when `key.len() > 64`: hashes key into its 64-byte ASCII hex form.
pub fn hmac_sha256(key: &str, message: &str) -> String {
    let mut key_block = [0u8; BLOCK_SIZE];
    let key_bytes = key.as_bytes();
    if key_bytes.len() > BLOCK_SIZE {
        let hashed_hex = sha256_bytes(key_bytes);
        key_block.copy_from_slice(&hashed_hex.as_bytes()[..BLOCK_SIZE]);
    } else {
        key_block[..key_bytes.len()].copy_from_slice(key_bytes);
    }

    let mut o_key_pad = [0u8; BLOCK_SIZE];
    let mut i_key_pad = [0u8; BLOCK_SIZE];
    for idx in 0..BLOCK_SIZE {
        o_key_pad[idx] = key_block[idx] ^ 0x5c;
        i_key_pad[idx] = key_block[idx] ^ 0x36;
    }

    let mut inner_hasher = Sha256::new();
    inner_hasher.update(i_key_pad);
    inner_hasher.update(message.as_bytes());
    let inner_digest = inner_hasher.finalize();

    let mut outer_hasher = Sha256::new();
    outer_hasher.update(o_key_pad);
    outer_hasher.update(inner_digest);
    let outer_digest = outer_hasher.finalize();

    encode_hex(&outer_digest)
}

/// Encrypt plaintext with a caller-supplied 32-char CSPRNG IV hex string (`16` bytes),
/// producing `enc:v1:<iv_hex>:<ciphertext_hex>:<mac_hex>` identical to `crypto.ts`.
pub fn encrypt_payload_with_iv(
    plaintext: &str,
    master_key: &str,
    iv_hex: &str,
) -> Result<String, String> {
    if plaintext.is_empty() {
        return Ok(String::new());
    }
    if master_key.is_empty() {
        return Err("Master encryption key is required".to_string());
    }
    if iv_hex.len() != 32 || decode_hex(iv_hex).is_err() {
        return Err("IV hex must be 32 valid hexadecimal characters".to_string());
    }

    let utf8_bytes = plaintext.as_bytes();
    let mut cipher_bytes = Vec::with_capacity(utf8_bytes.len());
    let mut counter: u64 = 0;
    let mut keystream = Vec::new();
    let mut keystream_idx = 0usize;

    for &b in utf8_bytes {
        if keystream_idx >= keystream.len() {
            let block_hash = hmac_sha256(master_key, &format!("{iv_hex}:{counter}"));
            counter = counter.saturating_add(1);
            keystream = decode_hex(&block_hash)?;
            keystream_idx = 0;
        }
        cipher_bytes.push(b ^ keystream[keystream_idx]);
        keystream_idx += 1;
    }

    let cipher_hex = encode_hex(&cipher_bytes);
    let mac = hmac_sha256(master_key, &format!("{iv_hex}:{cipher_hex}"));
    Ok(format!("enc:v1:{iv_hex}:{cipher_hex}:{mac}"))
}

/// Decrypt `enc:v1:...` payload with constant-time MAC check, preserving plaintext fallback.
pub fn decrypt_payload(payload: &str, master_key: &str) -> Result<String, String> {
    if payload.is_empty() {
        return Ok(String::new());
    }
    if !payload.starts_with("enc:v1:") {
        return Ok(payload.to_string());
    }

    let parts: Vec<&str> = payload.split(':').collect();
    if parts.len() != 5 {
        return Err("Invalid encrypted payload format".to_string());
    }

    let iv_hex = parts[2];
    let cipher_hex = parts[3];
    let expected_mac = parts[4];

    let actual_mac = hmac_sha256(master_key, &format!("{iv_hex}:{cipher_hex}"));
    if !constant_time_eq(&actual_mac, expected_mac) {
        return Err(
            "Encrypted payload MAC verification failed (tampered data or wrong key)".to_string(),
        );
    }

    let cipher_bytes = decode_hex(cipher_hex)?;
    let mut decrypted = Vec::with_capacity(cipher_bytes.len());
    let mut counter: u64 = 0;
    let mut keystream = Vec::new();
    let mut keystream_idx = 0usize;

    for &b in &cipher_bytes {
        if keystream_idx >= keystream.len() {
            let block_hash = hmac_sha256(master_key, &format!("{iv_hex}:{counter}"));
            counter = counter.saturating_add(1);
            keystream = decode_hex(&block_hash)?;
            keystream_idx = 0;
        }
        decrypted.push(b ^ keystream[keystream_idx]);
        keystream_idx += 1;
    }

    String::from_utf8(decrypted).map_err(|_| "Decrypted payload is not valid UTF-8".to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rfc_sha256_and_hmac_vectors() {
        assert_eq!(
            sha256("abc"),
            "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
        );
        // RFC 4231 Test Case 2: key = "Jefe", data = "what do ya want for nothing?"
        assert_eq!(
            hmac_sha256("Jefe", "what do ya want for nothing?"),
            "5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843"
        );
    }

    #[test]
    fn long_key_hmac_matches_ts_behavior() {
        let long_key = "k".repeat(80);
        let mac1 = hmac_sha256(&long_key, "hello");
        let mac2 = hmac_sha256(&sha256(&long_key), "hello");
        assert_eq!(mac1, mac2);
    }

    #[test]
    fn encrypt_decrypt_roundtrip_and_tamper_detection() {
        let iv = "00112233445566778899aabbccddeeff";
        let secret = "master-secret-key";
        let plain = r#"{"saldo":1500000,"note":"Rp 50.000 • BCA"}"#;

        let encrypted = encrypt_payload_with_iv(plain, secret, iv).expect("encrypt");
        assert!(encrypted.starts_with("enc:v1:"));

        let decrypted = decrypt_payload(&encrypted, secret).expect("decrypt");
        assert_eq!(decrypted, plain);

        // Tamper ciphertext byte
        let mut tampered = encrypted.clone().into_bytes();
        let last_idx = tampered.len() - 1;
        tampered[last_idx] = if tampered[last_idx] == b'a' {
            b'b'
        } else {
            b'a'
        };
        let tampered_str = String::from_utf8(tampered).expect("ascii");
        assert!(decrypt_payload(&tampered_str, secret).is_err());

        // Legacy plaintext passthrough
        assert_eq!(
            decrypt_payload(r#"[{"id":"1"}]"#, secret).expect("legacy"),
            r#"[{"id":"1"}]"#
        );
    }
}
