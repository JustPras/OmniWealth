use crate::types::{Account, Liability};
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TrueNetWorthSummary {
    pub gross_assets: f64,
    pub total_liabilities: f64,
    pub true_net_worth: f64,
    pub debt_to_asset_ratio_percent: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreditUtilizationInfo {
    pub used_amount: f64,
    pub credit_limit: f64,
    pub utilization_percent: u32,
    pub is_high_utilization: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DueLiabilityAlert {
    pub liability: Liability,
    pub days_left: i32,
    pub due_date: u32,
    pub is_due_today: bool,
    pub is_overdue: bool,
    pub is_due_soon: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PaymentValidationResult {
    pub is_valid: bool,
    pub remaining_liability: f64,
    pub remaining_account_balance: f64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub error: Option<String>,
}

pub fn calculate_true_net_worth(
    gross_assets: f64,
    liabilities: &[Liability],
) -> TrueNetWorthSummary {
    let total_liabilities: f64 = liabilities
        .iter()
        .map(|l| {
            if l.outstanding_amount.is_finite() {
                l.outstanding_amount
            } else {
                0.0
            }
        })
        .sum();
    let true_net_worth = gross_assets - total_liabilities;
    let raw_ratio = if gross_assets > 0.0 {
        (total_liabilities / gross_assets) * 100.0
    } else if total_liabilities > 0.0 {
        100.0
    } else {
        0.0
    };

    TrueNetWorthSummary {
        gross_assets,
        total_liabilities,
        true_net_worth,
        debt_to_asset_ratio_percent: (raw_ratio * 10.0).round() / 10.0,
    }
}

pub fn calculate_utilization(outstanding: f64, limit: Option<f64>) -> CreditUtilizationInfo {
    let valid_limit = limit.filter(|v| v.is_finite()).unwrap_or(0.0).max(0.0);
    let used = if outstanding.is_finite() {
        outstanding.max(0.0)
    } else {
        0.0
    };

    if valid_limit == 0.0 {
        return CreditUtilizationInfo {
            used_amount: used,
            credit_limit: 0.0,
            utilization_percent: 0,
            is_high_utilization: false,
        };
    }

    let ratio = ((used / valid_limit) * 100.0).round().min(100.0) as u32;
    CreditUtilizationInfo {
        used_amount: used,
        credit_limit: valid_limit,
        utilization_percent: ratio,
        is_high_utilization: ratio > 30,
    }
}

pub fn get_due_alerts(liabilities: &[Liability], current_day: u32) -> Vec<DueLiabilityAlert> {
    let mut alerts: Vec<DueLiabilityAlert> = liabilities
        .iter()
        .filter_map(|l| {
            let due = l.due_date?;
            if l.outstanding_amount <= 0.0 || due < 1 {
                return None;
            }
            let days_left = due as i32 - current_day as i32;
            let is_overdue = current_day > due;
            let is_due_today = current_day == due;
            let is_due_soon = !is_overdue && (0..=7).contains(&days_left);

            Some(DueLiabilityAlert {
                liability: l.clone(),
                days_left,
                due_date: due,
                is_due_today,
                is_overdue,
                is_due_soon,
            })
        })
        .collect();

    alerts.sort_by(|a, b| {
        b.is_overdue
            .cmp(&a.is_overdue)
            .then_with(|| b.is_due_today.cmp(&a.is_due_today))
            .then_with(|| a.days_left.cmp(&b.days_left))
    });

    alerts
}

pub fn validate_payment(
    liability: &Liability,
    source_account: &Account,
    amount: f64,
) -> PaymentValidationResult {
    if amount <= 0.0 || !amount.is_finite() {
        return PaymentValidationResult {
            is_valid: false,
            remaining_liability: liability.outstanding_amount,
            remaining_account_balance: source_account.balance,
            error: Some("Nominal pembayaran harus lebih besar dari Rp 0".to_string()),
        };
    }

    if source_account.balance < amount {
        return PaymentValidationResult {
            is_valid: false,
            remaining_liability: liability.outstanding_amount,
            remaining_account_balance: source_account.balance,
            error: Some(format!("Saldo {} tidak mencukupi", source_account.name)),
        };
    }

    PaymentValidationResult {
        is_valid: true,
        remaining_liability: (liability.outstanding_amount - amount).max(0.0),
        remaining_account_balance: source_account.balance - amount,
        error: None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample_liability(id: &str, outstanding: f64, due_date: Option<u32>) -> Liability {
        Liability {
            id: id.to_string(),
            name: format!("Card {id}"),
            liability_type: "CREDIT_CARD".to_string(),
            institution: "BCA".to_string(),
            total_amount: 10_000_000.0,
            outstanding_amount: outstanding,
            credit_limit: Some(10_000_000.0),
            interest_rate: None,
            minimum_payment: None,
            due_date,
            account_id: None,
            color: None,
            icon: None,
            notes: None,
            updated_at: Some("2026-10-01T00:00:00.000Z".to_string()),
            extra: std::collections::BTreeMap::new(),
        }
    }

    #[test]
    fn computes_net_worth_and_utilization() {
        let libs = vec![sample_liability("1", 3_500_000.0, Some(15))];
        let summary = calculate_true_net_worth(10_000_000.0, &libs);
        assert_eq!(summary.true_net_worth, 6_500_000.0);
        assert_eq!(summary.debt_to_asset_ratio_percent, 35.0);

        let util = calculate_utilization(3_500_000.0, Some(10_000_000.0));
        assert_eq!(util.utilization_percent, 35);
        assert!(util.is_high_utilization);
    }

    #[test]
    fn sorts_due_alerts_overdue_first() {
        let libs = vec![
            sample_liability("soon", 1_000_000.0, Some(18)),
            sample_liability("overdue", 2_000_000.0, Some(10)),
            sample_liability("today", 500_000.0, Some(15)),
        ];
        let alerts = get_due_alerts(&libs, 15);
        assert_eq!(alerts[0].liability.id, "overdue");
        assert_eq!(alerts[1].liability.id, "today");
        assert_eq!(alerts[2].liability.id, "soon");
    }
}
