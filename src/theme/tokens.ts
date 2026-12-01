import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { useColorScheme, Appearance, Platform, TextStyle } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Colors } from './colors';
import { runWebBlurCircleTransition, ThemeTransitionOrigin } from './web-blur-transition';
import {
  isNativeThemeTransitionSupported,
  runNativeBlurCircleTransition,
} from './native-theme-transition';

export type { ThemeTransitionOrigin };
export { Colors };

export const themes = {
  light: {
    id: 'light',
    // Apple HIG Grouped Surfaces (Light)
    canvas: '#F2F2F7', // systemGroupedBackground
    canvasText: '#000000',
    canvasTextMuted: 'rgba(60, 60, 67, 0.60)',
    card: '#FFFFFF', // secondarySystemGroupedBackground (Solid opaque)
    cardElevated: '#F2F2F7', // tertiarySystemGroupedBackground
    cardText: '#000000',
    cardTextMuted: 'rgba(60, 60, 67, 0.60)',
    cardTextFaint: 'rgba(60, 60, 67, 0.36)',
    cardBorder: 'rgba(60, 60, 67, 0.14)',
    cardDivider: 'rgba(60, 60, 67, 0.16)',

    // Hierarchical Labels
    text: '#000000',
    textMuted: 'rgba(54, 54, 60, 0.78)',
    textFaint: 'rgba(60, 60, 67, 0.45)',
    textSecondary: 'rgba(38, 38, 42, 0.84)',

    // Semantic Accent & Status
    tint: '#005FC9',
    tintText: '#005FC9',
    tintSoft: 'rgba(0, 95, 201, 0.11)',
    onTint: '#FFFFFF',
    gain: '#17692B',
    gainBg: 'rgba(52, 199, 89, 0.14)',
    loss: '#BA0012',
    lossBg: 'rgba(255, 59, 48, 0.14)',
    warning: '#9A4600',
    warningBg: 'rgba(255, 149, 0, 0.12)',

    // Hairline Separators & Segment Tracks
    hairline: 'rgba(60, 60, 67, 0.16)',
    dividerDashed: 'rgba(60, 60, 67, 0.16)',
    segBg: 'rgba(118, 118, 128, 0.12)',
    segThumb: '#FFFFFF',

    // Functional Layer Glass
    glass: {
      frost: 'rgba(250, 250, 252, 0.78)',
      lens: 'rgba(255, 255, 255, 0.85)',
      inset: '#F2F2F7',
      tint: 'rgba(0, 122, 255, 0.12)',
    },
    rim: {
      hi: 'rgba(255, 255, 255, 0.85)',
      mid: 'rgba(0, 0, 0, 0.08)',
      lo: 'rgba(0, 0, 0, 0.04)',
    },

    // Asset Indicators (Restrained, high contrast)
    asset: {
      cash: '#007AFF',
      stock: '#5856D6',
      crypto: '#FF9500',
      rdn: '#248A3D',
    },
    dockIcon: '#000000',
    liquidGlass: {
      blur: 24,
      specularGloss: 0.25,
      rim: 0.15,
      tint: 0.02,
    },
  },
  dark: {
    id: 'dark',
    // Apple HIG Grouped Surfaces (Dark)
    canvas: '#000000', // systemGroupedBackground (True OLED Black)
    canvasText: '#FFFFFF',
    canvasTextMuted: 'rgba(235, 235, 245, 0.60)',
    card: '#1C1C1E', // secondarySystemGroupedBackground (Solid opaque)
    cardElevated: '#2C2C2E', // tertiarySystemGroupedBackground
    cardText: '#FFFFFF',
    cardTextMuted: 'rgba(235, 235, 245, 0.60)',
    cardTextFaint: 'rgba(235, 235, 245, 0.36)',
    cardBorder: 'rgba(84, 84, 88, 0.45)',
    cardDivider: 'rgba(84, 84, 88, 0.65)',

    // Hierarchical Labels
    text: '#FFFFFF',
    textMuted: 'rgba(235, 235, 245, 0.60)',
    textFaint: 'rgba(235, 235, 245, 0.36)',
    textSecondary: 'rgba(235, 235, 245, 0.60)',

    // Semantic Accent & Status
    tint: '#0A84FF',
    tintText: '#0A84FF',
    tintSoft: 'rgba(10, 132, 255, 0.16)',
    onTint: '#FFFFFF',
    gain: '#30D158',
    gainBg: 'rgba(48, 209, 88, 0.16)',
    loss: '#FF453A',
    lossBg: 'rgba(255, 69, 58, 0.16)',
    warning: '#FF9F0A',
    warningBg: 'rgba(255, 159, 10, 0.16)',

    // Hairline Separators & Segment Tracks
    hairline: 'rgba(84, 84, 88, 0.65)',
    dividerDashed: 'rgba(84, 84, 88, 0.45)',
    segBg: 'rgba(118, 118, 128, 0.24)',
    segThumb: '#636366',

    // Functional Layer Glass
    glass: {
      frost: 'rgba(30, 30, 32, 0.78)',
      lens: 'rgba(44, 44, 46, 0.85)',
      inset: '#2C2C2E',
      tint: 'rgba(10, 132, 255, 0.18)',
    },
    rim: {
      hi: 'rgba(255, 255, 255, 0.14)',
      mid: 'rgba(255, 255, 255, 0.08)',
      lo: 'rgba(255, 255, 255, 0.03)',
    },

    // Asset Indicators
    asset: {
      cash: '#0A84FF',
      stock: '#5E5CE6',
      crypto: '#FF9F0A',
      rdn: '#30D158',
    },
    dockIcon: '#FFFFFF',
    liquidGlass: {
      blur: 24,
      specularGloss: 0.15,
      rim: 0.14,
      tint: 0.02,
    },
  },
} as const;

