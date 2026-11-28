/// High-precision 4-decimal fixed-point money representation (`SCALE = 10_000`),
/// matching `src/utils/decimal.ts` without IEEE-754 accumulation drift.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Default)]
pub struct Decimal(i128);

impl Decimal {
    pub const SCALE: i128 = 10_000;

    /// Construct from an unscaled integer value (e.g. `from_int(50)` -> `50.0000`).
    pub const fn from_int(value: i128) -> Self {
        Self(value.saturating_mul(Self::SCALE))
    }

    /// Construct directly from a pre-scaled `i128` value (`raw / 10_000`).
    pub const fn from_scaled(scaled: i128) -> Self {
        Self(scaled)
    }

    /// Return the underlying scaled integer (`value * 10_000`).
    pub const fn scaled(self) -> i128 {
        self.0
    }

    /// Convert an `f64` rounded to 4 decimal places (`toFixed(4)` parity).
    pub fn from_f64(value: f64) -> Self {
        if !value.is_finite() {
            return Self(0);
        }
        let fixed = format!("{value:.4}");
        Self::from_str_clean(&fixed)
    }

    /// Parse numeric string with comma stripping and 4-decimal truncation matching TS `new Decimal(str)`.
    pub fn from_str_clean(input: &str) -> Self {
        let clean = input.trim().replace(',', "");
        if clean.is_empty() || clean == "-" {
            return Self(0);
        }

        let is_negative = clean.starts_with('-');
        let abs_str = clean.trim_start_matches('-').trim_start_matches('+');
        if abs_str.is_empty() {
            return Self(0);
        }

        let mut parts = abs_str.splitn(3, '.');
        let int_str = parts.next().unwrap_or("0");
        let dec_str = parts.next().unwrap_or("");
        if parts.next().is_some() {
            return Self(0);
        }

        if (!int_str.is_empty() && !int_str.chars().all(|c| c.is_ascii_digit()))
            || !dec_str.chars().all(|c| c.is_ascii_digit())
        {
            return Self(0);
        }

        let int_val: i128 = if int_str.is_empty() {
            0
        } else {
            match int_str.parse::<i128>() {
                Ok(v) => v,
                Err(_) => return Self(0),
            }
        };

        let mut dec_chars: Vec<char> = dec_str.chars().take(4).collect();
        while dec_chars.len() < 4 {
            dec_chars.push('0');
        }
        let dec_padded: String = dec_chars.into_iter().collect();
        let dec_val: i128 = dec_padded.parse::<i128>().unwrap_or(0);

        let raw = int_val.saturating_mul(Self::SCALE).saturating_add(dec_val);
        if is_negative {
            Self(raw.saturating_neg())
        } else {
            Self(raw)
        }
    }

    pub const fn plus(self, other: Self) -> Self {
        Self(self.0.saturating_add(other.0))
    }

    pub const fn minus(self, other: Self) -> Self {
        Self(self.0.saturating_sub(other.0))
    }

    pub const fn times(self, other: Self) -> Self {
        Self(self.0.saturating_mul(other.0) / Self::SCALE)
    }

    pub fn divided_by(self, other: Self) -> Result<Self, &'static str> {
        if other.0 == 0 {
            return Err("Division by zero in Decimal calculation");
        }
        Ok(Self(self.0.saturating_mul(Self::SCALE) / other.0))
    }

    pub const fn abs(self) -> Self {
        Self(self.0.saturating_abs())
    }

    pub const fn is_zero(self) -> bool {
        self.0 == 0
    }

    pub const fn is_positive(self) -> bool {
        self.0 > 0
    }

    pub const fn is_negative(self) -> bool {
        self.0 < 0
    }

    pub fn to_f64(self) -> f64 {
        self.0 as f64 / Self::SCALE as f64
    }

    pub const fn to_cents(self) -> i128 {
        self.0 / 100
    }

    pub fn to_fixed(self, decimals: usize) -> String {
        format!("{:.*}", decimals, self.to_f64())
    }
}

#[cfg(test)]
mod tests {
    use super::Decimal;

    #[test]
    fn avoids_ieee754_float_drift() {
        let a = Decimal::from_f64(0.1);
        let b = Decimal::from_f64(0.2);
        let sum = a.plus(b);
        assert_eq!(sum.to_f64(), 0.3);
        assert_eq!(sum.to_fixed(2), "0.30");
    }

    #[test]
    fn string_parsing_truncates_and_strips_commas() {
        let d = Decimal::from_str_clean("1,250,000.987654");
        assert_eq!(d.scaled(), 12_500_009_876);
        assert_eq!(Decimal::from_str_clean("-42.5").to_f64(), -42.5);
        assert_eq!(Decimal::from_str_clean("invalid").scaled(), 0);
    }

    #[test]
    fn division_by_zero_returns_err() {
        let a = Decimal::from_int(100);
        let zero = Decimal::from_int(0);
        assert!(a.divided_by(zero).is_err());
    }
}
