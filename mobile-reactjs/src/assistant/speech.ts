import { assistantService } from '../services/api';
import type { AssistantLanguage } from './types';
import { hasMalayalam } from './text';

/**
 * Listening (speech to text) and speaking (text to speech) with the browser's own
 * engines, which are free and work in Chrome on Android, Safari on iPhone and desktop
 * browsers. Malayalam speech uses the phone's Malayalam voice when it has one, and
 * otherwise the server's Gemini voice.
 */

type Recognition = any;

const RecognitionCtor = (): any => (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition || null;

export const canListen = () => !!RecognitionCtor();
export const canSpeak = () => typeof window !== 'undefined' && 'speechSynthesis' in window;

export const speechLang = (language: AssistantLanguage) => (language === 'ml' ? 'ml-IN' : 'en-IN');

export interface ListenHandle {
  stop: () => void;
  result: Promise<string>;
}

/** Listens for one phrase. `onInterim` receives the words as they are heard. */
export const listen = (language: AssistantLanguage, onInterim?: (text: string) => void): ListenHandle => {
  const Ctor = RecognitionCtor();
  if (!Ctor) return { stop: () => undefined, result: Promise.reject(new Error('unsupported')) };
  const recognition: Recognition = new Ctor();
  recognition.lang = speechLang(language);
  recognition.interimResults = true;
  recognition.continuous = false;
  recognition.maxAlternatives = 1;

  let finalText = '';
  let latest = '';
  const result = new Promise<string>((resolve, reject) => {
    recognition.onresult = (event: any) => {
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const chunk = event.results[i][0]?.transcript || '';
        if (event.results[i].isFinal) finalText += chunk;
        else interim += chunk;
      }
      latest = (finalText + interim).trim();
      onInterim?.(latest);
    };
    recognition.onerror = (event: any) => {
      if (event.error === 'no-speech' || event.error === 'aborted') resolve(latest);
      else reject(new Error(event.error || 'listen-failed'));
    };
    recognition.onend = () => resolve((finalText || latest).trim());
  });
  try {
    recognition.start();
  } catch {
    return { stop: () => undefined, result: Promise.reject(new Error('busy')) };
  }
  return { stop: () => { try { recognition.stop(); } catch { /* already stopped */ } }, result };
};

/* ---------------- Speaking ---------------- */

let voices: SpeechSynthesisVoice[] = [];
const loadVoices = () => {
  if (!canSpeak()) return;
  voices = window.speechSynthesis.getVoices();
};
if (canSpeak()) {
  loadVoices();
  window.speechSynthesis.addEventListener?.('voiceschanged', loadVoices);
}

const voiceFor = (lang: 'ml' | 'en'): SpeechSynthesisVoice | null => {
  if (!voices.length) loadVoices();
  if (lang === 'ml') return voices.find((v) => v.lang?.toLowerCase().startsWith('ml')) || null;
  return voices.find((v) => v.lang === 'en-IN')
    || voices.find((v) => v.lang?.startsWith('en-') && /female|samantha|google/i.test(v.name))
    || voices.find((v) => v.lang?.startsWith('en'))
    || null;
};

export const hasMalayalamVoice = () => !!voiceFor('ml');

/** Short pieces: some browsers stop long utterances after about 15 seconds. */
const chunks = (text: string) => {
  // No look-behind regex: older iPhones cannot parse it.
  const sentences = (text.replace(/\s+/g, ' ').match(/[^.!?।]+[.!?।]*\s*/g) || []).map((s) => s.trim());
  const out: string[] = [];
  for (const sentence of sentences) {
    if (!sentence) continue;
    if (sentence.length <= 220) out.push(sentence);
    else for (let i = 0; i < sentence.length; i += 200) out.push(sentence.slice(i, i + 200));
  }
  return out;
};

let audio: HTMLAudioElement | null = null;
let generation = 0;

export const stopSpeaking = () => {
  generation += 1;
  if (canSpeak()) window.speechSynthesis.cancel();
  if (audio) {
    audio.pause();
    audio = null;
  }
};

const speakWithBrowser = (text: string, lang: 'ml' | 'en', rate: number, my: number) => new Promise<void>((resolve) => {
  const voice = voiceFor(lang);
  const parts = chunks(text);
  let index = 0;
  const next = () => {
    if (my !== generation || index >= parts.length) return resolve();
    const part = parts[index++];
    const utterance = new SpeechSynthesisUtterance(part);
    utterance.lang = lang === 'ml' ? 'ml-IN' : voice?.lang || 'en-IN';
    if (voice) utterance.voice = voice;
    utterance.rate = rate;
    // Some browsers never fire "end"; move on after a generous estimate.
    let moved = false;
    const go = () => { if (!moved) { moved = true; window.clearTimeout(guard); next(); } };
    const guard = window.setTimeout(go, 4000 + part.length * 110);
    utterance.onend = go;
    utterance.onerror = go;
    window.speechSynthesis.speak(utterance);
  };
  next();
});

const speakWithServer = async (text: string, sessionId: string, my: number) => {
  const res = await assistantService.tts(sessionId, text.slice(0, 1500));
  if (my !== generation) return;
  const url = URL.createObjectURL(res.data);
  await new Promise<void>((resolve) => {
    audio = new Audio(url);
    audio.onended = () => resolve();
    audio.onerror = () => resolve();
    audio.play().catch(() => resolve());
  });
  URL.revokeObjectURL(url);
};

export interface SpeakOptions {
  /** Slightly slower than normal suits older listeners. */
  rate?: number;
  /** Needed for the server voice. */
  sessionId?: string | null;
  serverVoice?: boolean;
}

/**
 * Reads text aloud. Resolves `false` when nothing could be spoken (for example a
 * Malayalam reply on a phone with no Malayalam voice and no server voice).
 */
