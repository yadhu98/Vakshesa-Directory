import { platform } from '../install/installState';

/**
 * Microphone and speaker access for the assistant.
 *
 * A web page cannot grant itself the microphone: it can only make the browser ask,
 * and only from a tap. `requestMic` does that from the "Allow microphone" button.
 * When the member has blocked the microphone for this site before, browsers no
 * longer ask; `micSteps` then gives the few taps to turn it back on.
 *
 * The speaker needs no permission, but phones only play sound a page starts after
 * a tap, so the same tap also unlocks sound.
 */

export type MicState = 'granted' | 'prompt' | 'denied' | 'insecure' | 'unsupported';

/** Browsers only offer the microphone on https pages (and on localhost). */
const secure = () => typeof window !== 'undefined' && window.isSecureContext !== false;

export const micState = async (): Promise<MicState> => {
  if (!secure()) return 'insecure';
  if (!navigator.mediaDevices?.getUserMedia) return 'unsupported';
  try {
    const status = await (navigator as any).permissions?.query({ name: 'microphone' });
    if (status?.state === 'granted' || status?.state === 'denied' || status?.state === 'prompt') return status.state;
  } catch { /* Firefox and older Safari cannot be asked */ }
  return 'prompt';
};

/** Plays a moment of silence and wakes the speech voice, inside the member's tap. */
export const unlockSpeaker = () => {
  try {
    const Ctx = (window as any).AudioContext || (window as any).webkitAudioContext;
    if (Ctx) {
      const ctx = new Ctx();
      const buffer = ctx.createBuffer(1, 1, 22050);
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);
      source.start(0);
      ctx.resume?.().finally(() => window.setTimeout(() => ctx.close?.(), 300));
    }
  } catch { /* no Web Audio */ }
  try {
    if ('speechSynthesis' in window) {
      const hush = new SpeechSynthesisUtterance(' ');
      hush.volume = 0;
      window.speechSynthesis.speak(hush);
    }
  } catch { /* no speech voice */ }
};

/**
 * Asks the browser for the microphone (call it from a tap). Resolves 'granted',
 * 'denied' (blocked: the browser did not or will not ask), or why it cannot work.
 */
export const requestMic = async (): Promise<MicState> => {
  unlockSpeaker();
  if (!secure()) return 'insecure';
  if (!navigator.mediaDevices?.getUserMedia) return 'unsupported';
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    stream.getTracks().forEach((track) => track.stop());
    return 'granted';
  } catch (error: any) {
    if (error?.name === 'NotAllowedError' || error?.name === 'SecurityError') return 'denied';
    // No microphone found, or it is in use by another app.
    return 'unsupported';
  }
};

/** Where the browser keeps the microphone switch, for this phone and browser. */
export const micSteps = (language: 'en' | 'ml'): string[] => {
  const ua = navigator.userAgent || '';
  const os = platform();
  const ml = language === 'ml';
  if (os === 'ios') {
    if (/CriOS/.test(ua)) {
      return ml
        ? ['iPhone-ന്റെ Settings തുറക്കൂ.', 'Chrome തിരഞ്ഞെടുക്കൂ.', 'Microphone ഓൺ ആക്കൂ.', 'ഇവിടെ തിരിച്ചു വന്ന് "വീണ്ടും ശ്രമിക്കൂ" അമർത്തൂ.']
        : ['Open the iPhone Settings app.', 'Tap Chrome.', 'Turn on Microphone.', 'Come back here and tap Try again.'];
    }
    return ml
      ? ['അഡ്രസ് ബാറിലെ "aA" അമർത്തൂ.', 'Website Settings അമർത്തൂ.', 'Microphone → Allow തിരഞ്ഞെടുക്കൂ.', '"വീണ്ടും ശ്രമിക്കൂ" അമർത്തൂ.']
      : ['Tap “aA” in the address bar.', 'Tap Website Settings.', 'Set Microphone to Allow.', 'Tap Try again.'];
  }
  if (/SamsungBrowser/.test(ua)) {
    return ml
      ? ['അഡ്രസ് ബാറിലെ പൂട്ട് (🔒) അടയാളം അമർത്തൂ.', 'Permissions → Microphone → Allow.', '"വീണ്ടും ശ്രമിക്കൂ" അമർത്തൂ.']
      : ['Tap the lock (🔒) in the address bar.', 'Tap Permissions, then allow Microphone.', 'Tap Try again.'];
  }
  return ml
    ? ['അഡ്രസ് ബാറിൽ വെബ്സൈറ്റ് പേരിന്റെ ഇടതുവശത്തുള്ള അടയാളം അമർത്തൂ.', 'Permissions (അനുമതികൾ) അമർത്തൂ.', 'Microphone ഓൺ ആക്കൂ.', '"വീണ്ടും ശ്രമിക്കൂ" അമർത്തൂ.']
    : ['Tap the icon left of the web address, at the top.', 'Tap Permissions.', 'Turn on Microphone.', 'Tap Try again.'];
};
