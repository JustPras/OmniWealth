import type { ThemeTransitionOrigin } from './web-blur-transition';

interface NativeThemeTransitionShape {
  captureSnapshot(): Promise<boolean>;
  startReveal(originX: number, originY: number, durationMs: number): Promise<boolean>;
  cancelOverlay(): Promise<boolean>;
}

function getNativeThemeModule(): {
  isAndroid: boolean;
  nativeModule: NativeThemeTransitionShape | null;
  windowWidth: number;
} {
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const rn = require('react-native');
    const isAndroid = rn?.Platform?.OS === 'android';
    const nativeModule = (rn?.NativeModules?.OmniThemeTransition ?? null) as NativeThemeTransitionShape | null;
    const windowWidth = rn?.Dimensions?.get?.('window')?.width ?? 390;
    return { isAndroid, nativeModule, windowWidth };
  } catch {
    return { isAndroid: false, nativeModule: null, windowWidth: 390 };
  }
}

function waitTwoFrames(): Promise<void> {
  return new Promise((resolve) => {
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => {
        requestAnimationFrame(() => resolve());
      });
    } else {
      setTimeout(resolve, 32);
    }
  });
}

export function isNativeThemeTransitionSupported(): boolean {
  const { isAndroid, nativeModule } = getNativeThemeModule();
  return Boolean(isAndroid && nativeModule);
}

/**
 * Mirrors Web's `BLUR_CIRCLE` View Transition on Android:
 * captures the current screen into a native Bitmap overlay, applies the new React theme
 * underneath, then erases the overlay radially from `(x, y)` with a feathered edge.
 */
export async function runNativeBlurCircleTransition(
  origin: ThemeTransitionOrigin | undefined,
  applyTheme: () => void,
  durationMs: number = 750
): Promise<boolean> {
  const { isAndroid, nativeModule, windowWidth } = getNativeThemeModule();
  if (!isAndroid || !nativeModule) {
    return false;
  }

  try {
    const captured = await nativeModule.captureSnapshot();
    if (!captured) {
      return false;
    }

    applyTheme();
    await waitTwoFrames();

    const x = origin?.x ?? windowWidth - 72;
    const y = origin?.y ?? 44;
    const started = await nativeModule.startReveal(x, y, durationMs);
    if (!started) {
      await nativeModule.cancelOverlay().catch(() => {});
      return false;
    }
    return true;
  } catch {
    await nativeModule.cancelOverlay().catch(() => {});
    return false;
  }
}
