export interface ThemeTransitionOrigin {
  x: number;
  y: number;
}

/**
 * Native iOS/Android stub: returns `false` so `AppThemeProvider` uses
 * the GPU-accelerated `ThemeBlurOverlay` SVG feathered reveal instead.
 */
export function runWebBlurCircleTransition(
  _origin: ThemeTransitionOrigin | undefined,
  _willBeDark: boolean,
  _applyTheme: () => void,
  _duration?: number,
  _blurAmount?: number
): boolean {
  return false;
}
