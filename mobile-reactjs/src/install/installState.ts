/**
 * "Add to home screen": which device this is, whether the app is already on the home
 * screen, and the browser's install prompt.
 *
 * - Android (Chrome, Edge, Samsung Internet) offers an install prompt we can open
 *   from a button ("beforeinstallprompt"). It is captured here, at start-up, because
 *   the browser may send it before React has rendered anything.
 * - iPhone and iPad have no such prompt: members add the app themselves with
 *   Share → Add to Home Screen, so the dialog shows those steps instead.
 */

export type Platform = 'ios' | 'android' | 'other';

const INSTALLED_KEY = 'vk-home-screen-added';
const DONT_ASK_KEY = 'vk-home-screen-dont-ask';

let deferred: any = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((fn) => fn());

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (event) => {
    // Keep Chrome's own mini-bar away; the app asks in its own dialog.
    event.preventDefault();
    deferred = event;
    notify();
  });
  window.addEventListener('appinstalled', () => {
    deferred = null;
    markInstalled();
    notify();
  });
}

export const onInstallChange = (fn: () => void) => {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
};

const ua = () => (typeof navigator === 'undefined' ? '' : navigator.userAgent || '');

/** iPadOS reports itself as a Mac; touch support gives it away. */
const isIpad = () => /iPad/.test(ua()) || (/Macintosh/.test(ua()) && (navigator.maxTouchPoints || 0) > 1);

export const platform = (): Platform => {
  if (/iPhone|iPod/.test(ua()) || isIpad()) return 'ios';
  if (/Android/i.test(ua())) return 'android';
  return 'other';
};

/** Phones and tablets (any touch-first device), not laptops or desktops. */
export const isHandheld = () => {
  if (typeof window === 'undefined') return false;
  if (platform() !== 'other') return true;
  if (/Mobi|Tablet|Silk|Kindle|PlayBook|BlackBerry|Opera Mini|IEMobile/i.test(ua())) return true;
  return window.matchMedia?.('(pointer: coarse)').matches && !window.matchMedia?.('(hover: hover)').matches;
};

/** Opened from the home-screen icon (the app runs without the browser's address bar). */
export const isStandalone = () =>
  (typeof window !== 'undefined' && window.matchMedia?.('(display-mode: standalone)').matches)
  || (typeof window !== 'undefined' && window.matchMedia?.('(display-mode: fullscreen)').matches)
  || (typeof navigator !== 'undefined' && (navigator as any).standalone === true);

const read = (key: string) => { try { return localStorage.getItem(key) === '1'; } catch { return false; } };
const write = (key: string) => { try { localStorage.setItem(key, '1'); } catch { /* private mode */ } };

export function markInstalled() { write(INSTALLED_KEY); }
export const dontAskAgain = () => write(DONT_ASK_KEY);

/**
 * Android Chrome can tell whether this web app is already installed (manifest
 * "related_applications"). Elsewhere this answers false.
 */
const installedPerBrowser = async () => {
  try {
    const getApps = (navigator as any).getInstalledRelatedApps;
    if (!getApps) return false;
    const apps = await getApps.call(navigator);
    return Array.isArray(apps) && apps.length > 0;
  } catch {
    return false;
  }
};

/** Whether to ask this time: a handheld, in the browser, not added yet, and not told to stop. */
export const shouldAsk = async () => {
  if (!isHandheld() || isStandalone()) return false;
  if (read(DONT_ASK_KEY) || read(INSTALLED_KEY)) return false;
  if (await installedPerBrowser()) {
    markInstalled();
    return false;
  }
  return true;
};

export const canPromptInstall = () => !!deferred;

/** Opens the browser's own "Install app" prompt. Resolves to what the member chose. */
export const promptInstall = async (): Promise<'accepted' | 'dismissed' | 'unavailable'> => {
  if (!deferred) return 'unavailable';
  const event = deferred;
  deferred = null; // the prompt can be used once
  notify();
  try {
    await event.prompt();
    const choice = await event.userChoice;
    if (choice?.outcome === 'accepted') {
      markInstalled();
      return 'accepted';
    }
    return 'dismissed';
  } catch {
    return 'unavailable';
  }
};
