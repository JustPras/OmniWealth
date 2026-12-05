import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { AccountType } from '../../types';
import { InstitutionSpec, resolveInstitutionByName } from '../../constants/institutions';
import { Icon } from './icon';
import { fontSansExtraBold, useTheme } from '../../theme/tokens';

export interface InstitutionLogoProps {
  institution?: InstitutionSpec;
  accountName?: string;
  accountType?: AccountType;
  size?: number;
}

/**
 * High-contrast vector-inspired institution badge for Indonesian banks, RDN, and e-wallets.
 * Automatically resolves from existing account names (`BRI`, `Seabank`, `Jago`, `Dompet EVM`, etc.).
 */
export const InstitutionLogo: React.FC<InstitutionLogoProps> = ({
  institution,
  accountName,
  accountType,
  size = 36,
}) => {
  const theme = useTheme();
  const resolved =
    institution || (accountName ? resolveInstitutionByName(accountName, accountType) : undefined);

  const cornerRadius = Math.round(size * 0.28);

  if (resolved) {
    const codeLen = resolved.badgeCode.length;
    const fontSize =
      codeLen >= 4 ? Math.max(9, Math.round(size * 0.26)) : Math.max(10, Math.round(size * 0.31));

    return (
      <View
        style={[
          styles.badge,
          {
            width: size,
            height: size,
            borderRadius: cornerRadius,
            backgroundColor: resolved.bgColor,
          },
        ]}
      >
        {resolved.accentColor ? (
          <View
            style={[
              styles.accentStrip,
              { backgroundColor: resolved.accentColor },
            ]}
          />
        ) : null}
        <Text
          style={[
            styles.codeText,
            {
              fontSize,
              color: '#FFFFFF',
            },
          ]}
          numberOfLines={1}
        >
          {resolved.badgeCode}
        </Text>
      </View>
    );
  }

  // Fallback icon for custom / Web3 accounts (e.g. Dompet EVM)
  const isCrypto =
    accountType === 'CRYPTO_WALLET' ||
    (accountName || '').toLowerCase().includes('evm') ||
    (accountName || '').toLowerCase().includes('kripto');

  const fallbackBg = isCrypto
    ? theme.warningBg
    : accountType === 'RDN'
      ? theme.gainBg
      : accountType === 'E-WALLET'
        ? theme.tintSoft
        : theme.cardElevated;

  const fallbackColor = isCrypto
    ? theme.warning
    : accountType === 'RDN'
      ? theme.gain
      : accountType === 'E-WALLET'
        ? theme.tintText
        : theme.textMuted;

  const iconName = isCrypto
    ? 'Coins'
    : accountType === 'RDN'
      ? 'TrendingUp'
      : accountType === 'E-WALLET'
        ? 'Smartphone'
        : 'Landmark';

  return (
    <View
      style={[
        styles.badge,
        {
          width: size,
          height: size,
          borderRadius: cornerRadius,
          backgroundColor: fallbackBg,
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: theme.hairline,
        },
      ]}
    >
      <Icon name={iconName} size={Math.round(size * 0.48)} color={fallbackColor} />
    </View>
  );
};

const styles = StyleSheet.create({
  badge: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    position: 'relative',
  },
  accentStrip: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 3,
    opacity: 0.9,
  },
  codeText: {
    fontFamily: fontSansExtraBold,
    letterSpacing: -0.3,
    textAlign: 'center',
  },
});
