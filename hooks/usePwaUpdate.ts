import { useEffect, useState } from 'react';

/**
 * Safe service-worker updates for the installed app.
 *
 * vite-plugin-pwa runs in 'prompt' mode: a new version installs in the
 * background and waits. It never hard-reloads the page on its own. This hook
 * requests activation only while `isSafeToReload` is true (Athena's welcome
 * screen with no conversation and no draft). Other tabs can keep their
 * current page and its cached assets until they can safely reload.
 */
type UpdateStatus = 'idle' | 'waiting' | 'activated';

let status: UpdateStatus = 'idle';
let applyUpdate: (() => Promise<void>) | null = null;
let registration: Promise<void> | null = null;
const listeners = new Set<() => void>();

const setStatus = (next: UpdateStatus) => {
  status = next;
  listeners.forEach((listener) => listener());
};

const registerOnce = (): void => {
  if (registration || !import.meta.env.PROD || typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  registration = import('virtual:pwa-register')
    .then(({ registerSW }) => {
      applyUpdate = registerSW({
        immediate: true,
        // A new version is installed and waiting.
        onNeedRefresh: () => setStatus('waiting'),
        // Another tab already switched to the new version. Never reload here
        // automatically; wait until this tab is in a safe state too.
        onNeedReload: () => setStatus('activated'),
      });
    })
    .catch(() => {
      // Offline support is a bonus; the app still works without it.
    });
};

/** Test-only reset of the module-level state. */
export const resetPwaUpdateForTests = (next: { status?: UpdateStatus; applyUpdate?: typeof applyUpdate } = {}) => {
  status = next.status ?? 'idle';
  applyUpdate = next.applyUpdate ?? null;
  registration = null;
  listeners.clear();
};

/** Test-only: simulate the service worker reporting a new status. */
export const setPwaUpdateStatusForTests = (next: UpdateStatus) => setStatus(next);

export const usePwaUpdate = (isSafeToReload: boolean): void => {
  const [currentStatus, setCurrentStatus] = useState(status);

  useEffect(() => {
    const listener = () => setCurrentStatus(status);
    listeners.add(listener);
    registerOnce();
    listener();
    return () => {
      listeners.delete(listener);
    };
  }, []);

  useEffect(() => {
    if (!isSafeToReload) return;
    if (currentStatus === 'activated') {
      window.location.reload();
    } else if (currentStatus === 'waiting' && applyUpdate) {
      // Request activation. Reload only on the subsequent status change,
      // after checking this tab is still safe.
      void applyUpdate();
    }
  }, [currentStatus, isSafeToReload]);
};