export type Theme = (typeof themes)['light'] | (typeof themes)['dark'];
export type ThemeMode = 'dark' | 'light' | 'system';

export interface PendingNativeThemeTransition {
  key: number;
  origin: ThemeTransitionOrigin;
  targetCanvas: string;
  onApplyTheme: () => void;
  onDone: () => void;
}

export interface ThemeContextType {
  themeMode: ThemeMode;
  theme: Theme;
  isDark: boolean;
  toggleTheme: (origin?: ThemeTransitionOrigin) => void;
  setThemeMode: (mode: ThemeMode) => void;
  pendingNativeTransition: PendingNativeThemeTransition | null;
  completeNativeTransition: () => void;
}

const THEME_STORAGE_KEY = '@omniwealth_theme_mode';

const ThemeContext = createContext<ThemeContextType>({
  themeMode: 'dark',
  theme: themes.dark,
  isDark: true,
  toggleTheme: () => {},
  setThemeMode: () => {},
  pendingNativeTransition: null,
  completeNativeTransition: () => {},
});

export const AppThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const systemScheme = useColorScheme();
  const effectiveScheme = systemScheme ?? Appearance.getColorScheme();
  // Follow system appearance by default per Apple HIG dark-mode.md
  const [themeMode, setThemeModeState] = useState<ThemeMode>('system');
  const [pendingNativeTransition, setPendingNativeTransition] =
    useState<PendingNativeThemeTransition | null>(null);
  const transitionIdRef = useRef(0);
  const transitionActiveRef = useRef(false);

  useEffect(() => {
    AsyncStorage.getItem(THEME_STORAGE_KEY)
      .then((saved) => {
        if (saved === 'dark' || saved === 'light' || saved === 'system') {
          setThemeModeState(saved as ThemeMode);
        }
      })
      .catch(() => {});
  }, []);

  const setThemeMode = useCallback((mode: ThemeMode) => {
    setThemeModeState(mode);
    AsyncStorage.setItem(THEME_STORAGE_KEY, mode).catch(() => {});
  }, []);

  const completeNativeTransition = useCallback(() => {
    transitionActiveRef.current = false;
    setPendingNativeTransition(null);
  }, []);

  const resolvedIsDark =
    themeMode === 'system' ? effectiveScheme !== 'light' : themeMode === 'dark';

  const toggleTheme = useCallback(
    (origin?: ThemeTransitionOrigin) => {
      const next: ThemeMode = resolvedIsDark ? 'light' : 'dark';
      const applyNext = () => {
        setThemeModeState(next);
        AsyncStorage.setItem(THEME_STORAGE_KEY, next).catch(() => {});
      };

      if (Platform.OS === 'web') {
        const handled = runWebBlurCircleTransition(origin, next === 'dark', applyNext);
        if (handled) return;
      }

      if (Platform.OS === 'android' && isNativeThemeTransitionSupported()) {
        if (transitionActiveRef.current) return;
        transitionActiveRef.current = true;
        runNativeBlurCircleTransition(origin, applyNext, 750)
          .then((handled) => {
            if (!handled) {
              applyNext();
              transitionActiveRef.current = false;
              return;
            }
            setTimeout(() => {
              transitionActiveRef.current = false;
            }, 780);
          })
          .catch(() => {
            applyNext();
            transitionActiveRef.current = false;
          });
        return;
      }

      if (origin && Platform.OS !== 'web') {
        if (transitionActiveRef.current) return;
        transitionActiveRef.current = true;
        const id = ++transitionIdRef.current;
        setPendingNativeTransition({
          key: id,
          origin,
          targetCanvas: next === 'dark' ? themes.dark.canvas : themes.light.canvas,
          onApplyTheme: applyNext,
          onDone: () => {
            transitionActiveRef.current = false;
            setPendingNativeTransition(null);
          },
        });
        return;
      }

      applyNext();
    },
    [resolvedIsDark]
  );

  const theme = resolvedIsDark ? themes.dark : themes.light;

  return React.createElement(
    ThemeContext.Provider,
    {
      value: {
        themeMode,
        theme,
        isDark: resolvedIsDark,
        toggleTheme,
        setThemeMode,
        pendingNativeTransition,
        completeNativeTransition,
      },
    },
    children
  );
};

