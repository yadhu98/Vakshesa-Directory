/**
 * Whether a member wants the assistant button shown, on this device.
 * Set in My Profile, or by asking the assistant to turn itself off.
 */
const EVENT = 'sahayi:visibility';
const keyFor = (userId?: string | null) => `sahayi-on:${userId || 'me'}`;

export const isAssistantOn = (userId?: string | null) => {
  try {
    return localStorage.getItem(keyFor(userId)) !== '0';
  } catch {
    return true;
  }
};

export const setAssistantOn = (userId: string | null | undefined, on: boolean) => {
  try { localStorage.setItem(keyFor(userId), on ? '1' : '0'); } catch { /* ignore */ }
  window.dispatchEvent(new CustomEvent(EVENT, { detail: on }));
};

export const onAssistantVisibility = (handler: (on: boolean) => void) => {
  const listener = (event: Event) => handler(!!(event as CustomEvent).detail);
  window.addEventListener(EVENT, listener);
  return () => window.removeEventListener(EVENT, listener);
};
