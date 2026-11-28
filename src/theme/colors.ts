// Apple Human Interface Guidelines (HIG) Dynamic Color Palette
// Grounded in systemGroupedBackground, secondarySystemGroupedBackground, and accessible system accents.

export const Colors = {
  palette: {
    // True OLED Dark & System Grouped Light canvases
    canvas: '#000000',
    canvasLight: '#F2F2F7',
    elevated: '#1C1C1E',
    elevatedLight: '#FFFFFF',
    surfaceHigh: '#2C2C2E',
    surfaceHigher: '#3A3A3C',

    // Hierarchical Labels
    alabasterWhite: '#FFFFFF',
    naturalTitanium: 'rgba(235, 235, 245, 0.60)',
    darkPewter: 'rgba(235, 235, 245, 0.36)',
    pewterMuted: 'rgba(60, 60, 67, 0.60)',

    // Signature System Accents (Apple System Blue Light / Dark)
    systemBlueLight: '#007AFF',
    systemBlueDark: '#0A84FF',

    // Backwards-compat brand keys mapped to restrained Apple accents
    champagneGold: '#0A84FF',
    champagneGoldLight: '#409CFF',
    champagneGoldDark: '#007AFF',

    // Semantic Financial Signals (Apple accessible Green / Red)
    sovereignJade: '#30D158',
    sovereignJadeLight: '#248A3D',
    terracottaRose: '#FF453A',
    terracottaRoseLight: '#D70015',

    // Subtle Asset Class Neutral Indicators
    titaniumSilver: '#8E8E93',
    burnishedCopper: '#FF9F0A',

    // Compatibility aliases
    appleBg: '#000000',
    appleInk: '#FFFFFF',
    appleMuted: 'rgba(235, 235, 245, 0.60)',
    appleBlue: '#007AFF',
  },

  // Functional Layer Liquid Glass Tokens (Tab Bar, Floating Toolbars, Overlays ONLY)
  liquidGlass: {
    light: {
      background: 'rgba(250, 250, 252, 0.78)',
      border: 'rgba(0, 0, 0, 0.08)',
      rim: 'rgba(255, 255, 255, 0.85)',
      tintBg: 'rgba(118, 118, 128, 0.12)',
    },
    dark: {
      background: 'rgba(30, 30, 32, 0.78)',
      border: 'rgba(255, 255, 255, 0.14)',
      rim: 'rgba(255, 255, 255, 0.10)',
      tintBg: 'rgba(118, 118, 128, 0.24)',
    },
  },

  // Legacy compat namespaces (kept clean & flat so legacy imports never fail or introduce glow)
  quartzGlass: {
    background: '#1C1C1E',
    cardGradient: ['#1C1C1E', '#1C1C1E', '#1C1C1E'] as const,
    bullionGradient: ['#1C1C1E', '#1C1C1E', '#1C1C1E'] as const,
    dropletClearGradient: ['rgba(118, 118, 128, 0.24)', 'rgba(118, 118, 128, 0.24)'] as const,
    dropletGoldGradient: ['#0A84FF', '#0A84FF'] as const,
    dropletObsidianGradient: ['#2C2C2E', '#2C2C2E'] as const,
    specularTopHighlight: ['transparent', 'transparent'] as const,
    borderQuartz: 'rgba(84, 84, 88, 0.65)',
    borderBullion: 'rgba(84, 84, 88, 0.65)',
    borderTitanium: 'rgba(84, 84, 88, 0.45)',
    dividerDashed: 'rgba(84, 84, 88, 0.45)',
    trackBg: 'rgba(118, 118, 128, 0.24)',
    shadowInk: 'rgba(0, 0, 0, 0.35)',
    shadowGold: 'transparent',
  },

  lightGlass: {
    background: '#FFFFFF',
    cardGradient: ['#FFFFFF', '#FFFFFF'] as const,
    dropletClearGradient: ['rgba(118, 118, 128, 0.12)', 'rgba(118, 118, 128, 0.12)'] as const,
    dropletAzureGradient: ['#007AFF', '#007AFF'] as const,
    dropletObsidianGradient: ['#1C1C1E', '#1C1C1E'] as const,
    specularTopHighlight: ['transparent', 'transparent'] as const,
    borderGlass: 'rgba(60, 60, 67, 0.16)',
    trackBg: 'rgba(118, 118, 128, 0.12)',
    shadowInk: 'rgba(0, 0, 0, 0.10)',
    shadowAzure: 'transparent',
  },

  darkGlass: {
    background: '#1C1C1E',
    cardGradient: ['#1C1C1E', '#1C1C1E'] as const,
    dropletClearGradient: ['rgba(118, 118, 128, 0.24)', 'rgba(118, 118, 128, 0.24)'] as const,
    dropletAzureGradient: ['#0A84FF', '#0A84FF'] as const,
    dropletObsidianGradient: ['#FFFFFF', '#FFFFFF'] as const,
    specularTopHighlight: ['transparent', 'transparent'] as const,
    borderGlass: 'rgba(84, 84, 88, 0.65)',
    trackBg: 'rgba(118, 118, 128, 0.24)',
    shadowInk: 'rgba(0, 0, 0, 0.45)',
    shadowAzure: 'transparent',
  },
};
