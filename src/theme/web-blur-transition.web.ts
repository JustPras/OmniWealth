import { flushSync } from 'react-dom';

export interface ThemeTransitionOrigin {
  x: number;
  y: number;
}

const BASE_STYLE_ID = 'omni-theme-switch-base-style';
const ANIM_STYLE_ID = 'omni-theme-switch-blur-circle';
let cleanupTimer: ReturnType<typeof setTimeout> | null = null;

function createBlurCircleMaskUrl(blurAmount: number): string {
  const isHiRes = window.innerWidth >= 3000 || window.innerHeight >= 2000;
  const radius = isHiRes ? 20 : 25;
  return `data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="-50 -50 100 100"><defs><filter id="blur"><feGaussianBlur stdDeviation="${blurAmount}"/></filter></defs><circle cx="0" cy="0" r="${radius}" fill="white" filter="url(%23blur)"/></svg>`;
}

function createBlurCircleMask(blurAmount: number): string {
  return `url('${createBlurCircleMaskUrl(blurAmount)}')`;
}

function warmupBlurMask(blurAmount: number = 2): void {
  if (typeof window === 'undefined' || typeof Image === 'undefined') return;
  const isHiRes = window.innerWidth >= 3000 || window.innerHeight >= 2000;
  const blurFactor = isHiRes ? 1.5 : 1.2;
  const img = new Image();
  img.src = createBlurCircleMaskUrl(blurAmount * blurFactor);
  if (typeof img.decode === 'function') {
    img.decode().catch(() => {});
  }
}

function ensureBaseStyles(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (!document.getElementById(BASE_STYLE_ID)) {
    const isHiRes = window.innerWidth >= 3000 || window.innerHeight >= 2000;
    const style = document.createElement('style');
    style.id = BASE_STYLE_ID;
    style.textContent = `
      ::view-transition-old(root),
      ::view-transition-new(root) {
        animation: none;
        mix-blend-mode: normal;
        ${isHiRes ? 'transform: translateZ(0);' : ''}
      }
    `;
    document.head.appendChild(style);
  }
  warmupBlurMask();
}

// Pre-warm View Transition base styles and SVG blur mask on client load so click #1 animates smoothly.
if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  ensureBaseStyles();
}

/**
 * Web implementation mirroring MinhOmega/react-theme-switch-animation (`BLUR_CIRCLE`),
 * using native View Transition API + blurred radial SVG mask originating at `(x, y)`.
 */
export function runWebBlurCircleTransition(
  origin: ThemeTransitionOrigin | undefined,
  willBeDark: boolean,
  applyTheme: () => void,
  customDuration: number = 750,
  blurAmount: number = 2
): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return false;
  }
  const startVT = (document as unknown as { startViewTransition?: (cb: () => void) => { ready: Promise<void> } })
    .startViewTransition;
  const reducedMotion =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  if (typeof startVT !== 'function' || reducedMotion) {
    applyTheme();
    return true;
  }

  ensureBaseStyles();

  const existing = document.getElementById(ANIM_STYLE_ID);
  if (existing) existing.remove();

  const x = origin?.x ?? window.innerWidth - 72;
  const y = origin?.y ?? 34;

  const maxRadius = Math.max(
    Math.hypot(x, y),
    Math.hypot(window.innerWidth - x, y),
    Math.hypot(x, window.innerHeight - y),
    Math.hypot(window.innerWidth - x, window.innerHeight - y)
  );

  const isHiRes = window.innerWidth >= 3000 || window.innerHeight >= 2000;
  const duration = isHiRes ? Math.max(customDuration * 0.8, 500) : customDuration;
  const blurFactor = isHiRes ? 1.5 : 1.2;
  const viewportSize = Math.max(window.innerWidth, window.innerHeight) + 200;
  const scaleFactor = isHiRes ? 2.5 : 4;
  const optimalMaskSize = isHiRes
    ? Math.min(viewportSize * scaleFactor, 5000)
    : viewportSize * scaleFactor;
  const finalMaskSize = Math.max(optimalMaskSize, maxRadius * 2.5);

  const styleElement = document.createElement('style');
  styleElement.id = ANIM_STYLE_ID;
  styleElement.textContent = `
    ::view-transition-group(root) {
      animation-duration: ${duration}ms;
      animation-timing-function: ease-in-out;
      will-change: transform;
    }

    ::view-transition-new(root) {
      mask: ${createBlurCircleMask(blurAmount * blurFactor)} 0 0 / 100% 100% no-repeat;
      mask-position: ${x}px ${y}px;
      animation: omniAppMaskScale ${duration}ms ease-in-out both;
      transform-origin: ${x}px ${y}px;
      will-change: mask-size, mask-position;
    }

    ::view-transition-old(root),
    .dark::view-transition-old(root) {
      animation: omniAppMaskScale ${duration}ms ease-in-out both;
      transform-origin: ${x}px ${y}px;
      z-index: -1;
      will-change: mask-size, mask-position;
    }

    @keyframes omniAppMaskScale {
      0% {
        mask-size: 0px;
        mask-position: ${x}px ${y}px;
      }
      100% {
        mask-size: ${finalMaskSize}px;
        mask-position: ${x - finalMaskSize / 2}px ${y - finalMaskSize / 2}px;
      }
    }
  `;
  document.head.appendChild(styleElement);

  try {
    const transition = startVT.call(document, () => {
      flushSync(() => {
        applyTheme();
      });
      document.documentElement.classList.toggle('dark', willBeDark);
    });
    void transition.ready.catch(() => {});
  } catch {
    applyTheme();
  }

  if (cleanupTimer) {
    clearTimeout(cleanupTimer);
  }
  cleanupTimer = setTimeout(() => {
    const el = document.getElementById(ANIM_STYLE_ID);
    if (el) el.remove();
    cleanupTimer = null;
  }, duration + 60);

  return true;
}
