use flate2::read::ZlibDecoder;
use regex::bytes::RegexBuilder as BytesRegexBuilder;
use regex::Regex;
use std::io::Read;
use std::sync::OnceLock;

fn stream_re() -> Option<&'static regex::bytes::Regex> {
    static RE: OnceLock<Option<regex::bytes::Regex>> = OnceLock::new();
    RE.get_or_init(|| {
        BytesRegexBuilder::new(r"(?-u)stream\r?\n(.*?)\r?\nendstream")
            .dot_matches_new_line(true)
            .build()
            .ok()
    })
    .as_ref()
}

fn hex_tj_re() -> Option<&'static Regex> {
    static RE: OnceLock<Option<Regex>> = OnceLock::new();
    RE.get_or_init(|| Regex::new(r"<([0-9A-Fa-f]+)>\s*Tj").ok())
        .as_ref()
}

fn paren_tj_re() -> Option<&'static Regex> {
    static RE: OnceLock<Option<Regex>> = OnceLock::new();
    RE.get_or_init(|| Regex::new(r"\(([^)]+)\)\s*Tj").ok())
        .as_ref()
}

fn array_tj_re() -> Option<&'static Regex> {
    static RE: OnceLock<Option<Regex>> = OnceLock::new();
    RE.get_or_init(|| Regex::new(r"\[(.*?)\]\s*TJ").ok())
        .as_ref()
}

fn inner_paren_re() -> Option<&'static Regex> {
    static RE: OnceLock<Option<Regex>> = OnceLock::new();
    RE.get_or_init(|| Regex::new(r"\(([^)]*)\)").ok()).as_ref()
}

fn multi_space_re() -> Option<&'static Regex> {
    static RE: OnceLock<Option<Regex>> = OnceLock::new();
    RE.get_or_init(|| Regex::new(r"\s{2,}").ok()).as_ref()
}

fn kerned_word_re() -> Option<&'static Regex> {
    static RE: OnceLock<Option<Regex>> = OnceLock::new();
    RE.get_or_init(|| Regex::new(r"^(\S\s)+\S$").ok()).as_ref()
}

fn any_space_re() -> Option<&'static Regex> {
    static RE: OnceLock<Option<Regex>> = OnceLock::new();
    RE.get_or_init(|| Regex::new(r"\s+").ok()).as_ref()
}

fn bytes_to_latin1(bytes: &[u8]) -> String {
    bytes.iter().map(|&b| char::from(b)).collect()
}

fn try_inflate_zlib(raw: &[u8]) -> Option<Vec<u8>> {
    let mut decoder = ZlibDecoder::new(raw);
    let mut inflated = Vec::new();
    if decoder.read_to_end(&mut inflated).is_ok() {
        Some(inflated)
    } else {
        None
    }
}

/// Extract clean text from raw PDF binary buffer (`FlateDecode` zlib streams + `Tj`/`TJ` ops),
/// preserving byte-level parity with `PDFExtractorService.extractTextFromBuffer`.
pub fn extract_text_from_buffer(pdf_bytes: &[u8]) -> String {
    let mut full_text = String::new();

    if let Some(re) = stream_re() {
        for caps in re.captures_iter(pdf_bytes) {
            let Some(stream_match) = caps.get(1) else {
                continue;
            };
            let raw_bytes = stream_match.as_bytes();
            let content_bytes = try_inflate_zlib(raw_bytes);
            let content = match content_bytes.as_deref() {
                Some(inflated) => bytes_to_latin1(inflated),
                None => bytes_to_latin1(raw_bytes),
            };

            // 1. Hex encoded string: <48656c6c6f> Tj
            if let Some(hex_re) = hex_tj_re() {
                for hm in hex_re.captures_iter(&content) {
                    if let Some(hex_match) = hm.get(1) {
                        let hex = hex_match.as_str();
                        let hex_bytes = hex.as_bytes();
                        let mut idx = 0usize;
                        while idx + 1 < hex_bytes.len() {
                            if let Ok(pair) = std::str::from_utf8(&hex_bytes[idx..idx + 2]) {
                                if let Ok(val) = u8::from_str_radix(pair, 16) {
                                    full_text.push(char::from(val));
                                }
                            }
                            idx += 2;
                        }
                        if !hex_bytes.len().is_multiple_of(2) {
                            if let Ok(last) = std::str::from_utf8(&hex_bytes[hex_bytes.len() - 1..])
                            {
                                if let Ok(val) = u8::from_str_radix(last, 16) {
                                    full_text.push(char::from(val));
                                }
                            }
                        }
                        full_text.push(' ');
                    }
                }
            }

            // 2. Standard string: (text) Tj
            if let Some(tj_re) = paren_tj_re() {
                for m in tj_re.captures_iter(&content) {
                    if let Some(txt) = m.get(1) {
                        full_text.push_str(txt.as_str());
                        full_text.push(' ');
                    }
                }
            }

            // 3. Array of strings: [(text) 10 (text2)] TJ
            if let (Some(arr_re), Some(inner_re)) = (array_tj_re(), inner_paren_re()) {
                for m in arr_re.captures_iter(&content) {
                    if let Some(inner) = m.get(1) {
                        for pm in inner_re.captures_iter(inner.as_str()) {
                            if let Some(part) = pm.get(1) {
                                full_text.push_str(part.as_str());
                            }
                        }
                        full_text.push(' ');
                    }
                }
            }
        }
    }

    // Strip UTF-16BE null bytes
    let cleaned = full_text.replace('\0', "");

    // Normalize kerned uppercase headings like "S T O C K B I T" -> "STOCKBIT"
    let normalized_lines: Vec<String> = cleaned
        .lines()
        .map(|line| {
            let trimmed_line = line.trim();
            let segments: Vec<&str> = match multi_space_re() {
                Some(re) => re.split(trimmed_line).collect(),
                None => vec![trimmed_line],
            };
            let cleaned_segments: Vec<String> = segments
                .into_iter()
                .map(|w| {
                    let wt = w.trim();
                    if kerned_word_re().is_some_and(|re| re.is_match(wt)) {
                        match any_space_re() {
                            Some(re) => re.replace_all(w, "").into_owned(),
                            None => w.replace(' ', ""),
                        }
                    } else {
                        w.to_string()
                    }
                })
                .collect();
            cleaned_segments.join(" ")
        })
        .collect();

    normalized_lines.join("\n").trim().to_string()
}

#[cfg(test)]
mod tests {
    use super::*;
    use flate2::write::ZlibEncoder;
    use flate2::Compression;
    use std::io::Write;

    #[test]
    fn extracts_compressed_flatedecode_and_kerned_text() {
        let stream_body =
            b"BT (  S T O C K B I T  ) Tj [(PORTFOLIO) -10 ( STATEMENT)] TJ <42425249> Tj ET";
        let mut encoder = ZlibEncoder::new(Vec::new(), Compression::default());
        encoder.write_all(stream_body).expect("compress");
        let compressed = encoder.finish().expect("finish");

        let mut pdf = Vec::new();
        pdf.extend_from_slice(b"%PDF-1.4\n1 0 obj\n<< /Filter /FlateDecode >>\nstream\n");
        pdf.extend_from_slice(&compressed);
        pdf.extend_from_slice(b"\nendstream\nendobj\n%%EOF");

        let extracted = extract_text_from_buffer(&pdf);
        assert!(extracted.contains("STOCKBIT"), "got: {extracted}");
        assert!(
            extracted.contains("PORTFOLIO STATEMENT"),
            "got: {extracted}"
        );
        assert!(extracted.contains("BBRI"), "got: {extracted}");
    }
}
