import { AccountType } from '../types';

export interface InstitutionSpec {
  id: string;
  shortName: string;
  defaultAccountName: string;
  badgeCode: string;
  type: AccountType;
  bgColor: string;
  accentColor?: string;
  keywords: string[];
}

export const INSTITUTION_CATALOG: InstitutionSpec[] = [
  // BANK
  {
    id: 'bca',
    shortName: 'BCA',
    defaultAccountName: 'BCA Tahapan',
    badgeCode: 'BCA',
    type: 'BANK',
    bgColor: '#00529C',
    accentColor: '#38BDF8',
    keywords: ['bca', 'mybca', 'tahapan'],
  },
  {
    id: 'mandiri',
    shortName: 'Mandiri',
    defaultAccountName: "Mandiri Livin'",
    badgeCode: 'MDR',
    type: 'BANK',
    bgColor: '#003366',
    accentColor: '#F5B700',
    keywords: ['mandiri', 'livin'],
  },
  {
    id: 'bri',
    shortName: 'BRI / BRImo',
    defaultAccountName: 'BRI (BRImo)',
    badgeCode: 'BRI',
    type: 'BANK',
    bgColor: '#00529C',
    accentColor: '#F37021',
    keywords: ['bri', 'brimo'],
  },
  {
    id: 'bni',
    shortName: 'BNI / wondr',
    defaultAccountName: 'BNI Mobile',
    badgeCode: 'BNI',
    type: 'BANK',
    bgColor: '#C2410C',
    accentColor: '#2DD4BF',
    keywords: ['bni', 'wondr'],
  },
  {
    id: 'jago',
    shortName: 'Bank Jago',
    defaultAccountName: 'Bank Jago',
    badgeCode: 'JAGO',
    type: 'BANK',
    bgColor: '#6D28D9',
    accentColor: '#FBBF24',
    keywords: ['jago'],
  },
  {
    id: 'seabank',
    shortName: 'SeaBank',
    defaultAccountName: 'SeaBank',
    badgeCode: 'SEA',
    type: 'BANK',
    bgColor: '#E65100',
    accentColor: '#FDE68A',
    keywords: ['seabank'],
  },
  {
    id: 'jenius',
    shortName: 'Jenius',
    defaultAccountName: 'Jenius BTPN',
    badgeCode: 'JNS',
    type: 'BANK',
    bgColor: '#0369A1',
    accentColor: '#7DD3FC',
    keywords: ['jenius', 'btpn', 'smbc'],
  },
  {
    id: 'cimb',
    shortName: 'CIMB Niaga',
    defaultAccountName: 'CIMB Niaga',
    badgeCode: 'CIMB',
    type: 'BANK',
    bgColor: '#991B1B',
    accentColor: '#FCA5A5',
    keywords: ['cimb', 'niaga', 'octo'],
  },
  {
    id: 'permata',
    shortName: 'Permata',
    defaultAccountName: 'PermataBank',
    badgeCode: 'PRM',
    type: 'BANK',
    bgColor: '#15803D',
    accentColor: '#86EFAC',
    keywords: ['permata'],
  },

  // RDN
  {
    id: 'rdn-jago',
    shortName: 'RDN Stockbit Jago',
    defaultAccountName: 'RDN Stockbit Jago',
    badgeCode: 'RDN',
    type: 'RDN',
    bgColor: '#166534',
    accentColor: '#4ADE80',
    keywords: ['rdn stockbit jago', 'stockbit jago'],
  },
  {
    id: 'rdn-bca',
    shortName: 'RDN BCA',
    defaultAccountName: 'RDN Stockbit BCA',
    badgeCode: 'RDN',
    type: 'RDN',
    bgColor: '#00529C',
    accentColor: '#4ADE80',
    keywords: ['rdn stockbit bca', 'rdn bca'],
  },
  {
    id: 'rdn-mandiri',
    shortName: 'RDN Mandiri',
    defaultAccountName: 'RDN Mandiri Sekuritas',
    badgeCode: 'RDN',
    type: 'RDN',
    bgColor: '#003366',
    accentColor: '#F5B700',
    keywords: ['rdn mandiri', 'most'],
  },
  {
    id: 'rdn-ajaib',
    shortName: 'RDN Ajaib',
    defaultAccountName: 'RDN Ajaib Sekuritas',
    badgeCode: 'AJAIB',
    type: 'RDN',
    bgColor: '#1D4ED8',
    accentColor: '#93C5FD',
    keywords: ['ajaib'],
  },
  {
    id: 'rdn-mirae',
    shortName: 'RDN Mirae',
    defaultAccountName: 'RDN Mirae Asset',
    badgeCode: 'MIRA',
    type: 'RDN',
    bgColor: '#B45309',
    accentColor: '#FCD34D',
    keywords: ['mirae'],
  },

  // E-WALLET
  {
    id: 'gopay',
    shortName: 'GoPay',
    defaultAccountName: 'GoPay',
    badgeCode: 'GO',
    type: 'E-WALLET',
    bgColor: '#007C9C',
    accentColor: '#67E8F9',
    keywords: ['gopay', 'gojek'],
  },
  {
    id: 'ovo',
    shortName: 'OVO',
    defaultAccountName: 'OVO',
    badgeCode: 'OVO',
    type: 'E-WALLET',
    bgColor: '#4C1D95',
    accentColor: '#C4B5FD',
    keywords: ['ovo'],
  },
  {
    id: 'dana',
    shortName: 'DANA',
    defaultAccountName: 'DANA',
    badgeCode: 'DANA',
    type: 'E-WALLET',
    bgColor: '#0068B5',
    accentColor: '#7DD3FC',
    keywords: ['dana'],
  },
  {
    id: 'shopeepay',
    shortName: 'ShopeePay',
    defaultAccountName: 'ShopeePay',
    badgeCode: 'SPAY',
    type: 'E-WALLET',
    bgColor: '#C83219',
    accentColor: '#FDBA74',
    keywords: ['shopee', 'shopeepay'],
  },
  {
    id: 'linkaja',
    shortName: 'LinkAja',
    defaultAccountName: 'LinkAja',
    badgeCode: 'LINK',
    type: 'E-WALLET',
    bgColor: '#B91C1C',
    accentColor: '#FCA5A5',
    keywords: ['linkaja'],
  },
];

export function resolveInstitutionByName(
  accountName: string,
  accountType?: AccountType
): InstitutionSpec | undefined {
  const lower = (accountName || '').toLowerCase();
  if (!lower) return undefined;

  // Prefer same-type match first (e.g. RDN Stockbit Jago before Bank Jago)
  if (accountType) {
    const exactTypeMatch = INSTITUTION_CATALOG.find(
      (item) =>
        item.type === accountType &&
        item.keywords.some((kw) => lower.includes(kw))
    );
    if (exactTypeMatch) return exactTypeMatch;
  }

  return INSTITUTION_CATALOG.find((item) =>
    item.keywords.some((kw) => lower.includes(kw))
  );
}