export const isDarkTheme = (theme: Theme): boolean => {
  return (theme as any).id === 'dark';
};

export const useTheme = (): Theme => {
  const ctx = useContext(ThemeContext);
  if (ctx && ctx.theme) {
    return ctx.theme;
  }
  return themes.dark;
};

export const useThemeController = (): ThemeContextType => {
  return useContext(ThemeContext);
};

// Backwards-compatible static `color` bridge for static StyleSheets (maps to clean dark theme defaults)
const fallbackTheme = themes.dark;

export const color = {
  obsidian: fallbackTheme.canvas,
  canvas: fallbackTheme.canvas,
  canvasText: fallbackTheme.canvasText,
  canvasTextMuted: fallbackTheme.canvasTextMuted,
  card: fallbackTheme.card,
  cardElevated: fallbackTheme.cardElevated,
  cardBorder: fallbackTheme.cardBorder,
  cardDivider: fallbackTheme.cardDivider,
  elevated: fallbackTheme.card,
  text: fallbackTheme.text,
  textMuted: fallbackTheme.textMuted,
  textFaint: fallbackTheme.textFaint,

  tint: fallbackTheme.tint,
  tintText: fallbackTheme.tintText,
  onTint: fallbackTheme.onTint,

  // Compatibility aliases
  champagne: fallbackTheme.tint,
  champagneLight: '#409CFF',
  champagneDark: '#007AFF',
  jade: fallbackTheme.gain,
  terracotta: fallbackTheme.loss,
  titanium: fallbackTheme.textMuted,
  basalt: fallbackTheme.card,

  appleBg: fallbackTheme.canvas,
  appleInk: fallbackTheme.text,
  appleMuted: fallbackTheme.textMuted,
  appleBlue: fallbackTheme.tint,

  accent: fallbackTheme.tint,
  accentSoft: fallbackTheme.tintSoft,
  accentRim: 'rgba(10, 132, 255, 0.35)',
  onAccent: fallbackTheme.onTint,

  glassFill: fallbackTheme.card,
  glassFillRaised: fallbackTheme.cardElevated,
  glassFillInset: fallbackTheme.cardElevated,
  rim: fallbackTheme.rim.mid,
  rimStrong: fallbackTheme.rim.hi,
  hairline: fallbackTheme.hairline,
  dividerDashed: fallbackTheme.dividerDashed,

  gain: fallbackTheme.gain,
  loss: fallbackTheme.loss,
  asset: fallbackTheme.asset,
} as const;

