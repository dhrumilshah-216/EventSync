/**
 * registerSW - Registers the service worker for offline support.
 * Silently avoided in non-secure dev contexts or when unsupported.
 */
export function registerSW() {
  if (!('serviceWorker' in navigator)) return;
  if (!import.meta.env.PROD) {
    // Keep SW out of the way during development; enable via /sw.js when hosting.
    return;
  }
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/sw.js')
      .then((reg) => console.log('SW registered:', reg.scope))
      .catch((err) => console.warn('SW registration failed:', err));
  });
}

export default registerSW;
