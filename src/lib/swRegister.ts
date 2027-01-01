/**
 * Auto-updating Service Worker registration helper.
 * Detects waiting updates when a new build deploys and exposes a safe
 * one-click activation flow via SKIP_WAITING + controllerchange reload.
 * Also fires `onOfflineReady` once on initial install for non-intrusive offline feedback.
 */

export interface SwUpdateCallbacks {
  onUpdateAvailable: (registration: ServiceWorkerRegistration) => void;
  onOfflineReady?: () => void;
}

const UPDATE_POLL_INTERVAL_MS = 30 * 60 * 1000;

/**
 * Registers `/sw.js` in production over HTTP(S) and watches for newly installed
 * updates. Returns a cleanup function that stops polling and removes listeners.
 */
export function registerAppServiceWorker(callbacks: SwUpdateCallbacks): () => void {
  if (
    typeof window === 'undefined' ||
    !('serviceWorker' in navigator) ||
    !import.meta.env.PROD ||
    !window.location.protocol.startsWith('http')
  ) {
    return () => {};
  }

  let disposed = false;
  let refreshing = false;
  let pollTimer: number | null = null;
  let activeRegistration: ServiceWorkerRegistration | null = null;

  const notifyIfWaiting = (reg: ServiceWorkerRegistration) => {
    if (disposed) return;
    if (reg.waiting && navigator.serviceWorker.controller) {
      callbacks.onUpdateAvailable(reg);
    }
  };

  const onControllerChange = () => {
    if (refreshing || disposed) return;
    refreshing = true;
    window.location.reload();
  };

  const onVisibilityChange = () => {
    if (document.visibilityState === 'visible' && activeRegistration) {
      void activeRegistration.update().catch(() => {});
    }
  };

  const register = async () => {
    try {
      const hadController = Boolean(navigator.serviceWorker.controller);
      const reg = await navigator.serviceWorker.register('/sw.js', {
        updateViaCache: 'none',
      });
      if (disposed) return;
      activeRegistration = reg;

      // Case 1: An update was already downloaded and is waiting to activate
      notifyIfWaiting(reg);

      // Case 2: A new worker starts installing while this tab is open
      reg.addEventListener('updatefound', () => {
        const installing = reg.installing;
        if (!installing) return;
        installing.addEventListener('statechange', () => {
          if (installing.state === 'installed') {
            if (navigator.serviceWorker.controller) {
              notifyIfWaiting(reg);
            } else if (!hadController && !disposed) {
              callbacks.onOfflineReady?.();
            }
          }
        });
      });

      pollTimer = window.setInterval(() => {
        void reg.update().catch(() => {});
      }, UPDATE_POLL_INTERVAL_MS);
    } catch {
      // Non-blocking fallback when service workers are unavailable (e.g., private iframe)
    }
  };

  navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);
  document.addEventListener('visibilitychange', onVisibilityChange);

  if (document.readyState === 'complete') {
    void register();
  } else {
    window.addEventListener('load', () => void register(), { once: true });
  }

  return () => {
    disposed = true;
    if (pollTimer !== null) window.clearInterval(pollTimer);
    navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
    document.removeEventListener('visibilitychange', onVisibilityChange);
  };
}

/**
 * Tells a waiting Service Worker to skip waiting and immediately take control,
 * which triggers `controllerchange` and reloads the page onto the fresh build.
 */
export function activateWaitingServiceWorker(registration: ServiceWorkerRegistration | null): void {
  if (registration?.waiting) {
    registration.waiting.postMessage({ type: 'SKIP_WAITING' });
    return;
  }
  window.location.reload();
}