export const radius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20, // Standard iOS grouped card & sheet radius
  pill: 9999,
} as const;

export const space = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  row: 12,
  group: 16,
  section: 24,
} as const;

// Restrained shadows: only used on floating overlays (Tab Bar, Toolbars, Sheets)
export const shadow = {
  e1: {
    shadowColor: '#000000',
    shadowOpacity: 0.14,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  e2: {
    shadowColor: '#000000',
    shadowOpacity: 0.22,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 8 },
    elevation: 6,
  },
  gold: {
    shadowColor: '#000000',
    shadowOpacity: 0.14,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  azure: {
    shadowColor: '#000000',
    shadowOpacity: 0.14,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
} as const;

export const motion = {
  fast: 120,
  base: 200,
  slow: 300,
  morph: 280,
  bloom: 320,
  count: 400,
  spring: {
    press: { tension: 240, friction: 18 },
    settle: { tension: 200, friction: 16 },
    segment: { damping: 18, stiffness: 220, mass: 0.8 },
  },
} as const;

export const fontDisplay = 'Fraunces_600SemiBold';
export const fontDisplayMedium = 'Fraunces_500Medium';
export const fontSans = 'PlusJakartaSans_400Regular';
export const fontSansSemiBold = 'PlusJakartaSans_600SemiBold';
export const fontSansExtraBold = 'PlusJakartaSans_800ExtraBold';
export const fontMono = 'SpaceMono_400Regular';
export const fontMonoBold = 'SpaceMono_700Bold';

export const font = {
  display: fontDisplay,
  displayMedium: fontDisplayMedium,
  ui: fontSans,
  uiSemi: fontSansSemiBold,
  uiBold: fontSansSemiBold,
  num: fontSansExtraBold,
  mono: fontMono,
  monoBold: fontMonoBold,
} as const;

export const fontWeights = {
  ui: '400' as const,
  uiSemi: '600' as const,
  uiBold: '600' as const,
  num: '800' as const,
  extraBold: '800' as const,
};

// Apple HIG Typography Scale (typography.md › Dynamic Type)
export const typography: Record<string, TextStyle> = {
  largeTitle: {
    fontFamily: fontDisplay,
    fontSize: 34,
    lineHeight: 38,
    letterSpacing: -0.5,
  },
  heroNetWorth: {
    fontFamily: fontSansExtraBold,
    fontSize: 32,
    letterSpacing: -0.5,
    fontVariant: ['tabular-nums'],
  },
  screenTitle: {
    fontFamily: fontDisplayMedium,
    fontSize: 17,
    lineHeight: 20,
    letterSpacing: -0.2,
  },
  cardTitle: {
    fontFamily: fontSansSemiBold,
    fontSize: 15,
    letterSpacing: -0.2,
  },
  body: {
    fontFamily: fontSans,
    fontSize: 16,
  },
  bodyStrong: {
    fontFamily: fontSansSemiBold,
    fontSize: 15,
    fontVariant: ['tabular-nums'],
  },
  captionLabel: {
    fontFamily: fontSansSemiBold,
    fontSize: 13,
  },
  microBadge: {
    fontFamily: fontSansSemiBold,
    fontSize: 12,
  },
};
