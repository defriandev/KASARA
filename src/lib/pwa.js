/**
 * Returns true when running inside an installed Home Screen / standalone PWA window.
 */
export function isStandaloneMode(win = typeof window !== 'undefined' ? window : null) {
  if (!win) return false;
  const mediaMatch =
    typeof win.matchMedia === 'function' &&
    win.matchMedia('(display-mode: standalone)').matches;
  const iosStandalone = Boolean(win.navigator?.standalone);
  return Boolean(mediaMatch || iosStandalone);
}

/**
 * Detects iOS Safari (excludes Chrome/Firefox/Edge iOS wrappers that lack Add to Home Screen parity).
 */
export function isIosSafari(win = typeof window !== 'undefined' ? window : null) {
  const ua = String(win?.navigator?.userAgent || '').toLowerCase();
  if (!ua) return false;
  const isIos = /iphone|ipad|ipod/.test(ua);
  const isWebkit = /safari/.test(ua);
  const isOtherIosBrowser = /crios|fxios|edgios|opios/.test(ua);
  return isIos && isWebkit && !isOtherIosBrowser;
}

export function shouldRegisterServiceWorker(
  env = typeof import.meta !== 'undefined' && import.meta.env ? import.meta.env : {},
  win = typeof window !== 'undefined' ? window : null
) {
  if (!env?.PROD || !win || !('serviceWorker' in win.navigator)) {
    return false;
  }
  const proto = win.location?.protocol;
  const host = win.location?.hostname;
  return proto === 'https:' || host === 'localhost' || host === '127.0.0.1';
}

export function registerServiceWorker() {
  if (!shouldRegisterServiceWorker()) return;

  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {
      // Registration failure must never break core app usability
    });
  });
}
