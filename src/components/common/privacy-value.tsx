import React from 'react';
import { TextStyle, StyleProp, StyleSheet } from 'react-native';
import { useWealth } from '../../store/wealth-context';
import { formatCurrency } from '../../utils/format';
import { color, fontSansSemiBold, useTheme } from '../../theme/tokens';
import { RollingNumber } from './rolling-number';

interface PrivacyValueProps {
  value: number | string;
  isCurrency?: boolean;
  compact?: boolean;
  prefix?: string;
  suffix?: string;
  style?: StyleProp<TextStyle>;
  maskedLength?: number;
  instant?: boolean;
}

export const PrivacyValue: React.FC<PrivacyValueProps> = ({
  value,
  isCurrency = true,
  compact = false,
  prefix = '',
  suffix = '',
  style,
  maskedLength = 4,
  instant = false,
}) => {
  const theme = useTheme();
  const { privacyMode, currency, usdRate } = useWealth();

  if (privacyMode) {
    const stars = '*'.repeat(Math.max(4, maskedLength));
    const currencyPrefix = currency === 'USD' ? '$' : 'Rp ';
    const maskedText = isCurrency ? `${currencyPrefix}${stars}` : stars;
    return (
      <RollingNumber
        text={maskedText}
        instant={instant}
        selectable={false}
        accessibilityLabel="Nominal disensor"
        style={[styles.tabularText, { color: theme.text }, style]}
      />
    );
  }

  let display = '';
  if (typeof value === 'number') {
    display = isCurrency ? formatCurrency(value, currency, usdRate, compact) : value.toString();
  } else {
    display = value;
  }

  return (
    <RollingNumber
      text={`${prefix}${display}${suffix}`}
      instant={instant}
      selectable
      style={[styles.tabularText, { color: theme.text }, style]}
    />
  );
};

const styles = StyleSheet.create({
  tabularText: {
    fontFamily: fontSansSemiBold,
    fontVariant: ['tabular-nums'],
    color: color.text,
  },
});