export const speak = async (text: string, options: SpeakOptions = {}): Promise<boolean> => {
  stopSpeaking();
  const my = generation;
  const clean = text.replace(/[*_#`>]/g, '').trim();
  if (!clean) return true;
  const rate = options.rate ?? 0.92;

  // Mixed replies ("Here are 3 posts. നാളെ ഓണസദ്യ…") are read piece by piece, each
  // with the right voice.
  const runs: Array<{ lang: 'ml' | 'en'; text: string }> = [];
  for (const piece of clean.match(/[^.!?।\n]+[.!?।]*\s*/g) || [clean]) {
    const lang = hasMalayalam(piece) ? 'ml' : 'en';
    const last = runs[runs.length - 1];
    if (last && last.lang === lang) last.text += piece;
    else runs.push({ lang, text: piece });
  }

  let allSpoken = true;
  for (const run of runs) {
    if (my !== generation) return true;
    const value = run.text.trim();
    if (!value) continue;
    if (run.lang === 'ml' && !voiceFor('ml')) {
      if (options.serverVoice && options.sessionId) {
        try {
          await speakWithServer(value, options.sessionId, my);
          continue;
        } catch { /* fall through */ }
      }
      allSpoken = false;
      continue;
    }
    if (!canSpeak()) return false;
    await speakWithBrowser(value, run.lang, rate, my);
  }
  return allSpoken;
};

export const isSpeaking = () => (canSpeak() && window.speechSynthesis.speaking) || (!!audio && !audio.paused);

/* ---------------- Recording (for the AI to transcribe) ---------------- */

export const canRecord = () =>
  !!(navigator.mediaDevices?.getUserMedia) && !!((window as any).AudioContext || (window as any).webkitAudioContext);

export interface RecordHandle {
  stop: () => void;
  /** null when nothing was said. */
  result: Promise<{ base64: string; mimeType: string } | null>;
}

const TARGET_RATE = 16000;

const encodeWav = (samples: Float32Array, rate: number): ArrayBuffer => {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);
  const write = (offset: number, text: string) => { for (let i = 0; i < text.length; i += 1) view.setUint8(offset + i, text.charCodeAt(i)); };
  write(0, 'RIFF');
  view.setUint32(4, 36 + samples.length * 2, true);
  write(8, 'WAVE');
  write(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  write(36, 'data');
  view.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i += 1) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return buffer;
};

const downsample = (chunks: Float32Array[], from: number): Float32Array => {
  const length = chunks.reduce((n, c) => n + c.length, 0);
  const joined = new Float32Array(length);
  let offset = 0;
  for (const chunk of chunks) { joined.set(chunk, offset); offset += chunk.length; }
  if (from <= TARGET_RATE) return joined;
  const ratio = from / TARGET_RATE;
  const out = new Float32Array(Math.floor(length / ratio));
  for (let i = 0; i < out.length; i += 1) {
    const start = Math.floor(i * ratio);
    const end = Math.min(length, Math.floor((i + 1) * ratio));
    let sum = 0;
    for (let j = start; j < end; j += 1) sum += joined[j];
    out[i] = sum / Math.max(1, end - start);
  }
  return out;
};

const toBase64 = (buffer: ArrayBuffer) => {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...Array.from(bytes.subarray(i, i + 0x8000)));
  return btoa(binary);
};

/**
 * Records one request as a 16 kHz WAV clip. Stops by itself after a pause once the
 * member has spoken, after 6 seconds of silence, or after 20 seconds.
 * `onLevel` gets the loudness (0..1) for the on-screen meter.
 */
export const record = (onLevel?: (level: number) => void): RecordHandle => {
  const Ctx = (window as any).AudioContext || (window as any).webkitAudioContext;
  // Created during the tap, which iPhones require.
  const audio: AudioContext = new Ctx();
  let stopRequested = false;
  let finish: () => void = () => { stopRequested = true; };

  const result = new Promise<{ base64: string; mimeType: string } | null>((resolve, reject) => {
    navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } as MediaTrackConstraints })
      .then((stream) => {
        const source = audio.createMediaStreamSource(stream);
        const processor = audio.createScriptProcessor(4096, 1, 1);
        const chunks: Float32Array[] = [];
        const started = Date.now();
        let spoke = false;
        let lastVoice = Date.now();
        let done = false;

        finish = () => {
          if (done) return;
          done = true;
          processor.disconnect();
          source.disconnect();
          stream.getTracks().forEach((track) => track.stop());
          audio.close().catch(() => undefined);
          onLevel?.(0);
          if (!spoke || !chunks.length) return resolve(null);
          const samples = downsample(chunks, audio.sampleRate);
          resolve({ base64: toBase64(encodeWav(samples, Math.min(audio.sampleRate, TARGET_RATE))), mimeType: 'audio/wav' });
        };

        processor.onaudioprocess = (event) => {
          const data = event.inputBuffer.getChannelData(0);
          chunks.push(new Float32Array(data));
          let sum = 0;
          for (let i = 0; i < data.length; i += 1) sum += data[i] * data[i];
          const rms = Math.sqrt(sum / data.length);
          onLevel?.(Math.min(1, rms * 8));
          const now = Date.now();
          if (rms > 0.02) { spoke = true; lastVoice = now; }
          if ((spoke && now - lastVoice > 1500) || (!spoke && now - started > 6000) || now - started > 20000) finish();
        };
        source.connect(processor);
        processor.connect(audio.destination);
        if (stopRequested) finish();
      })
      .catch((error) => {
        audio.close().catch(() => undefined);
        reject(new Error(error?.name === 'NotAllowedError' ? 'not-allowed' : 'record-failed'));
      });
  });
  return { stop: () => finish(), result };
};
