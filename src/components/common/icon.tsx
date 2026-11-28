/**
 * Centralized icon component using @expo/vector-icons (Ionicons).
 * Preloads the single Ionicons web font safely so all icons render immediately
 * without triggering uncaught 6000ms FontFaceObserver timeouts.
 */
import React from 'react';
import { Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof (Ionicons as any).loadFont === 'function') {
  Promise.resolve((Ionicons as any).loadFont()).catch(() => {});
}

export type IconName =
  | 'Droplet'
  | 'Sun'
  | 'Moon'
  | 'TrendingUp'
  | 'ArrowUpRight'
  | 'ArrowDownRight'
  | 'ArrowDownLeft'
  | 'ArrowRight'
  | 'Wallet'
  | 'Plus'
  | 'RefreshCw'
  | 'Sparkles'
  | 'Landmark'
  | 'Smartphone'
  | 'CheckCircle2'
  | 'BellRing'
  | 'History'
  | 'FileText'
  | 'Lock'
  | 'UploadCloud'
  | 'AlertCircle'
  | 'Zap'
  | 'LayoutDashboard'
  | 'Coins'
  | 'Edit2'
  | 'Eye'
  | 'EyeOff'
  | 'X'
  | 'Search'
  | 'Filter'
  | 'Trash2'
  | 'PieChart'
  | 'ShieldCheck'
  | 'ChevronRight'
  | 'ChevronUp'
  | 'ChevronDown'
  | 'Info'
  | 'Link'
  | 'Link2'
  | 'Settings'
  | 'Sliders'
  | 'Play'
  | 'Repeat'
  | 'Check'
  | 'Share2'
  | 'Send'
  | 'Bell'
  | 'CreditCard'
  | 'Calendar'
  | 'Clock'
  | 'PlusCircle'
  | 'ArrowLeftRight';

interface IconProps {
  name: IconName;
  size?: number;
  color?: string;
}

type IoniconsName = React.ComponentProps<typeof Ionicons>['name'];

const IONICONS_MAP: Record<IconName, IoniconsName> = {
  Clock: 'time-outline',
  PlusCircle: 'add-circle',
  Droplet: 'water',
  Sun: 'sunny',
  Moon: 'moon',
  TrendingUp: 'trending-up',
  ArrowUpRight: 'arrow-up',
  ArrowDownRight: 'arrow-down',
  ArrowDownLeft: 'arrow-down',
  ArrowLeftRight: 'swap-horizontal',
  Landmark: 'business',
  Coins: 'cash-outline',
  Wallet: 'wallet',
  Plus: 'add',
  RefreshCw: 'refresh',
  Sparkles: 'sparkles',
  Smartphone: 'phone-portrait',
  CheckCircle2: 'checkmark-circle',
  BellRing: 'notifications',
  History: 'time',
  FileText: 'document-text',
  Lock: 'lock-closed',
  UploadCloud: 'cloud-upload',
  AlertCircle: 'alert-circle',
  Zap: 'flash',
  LayoutDashboard: 'grid',
  Edit2: 'pencil',
  Eye: 'eye',
  EyeOff: 'eye-off',
  X: 'close',
  Search: 'search',
  Filter: 'filter',
  Trash2: 'trash-outline',
  PieChart: 'pie-chart',
  ShieldCheck: 'shield-checkmark',
  ChevronRight: 'chevron-forward',
  ChevronUp: 'chevron-up',
  ChevronDown: 'chevron-down',
  Info: 'information-circle',
  ArrowRight: 'arrow-forward',
  Link: 'link',
  Link2: 'link',
  Settings: 'settings-sharp',
  Sliders: 'options',
  Play: 'play',
  Repeat: 'repeat',
  Check: 'checkmark',
  Share2: 'share-social',
  Send: 'send',
  Bell: 'notifications-outline',
  CreditCard: 'card-outline',
  Calendar: 'calendar-outline',
};

export function Icon({ name, size = 20, color = '#FFFFFF' }: IconProps) {
  const ionName = IONICONS_MAP[name] || 'ellipse';
  return <Ionicons name={ionName} size={size} color={color} />;
}
