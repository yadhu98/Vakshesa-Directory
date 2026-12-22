import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router-dom';
import { Mic, Send, Square, Volume2, VolumeX, X, Phone, User, ChevronRight, Trash2 } from 'feather-icons-react';
import { AssistantStatus, assistantService, getCurrentUser, isAdminUser } from '../../services/api';
import { runTurn, SessionEndedError } from '../../assistant/agent';
import { canListen, canRecord, listen, ListenHandle, record, RecordHandle, speak, stopSpeaking } from '../../assistant/speech';
import { detectLanguage } from '../../assistant/lexicon';
import { isNo, isYes } from '../../assistant/understand';
import { warnIfUnknownScreen } from '../../assistant/routes';
import { isAssistantOn, onAssistantVisibility } from '../../assistant/visibility';
import { MicState, micState, micSteps, requestMic } from '../../assistant/micAccess';
import { platform } from '../../install/installState';
import { dial, memberNames, phoneFor } from '../../assistant/skills/directory';
import { fullName } from '../../assistant/text';
import type { AssistantLanguage, ReplyLanguage, SkillContext, SkillDisplay } from '../../assistant/types';
import './Sahayi.css';

/**
 * Sahayi ("helper"): a floating assistant button that can be dragged anywhere.
 * Opens a large, simple panel where members speak or type a request in English or
 * Malayalam, and the assistant does it in the app for them.
 */

const FAB = 62;
const EDGE = 14;
const POS_KEY = 'sahayi-pos';
const LANG_KEY = 'sahayi-reply-lang';
const LAST_LANG_KEY = 'sahayi-last-lang';
const SPEAK_KEY = 'sahayi-speak';

type Message =
  | { id: number; role: 'user'; text: string }
  | { id: number; role: 'assistant'; text: string; displays: SkillDisplay[]; offline?: boolean; unspoken?: boolean }
  | { id: number; role: 'note'; text: string }
  /** The microphone is not allowed: a card with an "Allow microphone" button. */
  | { id: number; role: 'mic'; state: MicState };

/** A message before it gets its id (Omit applied to each kind of message). */
type NewMessage = Message extends infer M ? (M extends Message ? Omit<M, 'id'> : never) : never;

const T = {
  en: {
    title: 'Sahayi',
    subtitle: 'Your helper',
    greet: (name: string) => `Namaskaram${name ? `, ${name}` : ''}. What would you like to do?`,
    hint: 'Tap the microphone and speak in English, Malayalam or both, or type below.',
    listening: 'Listening…',
    understanding: 'Understanding…',
    replyIn: 'Reply in',
    auto: 'Auto',
    autoHint: 'Auto replies in the language you speak.',
    speakNow: 'Tap and speak',
    stop: 'Stop',
    placeholder: 'Type your request…',
    send: 'Send',
    yes: 'Yes',
    no: 'No',
    call: 'Call',
    profile: 'Profile',
    noPhone: 'has not shared a phone number.',
    close: 'Close assistant',
    open: 'Open assistant',
    readAloud: 'Read replies aloud',
    replay: 'Read again',
    offline: 'Offline mode',
    offlineNote: 'The AI is not set up yet, so I understand simple requests only.',
    busyNote: 'The AI is busy, so I answered in offline mode.',
    noVoice: 'Malayalam can’t be read aloud right now: this phone has no Malayalam voice and the AI voice is not available. On Android: open Settings, search “Text-to-speech”, set the preferred engine to “Speech Services by Google”, tap its ⚙ settings → Install voice data → Malayalam.',
    clear: 'Clear chat',
    noMic: 'Voice input isn’t available in this browser. Please type instead.',
    micTitle: 'Let Sahayi hear you',
    micText: 'Sahayi needs your microphone to hear you. Tap the button below, then tap “Allow” when your phone asks.',
    micAllow: 'Allow microphone',
    micAsking: 'Asking…',
    micDenied: 'Your phone has blocked the microphone for this app. To turn it back on:',
    micTryAgain: 'Try again',
    micInsecure: 'The microphone only works when the app is opened from its secure (https) link or the home-screen icon. Please open it that way, or type below.',
    micUnsupported: 'No microphone was found, or another app is using it. Please type below instead.',
    micOn: 'The microphone is on. Tap the microphone and speak.',
    voiceTypingIos: 'The microphone is allowed, but your iPhone’s voice typing (Dictation) is switched off, so I can’t hear you. Open Settings → General → Keyboard and turn on Enable Dictation, then try again. Or type below.',
    voiceTypingOther: 'The microphone is allowed, but this phone’s voice typing isn’t working, so I can’t hear you. Make sure the Google app is installed and up to date, then try again. Or type below.',
    couldNotHear: 'Sorry, I could not catch that. Please say it again.',
    typeInstead: 'Type instead',
    sessionEnded: 'Your 30-minute session has ended.',
    newSession: 'Start a new session',
    chips: ['Read all the posts', 'Any events today?', 'What is on this screen?', 'Open my family tree', 'Call someone'],
    callPrompt: 'Call ',
    status: (s: AssistantStatus, minutesLeft: number | null) => {
      if (s.reason === 'admin') return 'Admin · unlimited';
      if (s.reason === 'free_for_all') return 'Free for everyone';
      if (s.reason === 'complimentary') return 'Free plan';
      if (s.reason === 'subscribed') return `${s.plan === 'yearly' ? 'Yearly' : 'Monthly'} plan · until ${s.planExpiresAt ? new Date(s.planExpiresAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : ''}`;
      if (minutesLeft !== null) return `Free trial · ${minutesLeft} min left in this session`;
      return `Free trial · ${s.trial.remaining} of ${s.trial.limit} sessions left this week`;
    },
    trialNote: (s: AssistantStatus) => `Your first request starts a 30-minute session and uses 1 of your ${s.trial.remaining} free sessions this week.`,
    gateTitle: (s: AssistantStatus) => (s.reason === 'disabled' ? 'Sahayi is switched off' : 'Free sessions used up this week'),
    gateBody: (s: AssistantStatus) => (s.reason === 'disabled'
      ? 'A family admin has switched the assistant off for now.'
      : `Sahayi costs ₹${s.prices.monthly} a month or ₹${s.prices.yearly} a year. Ask a family admin to turn it on for you. Your free sessions start again on ${new Date(s.trial.resetsAt).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'short' })}.`),
  },
  ml: {
    title: 'സഹായി',
    subtitle: 'നിങ്ങളുടെ സഹായി',
    greet: (name: string) => `നമസ്കാരം${name ? `, ${name}` : ''}. എന്താണ് ചെയ്യേണ്ടത്?`,
    hint: 'മൈക്ക് അമർത്തി മലയാളത്തിലോ ഇംഗ്ലീഷിലോ രണ്ടും കൂടിയോ സംസാരിക്കൂ, അല്ലെങ്കിൽ താഴെ ടൈപ്പ് ചെയ്യൂ.',
    listening: 'കേൾക്കുന്നു…',
    understanding: 'മനസ്സിലാക്കുന്നു…',
    replyIn: 'മറുപടി',
    auto: 'ഓട്ടോ',
    autoHint: 'ഓട്ടോ: നിങ്ങൾ പറയുന്ന ഭാഷയിൽ മറുപടി.',
    speakNow: 'അമർത്തി സംസാരിക്കൂ',
    stop: 'നിർത്തുക',
    placeholder: 'നിങ്ങളുടെ ആവശ്യം ടൈപ്പ് ചെയ്യൂ…',
    send: 'അയയ്ക്കുക',
    yes: 'ശരി',
    no: 'വേണ്ട',
    call: 'വിളിക്കുക',
    profile: 'പ്രൊഫൈൽ',
    noPhone: 'ഫോൺ നമ്പർ പങ്കുവെച്ചിട്ടില്ല.',
    close: 'സഹായി അടയ്ക്കുക',
    open: 'സഹായി തുറക്കുക',
    readAloud: 'മറുപടി ഉറക്കെ വായിക്കുക',
    replay: 'വീണ്ടും വായിക്കുക',
    offline: 'ഓഫ്‌ലൈൻ മോഡ്',
    offlineNote: 'AI ഇതുവരെ സജ്ജമാക്കിയിട്ടില്ല, അതിനാൽ ലളിതമായ ആവശ്യങ്ങൾ മാത്രമേ മനസ്സിലാകൂ.',
    busyNote: 'AI തിരക്കിലാണ്, അതിനാൽ ഓഫ്‌ലൈൻ മോഡിൽ മറുപടി നൽകി.',
    noVoice: 'ഇപ്പോൾ മലയാളം ഉറക്കെ വായിക്കാൻ കഴിയുന്നില്ല: ഈ ഫോണിൽ മലയാളം ശബ്ദമില്ല, AI ശബ്ദവും ലഭ്യമല്ല. Android-ൽ: Settings തുറന്ന് “Text-to-speech” എന്ന് തിരയൂ, എഞ്ചിൻ “Speech Services by Google” ആക്കൂ, അതിന്റെ ⚙ → Install voice data → Malayalam തിരഞ്ഞെടുക്കൂ.',
    clear: 'ചാറ്റ് മായ്ക്കുക',
    noMic: 'ഈ ബ്രൗസറിൽ ശബ്ദം വഴി പറയാൻ കഴിയില്ല. ദയവായി ടൈപ്പ് ചെയ്യൂ.',
    micTitle: 'സഹായി നിങ്ങളെ കേൾക്കട്ടെ',
    micText: 'നിങ്ങൾ പറയുന്നത് കേൾക്കാൻ സഹായിക്ക് മൈക്ക് വേണം. താഴെയുള്ള ബട്ടൺ അമർത്തൂ, ഫോൺ ചോദിക്കുമ്പോൾ “Allow” അമർത്തൂ.',
    micAllow: 'മൈക്ക് അനുവദിക്കുക',
    micAsking: 'ചോദിക്കുന്നു…',
    micDenied: 'ഈ ആപ്പിന് ഫോൺ മൈക്ക് തടഞ്ഞിരിക്കുന്നു. വീണ്ടും ഓണാക്കാൻ:',
    micTryAgain: 'വീണ്ടും ശ്രമിക്കൂ',
    micInsecure: 'ആപ്പ് സുരക്ഷിത (https) ലിങ്കിലൂടെയോ ഹോം സ്ക്രീൻ ഐക്കണിലൂടെയോ തുറക്കുമ്പോൾ മാത്രമേ മൈക്ക് പ്രവർത്തിക്കൂ. അങ്ങനെ തുറക്കൂ, അല്ലെങ്കിൽ താഴെ ടൈപ്പ് ചെയ്യൂ.',
    micUnsupported: 'മൈക്ക് കണ്ടെത്തിയില്ല, അല്ലെങ്കിൽ മറ്റൊരു ആപ്പ് ഉപയോഗിക്കുന്നു. ദയവായി താഴെ ടൈപ്പ് ചെയ്യൂ.',
    micOn: 'മൈക്ക് ഓണായി. മൈക്ക് അമർത്തി സംസാരിക്കൂ.',
    voiceTypingIos: 'മൈക്ക് അനുവദിച്ചിട്ടുണ്ട്, പക്ഷേ iPhone-ലെ വോയ്സ് ടൈപ്പിംഗ് (Dictation) ഓഫാണ്, അതിനാൽ കേൾക്കാൻ കഴിയുന്നില്ല. Settings → General → Keyboard തുറന്ന് Enable Dictation ഓണാക്കി വീണ്ടും ശ്രമിക്കൂ. അല്ലെങ്കിൽ താഴെ ടൈപ്പ് ചെയ്യൂ.',
    voiceTypingOther: 'മൈക്ക് അനുവദിച്ചിട്ടുണ്ട്, പക്ഷേ ഈ ഫോണിലെ വോയ്സ് ടൈപ്പിംഗ് പ്രവർത്തിക്കുന്നില്ല. Google ആപ്പ് ഇൻസ്റ്റാൾ ചെയ്ത് അപ്ഡേറ്റ് ചെയ്തിട്ടുണ്ടെന്ന് ഉറപ്പാക്കി വീണ്ടും ശ്രമിക്കൂ. അല്ലെങ്കിൽ താഴെ ടൈപ്പ് ചെയ്യൂ.',
    couldNotHear: 'ക്ഷമിക്കണം, കേട്ടത് മനസ്സിലായില്ല. ഒന്നുകൂടി പറയൂ.',
    typeInstead: 'ടൈപ്പ് ചെയ്യാം',
    sessionEnded: '30 മിനിറ്റ് സെഷൻ അവസാനിച്ചു.',
    newSession: 'പുതിയ സെഷൻ തുടങ്ങുക',
    chips: ['എല്ലാ പോസ്റ്റും വായിക്കൂ', 'ഇന്ന് എന്തെങ്കിലും പരിപാടി ഉണ്ടോ?', 'ഈ പേജിൽ എന്താണ്?', 'ഫാമിലി ട്രീ തുറക്കൂ', 'ഒരാളെ വിളിക്കൂ'],
    callPrompt: 'വിളിക്കൂ: ',
    status: (s: AssistantStatus, minutesLeft: number | null) => {
      if (s.reason === 'admin') return 'അഡ്മിൻ · പരിധിയില്ല';
      if (s.reason === 'free_for_all') return 'എല്ലാവർക്കും സൗജന്യം';
      if (s.reason === 'complimentary') return 'സൗജന്യ പ്ലാൻ';
      if (s.reason === 'subscribed') return `${s.plan === 'yearly' ? 'വാർഷിക' : 'പ്രതിമാസ'} പ്ലാൻ · ${s.planExpiresAt ? new Date(s.planExpiresAt).toLocaleDateString('ml-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : ''} വരെ`;
      if (minutesLeft !== null) return `സൗജന്യ ട്രയൽ · ഈ സെഷനിൽ ${minutesLeft} മിനിറ്റ് ബാക്കി`;
      return `സൗജന്യ ട്രയൽ · ഈ ആഴ്ച ${s.trial.limit}-ൽ ${s.trial.remaining} സെഷൻ ബാക്കി`;
    },
    trialNote: (s: AssistantStatus) => `ആദ്യ ആവശ്യം 30 മിനിറ്റ് സെഷൻ തുടങ്ങും; ഈ ആഴ്ചയിലെ ${s.trial.remaining} സൗജന്യ സെഷനുകളിൽ ഒന്ന് ഉപയോഗിക്കും.`,
    gateTitle: (s: AssistantStatus) => (s.reason === 'disabled' ? 'സഹായി ഇപ്പോൾ ഓഫാണ്' : 'ഈ ആഴ്ചത്തെ സൗജന്യ സെഷനുകൾ തീർന്നു'),
    gateBody: (s: AssistantStatus) => (s.reason === 'disabled'
      ? 'കുടുംബ അഡ്മിൻ സഹായി താൽക്കാലികമായി ഓഫ് ചെയ്തിരിക്കുന്നു.'
      : `സഹായിക്ക് മാസം ₹${s.prices.monthly} അല്ലെങ്കിൽ വർഷം ₹${s.prices.yearly}. ഓണാക്കാൻ കുടുംബ അഡ്മിനോട് പറയൂ. സൗജന്യ സെഷനുകൾ ${new Date(s.trial.resetsAt).toLocaleDateString('ml-IN', { weekday: 'long', day: 'numeric', month: 'short' })} വീണ്ടും തുടങ്ങും.`),
  },
};


const SparkIcon: React.FC<{ size?: number }> = ({ size = 28 }) => (
  <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
    <path d="M16 4.5c.7 4.9 2.7 6.9 7.6 7.6-4.9.7-6.9 2.7-7.6 7.6-.7-4.9-2.7-6.9-7.6-7.6 4.9-.7 6.9-2.7 7.6-7.6z" fill="currentColor" />
    <path d="M24.5 18.5c.35 2.3 1.2 3.15 3.5 3.5-2.3.35-3.15 1.2-3.5 3.5-.35-2.3-1.2-3.15-3.5-3.5 2.3-.35 3.15-1.2 3.5-3.5z" fill="currentColor" opacity=".75" />
    <path d="M7 21.5c1.2 1.6 1.2 4.4 0 6M10.2 20c2 2.5 2 6.5 0 9" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
  </svg>
);

const storedReply = (): ReplyLanguage => {
  try {
    const value = localStorage.getItem(LANG_KEY);
    if (value === 'ml' || value === 'en' || value === 'auto') return value;
  } catch { /* ignore */ }
  return 'auto';
};

/** The language the member last spoke, for the panel's own words in auto mode. */
const storedLast = (): AssistantLanguage => {
  try {
    const value = localStorage.getItem(LAST_LANG_KEY);
    if (value === 'ml' || value === 'en') return value;
  } catch { /* ignore */ }
  return navigator.language?.toLowerCase().startsWith('ml') ? 'ml' : 'en';
};

const storedPos = (): { side: 'left' | 'right'; y: number } => {
  try {
    const value = JSON.parse(localStorage.getItem(POS_KEY) || 'null');
    if (value && (value.side === 'left' || value.side === 'right') && typeof value.y === 'number') return value;
  } catch { /* ignore */ }
  return { side: 'right', y: -1 };
};

const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]).join('').toUpperCase();

let messageId = 1;

const Sahayi: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<AssistantStatus | null>(null);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [sessionEnds, setSessionEnds] = useState<number | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState('');
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState('');
  const [speaking, setSpeaking] = useState(false);
  const [confirmAsk, setConfirmAsk] = useState<{ question: string; resolve: (ok: boolean) => void } | null>(null);
  const [replyLang, setReplyLang] = useState<ReplyLanguage>(storedReply);
  const [lastLang, setLastLang] = useState<AssistantLanguage>(storedLast);
  const [level, setLevel] = useState(0);
  const [transcribing, setTranscribing] = useState(false);
  const language: AssistantLanguage = replyLang === 'auto' ? lastLang : replyLang;
  const [autoSpeak, setAutoSpeak] = useState(() => localStorage.getItem(SPEAK_KEY) !== 'off');
  const [input, setInput] = useState('');
  const [ended, setEnded] = useState(false);
  const [pos, setPos] = useState(storedPos);
  const [drag, setDrag] = useState<{ left: number; top: number } | null>(null);
  const [viewport, setViewport] = useState({ w: window.innerWidth, h: window.innerHeight });
  const [now, setNow] = useState(Date.now());

  const listenRef = useRef<ListenHandle | RecordHandle | null>(null);
  const noVoiceShown = useRef(false);
  const bodyRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const micKnown = useRef<MicState>('prompt');
  /** Allowed during this visit. Safari cannot report it, so remember it here. */
  const micGranted = useRef(false);
  const [micBusy, setMicBusy] = useState(false);
  const fabRef = useRef<HTMLButtonElement>(null);
  const pointer = useRef<{ x: number; y: number; left: number; top: number; moved: boolean; id: number } | null>(null);
  const stateRef = useRef({ language, replyLang, sessionId, status });
  stateRef.current = { language, replyLang, sessionId, status };

  const user = getCurrentUser();
  const signedIn = !!localStorage.getItem('authToken') && !!user;
  const userId = user?._id || user?.id;
  const [turnedOn, setTurnedOn] = useState(() => isAssistantOn(userId));
  useEffect(() => { setTurnedOn(isAssistantOn(userId)); }, [userId]);
  useEffect(() => onAssistantVisibility((on) => {
    setTurnedOn(on);
    if (!on) {
      stopSpeaking();
      setOpen(false);
    }
  }), []);
  const hidden = !signedIn || !turnedOn || ['/login', '/register'].includes(location.pathname);
  const text = T[language];

  useEffect(() => { warnIfUnknownScreen(location.pathname); }, [location.pathname]);

  const refreshStatus = useCallback(async () => {
    try {
      const res = await assistantService.status();
      setStatus(res.data);
      if (res.data.session) {
        setSessionId(res.data.session.id);
        setSessionEnds(new Date(res.data.session.expiresAt).getTime());
      }
      return res.data;
    } catch {
      return null;
    }
  }, []);

  useEffect(() => {
    if (!hidden) refreshStatus();
  }, [hidden, refreshStatus, location.pathname]);

  // Know the microphone permission before the member taps the mic: iPhones only
  // allow recording to start straight from the tap, with no waiting first.
  useEffect(() => {
    if (!open) return;
    let status: any = null;
    const update = () => { micState().then((state) => { micKnown.current = micGranted.current && state === 'prompt' ? 'granted' : state; }); };
    update();
    (navigator as any).permissions?.query({ name: 'microphone' }).then((s: any) => { status = s; s.onchange = update; }).catch(() => undefined);
    return () => { if (status) status.onchange = null; };
  }, [open]);

  useEffect(() => {
    const onResize = () => setViewport({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    const onLang = (event: Event) => {
      const next = (event as CustomEvent).detail;
      if (next === 'en' || next === 'ml' || next === 'auto') setReplyLang(next);
    };
    window.addEventListener('sahayi:set-language', onLang);
    return () => window.removeEventListener('sahayi:set-language', onLang);
  }, []);

  useEffect(() => { try { localStorage.setItem(LANG_KEY, replyLang); } catch { /* ignore */ } }, [replyLang]);
  useEffect(() => { try { localStorage.setItem(LAST_LANG_KEY, lastLang); } catch { /* ignore */ } }, [lastLang]);

  // Session countdown.
  useEffect(() => {
    if (!open || !sessionEnds) return;
    const timer = window.setInterval(() => setNow(Date.now()), 20000);
    return () => window.clearInterval(timer);
  }, [open, sessionEnds]);

  // Keep the newest message in view — while the member speaks, types or waits — unless
  // they have scrolled up to read something earlier.
  const stickToBottom = useRef(true);
  const scrollToEnd = useCallback((smooth = false) => {
    const body = bodyRef.current;
    if (body) body.scrollTo({ top: body.scrollHeight, behavior: smooth ? 'smooth' : 'auto' });
  }, []);
  const followNow = useCallback(() => {
    stickToBottom.current = true;
    scrollToEnd();
  }, [scrollToEnd]);

  useLayoutEffect(() => {
    if (stickToBottom.current) scrollToEnd(true);
  }, [messages, busy, step, confirmAsk, scrollToEnd]);

  // Live speech text, "Listening…" and "Understanding…" grow the chat many times a second.
  useLayoutEffect(() => {
    if (listening || transcribing) followNow();
    else if (stickToBottom.current) scrollToEnd();
  }, [interim, listening, transcribing, followNow, scrollToEnd]);

  useEffect(() => {
    const body = bodyRef.current;
    if (!open || !body) return;
    const onScroll = () => {
      stickToBottom.current = body.scrollHeight - body.scrollTop - body.clientHeight < 80;
    };
    // Content that grows later (photos, cards) and the phone keyboard opening.
    const observer = typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver(() => { if (stickToBottom.current) scrollToEnd(); })
      : null;
    observer?.observe(body);
    Array.from(body.children).forEach((child) => observer?.observe(child));
    const viewport = window.visualViewport;
    const onViewport = () => { if (stickToBottom.current) scrollToEnd(); };
    body.addEventListener('scroll', onScroll, { passive: true });
    viewport?.addEventListener('resize', onViewport);
    return () => {
      body.removeEventListener('scroll', onScroll);
      viewport?.removeEventListener('resize', onViewport);
      observer?.disconnect();
    };
  }, [open, messages.length, scrollToEnd]);

  // Check again on opening: the AI may have been switched on since the page loaded.
  useEffect(() => {
    if (open) {
      refreshStatus();
      followNow();
    }
  }, [open, refreshStatus, followNow]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !confirmAsk) setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, confirmAsk]);

  const wasOpen = useRef(false);
  useEffect(() => {
    if (open) {
      wasOpen.current = true;
      return;
    }
    if (!wasOpen.current) return;
    wasOpen.current = false;
    listenRef.current?.stop();
    stopSpeaking();
    setSpeaking(false);
    // Put focus back on the button for keyboard and screen-reader users.
    fabRef.current?.focus({ preventScroll: true });
  }, [open]);

  /* ---------- speaking ---------- */

  const say = useCallback(async (value: string): Promise<boolean> => {
    setSpeaking(true);
    const { sessionId: sid, status: st } = stateRef.current;
    const spoken = await speak(value, { sessionId: sid, serverVoice: !!st?.ai.available });
    setSpeaking(false);
    return spoken;
  }, []);

  const stopTalking = () => {
    stopSpeaking();
    setSpeaking(false);
  };

  /* ---------- session ---------- */

  const ensureSession = useCallback(async (): Promise<string | null> => {
    const current = stateRef.current;
    if (current.sessionId && sessionEnds && sessionEnds > Date.now()) return current.sessionId;
    try {
      const res = await assistantService.startSession();
      setSessionId(res.data.sessionId);
      setSessionEnds(new Date(res.data.expiresAt).getTime());
      setStatus(res.data.status);
      setEnded(false);
      return res.data.sessionId;
    } catch (error: any) {
      if (error?.response?.data?.status) setStatus(error.response.data.status);
      return null;
    }
  }, [sessionEnds]);

  /* ---------- clearing ---------- */

  const clearChat = () => {
    stopTalking();
    listenRef.current?.stop();
    confirmAsk?.resolve(false);
    setConfirmAsk(null);
    setMessages([]);
    setInput('');
    setInterim('');
    noVoiceShown.current = false;
    const sid = stateRef.current.sessionId;
    if (sid) assistantService.clearConversation(sid).catch(() => undefined);
    inputRef.current?.focus();
  };

  /* ---------- confirmation ---------- */

  const confirm = useCallback((question: string) => new Promise<boolean>((resolve) => {
    setConfirmAsk({ question, resolve });
    if (localStorage.getItem(SPEAK_KEY) !== 'off') say(question);
  }), [say]);

  const answerConfirm = (ok: boolean) => {
    stopTalking();
    confirmAsk?.resolve(ok);
    setConfirmAsk(null);
  };

  /* ---------- sending ---------- */

  const add = (message: NewMessage) => setMessages((list) => [...list, { ...message, id: messageId++ } as Message]);

  const send = useCallback(async (raw: string, heardLanguage?: AssistantLanguage) => {
    stickToBottom.current = true;
    const value = raw.trim();
    if (!value || busy) return;
    stopTalking();
    setInput('');
    setInterim('');
    add({ role: 'user', text: value });
    setBusy(true);
    setStep('');
    const sid = await ensureSession();
    if (!sid) {
      setBusy(false);
      return;
    }
    const current = stateRef.current;
    // Reply in the language just used, unless the member fixed one.
    const heard = heardLanguage || detectLanguage(value);
    setLastLang(heard);
    const replyIn: AssistantLanguage = current.replyLang === 'auto' ? heard : current.replyLang;
    const ctx: SkillContext = {
      navigate,
      language: replyIn,
      user: getCurrentUser(),
      isAdmin: isAdminUser(),
      confirm,
      speak: async (spoken) => { await say(spoken); },
    };
    try {
      const result = await runTurn({ text: value, sessionId: sid, useAI: !!current.status?.ai.available, replyLanguage: current.replyLang, heardLanguage: heard, ctx, onStep: setStep });
      if (result.fallbackReason === 'busy') add({ role: 'note', text: T[replyIn].busyNote });
      const message = { role: 'assistant' as const, text: result.reply, displays: result.displays, offline: result.mode === 'offline' };
      setMessages((list) => [...list, { ...message, id: messageId++ }]);
      if (localStorage.getItem(SPEAK_KEY) !== 'off') {
        // Not awaited: the member can ask the next thing while it is being read.
        say(result.reply).then((spoken) => {
          // Say it once per visit, not after every reply.
          if (!spoken && !noVoiceShown.current) {
            noVoiceShown.current = true;
            add({ role: 'note', text: T[replyIn].noVoice });
          }
        });
      }
    } catch (error) {
      if (error instanceof SessionEndedError) {
        setSessionId(null);
        setSessionEnds(null);
        setEnded(true);
        add({ role: 'note', text: T[replyIn].sessionEnded });
        refreshStatus();
      } else {
        add({ role: 'note', text: replyIn === 'ml' ? 'ക്ഷമിക്കണം, എന്തോ തെറ്റി. ഒന്നുകൂടി ശ്രമിക്കൂ.' : 'Sorry, something went wrong. Please try again.' });
      }
    } finally {
      setBusy(false);
      setStep('');
    }
  }, [busy, confirm, ensureSession, navigate, refreshStatus, say]);

  /* ---------- listening ---------- */

  const heardAnswer = (heard: string) => {
    if (!confirmAsk) return false;
    if (isNo(heard)) answerConfirm(false);
    else if (isYes(heard)) answerConfirm(true);
    return true;
  };

  /** Shows the "Allow microphone" card (one at a time). */
  const showMicHelp = (state: MicState) => {
    setMessages((list) => [...list.filter((m) => m.role !== 'mic'), { id: messageId++, role: 'mic', state: state === 'granted' ? 'prompt' : state }]);
  };

  /** The permission as far as we know: allowed during this visit counts as allowed. */
  const currentMicState = async (): Promise<MicState> => {
    const state = await micState();
    return micGranted.current && state === 'prompt' ? 'granted' : state;
  };

  /**
   * Listening failed: ask for the microphone only when permission is really
   * missing. When it is allowed, say what actually went wrong instead, so the
   * member is never sent round the "Allow microphone" card again and again.
   */
  const explainListenFailure = async (code: string, via: 'record' | 'voice-typing') => {
    console.warn(`[sahayi] listening failed (${via}): ${code}`);
    const state = await currentMicState();
    if (state === 'denied' || state === 'insecure') { showMicHelp(state); return; }
    if (state !== 'granted' && code === 'not-allowed') { showMicHelp('prompt'); return; }
    if (via === 'voice-typing' && /not-allowed|service-not-allowed|network|language-not-supported|audio-capture/.test(code)) {
      add({ role: 'note', text: platform() === 'ios' ? text.voiceTypingIos : text.voiceTypingOther });
      return;
    }
    add({ role: 'note', text: text.couldNotHear });
  };

  const allowMic = async (id: number) => {
    setMicBusy(true);
    const result = await requestMic();
    setMicBusy(false);
    micKnown.current = result;
    if (result === 'granted') {
      micGranted.current = true;
      setMessages((list) => list.filter((m) => m.role !== 'mic'));
      // Start listening straight away. iPhones only start recording from a tap on
      // the microphone itself, so there the member taps it once more.
      if (platform() === 'ios') add({ role: 'note', text: text.micOn });
      else startListening();
      return;
    }
    setMessages((list) => list.map((m) => (m.id === id && m.role === 'mic' ? { ...m, state: result } : m)));
  };

  const startListening = async () => {
    if (listening) {
      listenRef.current?.stop();
      return;
    }
    stopTalking();
    if (micKnown.current === 'denied' || micKnown.current === 'insecure') {
      showMicHelp(micKnown.current);
      return;
    }
    const useAI = !!status?.ai.available && canRecord();

    // With the AI: record and let Gemini hear Malayalam and English together.
    if (useAI) {
      setListening(true);
      setInterim('');
      const handle = record(setLevel);
      listenRef.current = handle;
      try {
        const clip = await handle.result;
        setListening(false);
        if (!clip) return;
        setTranscribing(true);
        const sid = await ensureSession();
        if (!sid) return;
        const res = await assistantService.transcribe(sid, clip.base64, clip.mimeType, await memberNames());
        const heard = res.data.text.trim();
        if (!heard) return;
        if (heardAnswer(heard)) return;
        send(heard, res.data.language);
      } catch (error: any) {
        setListening(false);
        await explainListenFailure(String(error?.message || 'error'), 'record');
      } finally {
        setTranscribing(false);
        setLevel(0);
      }
      return;
    }

    // Without the AI: the phone's own voice typing. Malayalam (ml-IN) also catches
    // English words, so it suits mixed speech unless English replies are fixed.
    if (!canListen()) {
      add({ role: 'note', text: text.noMic });
      inputRef.current?.focus();
      return;
    }
    setListening(true);
    setInterim('');
    const handle = listen(replyLang === 'en' ? 'en' : 'ml', setInterim);
    listenRef.current = handle;
    try {
      const heard = (await handle.result).trim();
      setListening(false);
      if (!heard) return;
      if (heardAnswer(heard)) {
        setInterim('');
        return;
      }
      send(heard);
    } catch (error: any) {
      setListening(false);
      setInterim('');
      await explainListenFailure(String(error?.message || 'error'), 'voice-typing');
    }
  };

  /* ---------- dragging the button ---------- */

  const minTop = 70;
  const maxTop = Math.max(minTop, viewport.h - FAB - 84);
  const restingTop = pos.y < 0 ? maxTop - 12 : Math.min(maxTop, Math.max(minTop, pos.y * viewport.h));
  const restingLeft = pos.side === 'left' ? EDGE : viewport.w - FAB - EDGE;

  const onPointerDown = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0) return;
    pointer.current = { x: event.clientX, y: event.clientY, left: restingLeft, top: restingTop, moved: false, id: event.pointerId };
  };

  const onPointerMove = (event: React.PointerEvent<HTMLButtonElement>) => {
    const p = pointer.current;
    if (!p || p.id !== event.pointerId) return;
    const dx = event.clientX - p.x;
    const dy = event.clientY - p.y;
    if (!p.moved && Math.hypot(dx, dy) < 7) return;
    if (!p.moved) {
      p.moved = true;
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    setDrag({
      left: Math.min(viewport.w - FAB - 4, Math.max(4, p.left + dx)),
      top: Math.min(viewport.h - FAB - 4, Math.max(4, p.top + dy)),
    });
  };

  const onPointerUp = (event: React.PointerEvent<HTMLButtonElement>) => {
    const p = pointer.current;
    pointer.current = null;
    if (!p || p.id !== event.pointerId) return;
    if (!p.moved) {
      setOpen((value) => !value);
      return;
    }
    const final = drag || { left: p.left, top: p.top };
    const next = { side: (final.left + FAB / 2 < viewport.w / 2 ? 'left' : 'right') as 'left' | 'right', y: Math.min(maxTop, Math.max(minTop, final.top)) / viewport.h };
    setPos(next);
    setDrag(null);
    try { localStorage.setItem(POS_KEY, JSON.stringify(next)); } catch { /* ignore */ }
  };

  /* ---------- contacts and links in replies ---------- */

  const callContact = async (id: string, name: string) => {
    const ok = await confirm(language === 'ml' ? `${name}-നെ വിളിക്കട്ടെ?` : `Call ${name}?`);
    if (!ok) return;
    try {
      const phone = await phoneFor(id);
      if (phone) dial(phone);
      else add({ role: 'note', text: `${name} ${text.noPhone}` });
    } catch {
      add({ role: 'note', text: `${name} ${text.noPhone}` });
    }
  };

  const openLink = (link: string) => {
    navigate(link);
    setOpen(false);
  };

  if (hidden) return null;
  if (status && !status.enabled && !status.isAdmin) return null;

  const minutesLeft = sessionEnds && sessionEnds > now ? Math.max(1, Math.round((sessionEnds - now) / 60000)) : null;
  const gated = status && !status.canUse && !sessionId;
  const firstName = fullName(user).split(' ')[0];
  const fabStyle = drag ? { left: drag.left, top: drag.top } : { left: restingLeft, top: restingTop };

  return createPortal(
    <div className="sahayi" data-lang={language}>
      {!open && (
        <button
          ref={fabRef}
          type="button"
          className={`sahayi-fab${drag ? ' is-dragging' : ''}`}
          style={fabStyle}
          aria-label={text.open}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={() => { pointer.current = null; setDrag(null); }}
          onClick={(event) => { if (event.detail === 0) setOpen(true); }}
        >
          <span className="sahayi-fab__ring" aria-hidden="true" />
          <SparkIcon />
        </button>
      )}

      {open && <>
        <button type="button" className="sahayi-scrim" aria-label={text.close} onClick={() => setOpen(false)} />
        <section className="sahayi-panel" role="dialog" aria-modal="true" aria-label={text.title}>
          <header className="sahayi-head">
            <span className="sahayi-head__mark" aria-hidden="true"><SparkIcon size={24} /></span>
            <div className="sahayi-head__titles">
              <h2>{text.title}</h2>
              <p>{status ? text.status(status, status.reason === 'trial' ? minutesLeft : null) : text.subtitle}</p>
            </div>
            <div className="sahayi-lang" role="group" aria-label={`${text.replyIn}: ${text.autoHint}`} title={text.autoHint}>
              <button type="button" aria-pressed={replyLang === 'auto'} onClick={() => setReplyLang('auto')}>{text.auto}</button>
              <button type="button" aria-pressed={replyLang === 'en'} onClick={() => setReplyLang('en')} aria-label="Reply in English">EN</button>
              <button type="button" aria-pressed={replyLang === 'ml'} onClick={() => setReplyLang('ml')} lang="ml" aria-label="മലയാളത്തിൽ മറുപടി">മല</button>
            </div>
            <button type="button" className="sahayi-icon-btn" aria-label={text.close} onClick={() => setOpen(false)}><X size={22} /></button>
          </header>
          {messages.length > 0 && !busy && (
            <div className="sahayi-toolbar">
              <button type="button" className="sahayi-clear" onClick={clearChat}><Trash2 size={15} />{text.clear}</button>
            </div>
          )}

          <div className="sahayi-body" ref={bodyRef} aria-live="polite">
            {gated ? (
              <div className="sahayi-gate">
                <span className="sahayi-gate__mark" aria-hidden="true"><SparkIcon size={34} /></span>
                <h3>{text.gateTitle(status!)}</h3>
                <p>{text.gateBody(status!)}</p>
              </div>
            ) : <>
              <div className="sahayi-welcome">
                <p className="sahayi-welcome__greet">{text.greet(firstName)}</p>
                <p className="sahayi-welcome__hint">{text.hint}</p>
                {status && !status.ai.available && <p className="sahayi-badge">{text.offline} · {text.offlineNote}</p>}
                {status?.reason === 'trial' && !sessionId && <p className="sahayi-trial">{text.trialNote(status)}</p>}
              </div>

              {messages.map((message) => {
                if (message.role === 'user') return <div key={message.id} className="sahayi-msg sahayi-msg--user">{message.text}</div>;
                if (message.role === 'note') return <div key={message.id} className="sahayi-note">{message.text}</div>;
                if (message.role === 'mic') {
                  const blocked = message.state === 'denied';
                  const cannot = message.state === 'insecure' || message.state === 'unsupported';
                  return (
                    <div key={message.id} className="sahayi-micperm" role="alert">
                      <span className="sahayi-micperm__icon" aria-hidden="true"><Mic size={26} /></span>
                      <strong className="sahayi-micperm__title">{text.micTitle}</strong>
                      {message.state === 'insecure' && <p>{text.micInsecure}</p>}
                      {message.state === 'unsupported' && <p>{text.micUnsupported}</p>}
                      {message.state === 'prompt' && <p>{text.micText}</p>}
                      {blocked && <>
                        <p>{text.micDenied}</p>
                        <ol className="sahayi-micperm__steps">{micSteps(language).map((step) => <li key={step}>{step}</li>)}</ol>
                      </>}
                      {!cannot && (
                        <button type="button" className="sahayi-micperm__allow" onClick={() => allowMic(message.id)} disabled={micBusy}>
                          <Mic size={22} aria-hidden="true" />{micBusy ? text.micAsking : blocked ? text.micTryAgain : text.micAllow}
                        </button>
                      )}
                      <button type="button" className="sahayi-micperm__type" onClick={() => inputRef.current?.focus()}>{text.typeInstead}</button>
                    </div>
                  );
                }
                return (
                  <div key={message.id} className="sahayi-msg sahayi-msg--bot">
                    <p>{message.text}</p>
                    {message.displays.map((display, index) => display.kind === 'contacts' ? (
                      <ul key={index} className="sahayi-contacts">
                        {display.items.map((item) => (
                          <li key={item.id}>
                            <span className="sahayi-avatar">{item.photo ? <img src={item.photo} alt="" /> : initials(item.name)}</span>
                            <span className="sahayi-contacts__who"><strong>{item.name}</strong>{(item.note || item.house) && <small>{item.note || item.house}</small>}</span>
                            <button type="button" className="sahayi-pill" onClick={() => openLink(`/profile/${item.id}`)} aria-label={`${text.profile}: ${item.name}`}><User size={18} /></button>
                            <button type="button" className="sahayi-pill sahayi-pill--solid" onClick={() => callContact(item.id, item.name)}><Phone size={18} />{text.call}</button>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <ul key={index} className="sahayi-links">
                        {display.items.map((item, i) => (
                          <li key={i}>
                            <button type="button" onClick={() => item.link && openLink(item.link)} disabled={!item.link}>
                              <span><strong>{item.title}</strong>{item.subtitle && <small>{item.subtitle}</small>}</span>
                              {item.link && <ChevronRight size={20} />}
                            </button>
                          </li>
                        ))}
                      </ul>
                    ))}
                    <div className="sahayi-msg__foot">
                      {message.offline && status?.ai.available && <span className="sahayi-tag">{text.offline}</span>}
                      <button type="button" className="sahayi-replay" onClick={() => say(message.text)}><Volume2 size={16} />{text.replay}</button>
                    </div>
                  </div>
                );
              })}

              {busy && <div className="sahayi-working" role="status"><span className="sahayi-dots" aria-hidden="true"><i /><i /><i /></span>{step ? `${step}…` : ''}</div>}
              {listening && <div className="sahayi-msg sahayi-msg--user sahayi-msg--interim">{interim || text.listening}</div>}
              {transcribing && <div className="sahayi-working" role="status"><span className="sahayi-dots" aria-hidden="true"><i /><i /><i /></span>{text.understanding}</div>}

              {confirmAsk && (
                <div className="sahayi-confirm" role="alertdialog" aria-label={confirmAsk.question}>
                  <p>{confirmAsk.question}</p>
                  <div>
                    <button type="button" className="sahayi-confirm__no" onClick={() => answerConfirm(false)}>{text.no}</button>
                    <button type="button" className="sahayi-confirm__yes" onClick={() => answerConfirm(true)} autoFocus>{text.yes}</button>
                  </div>
                </div>
              )}

              {ended && status?.canUse && (
                <button type="button" className="sahayi-restart" onClick={() => { setEnded(false); ensureSession(); }}>{text.newSession}</button>
              )}
            </>}
          </div>

          {!gated && (
            <footer className="sahayi-foot">
              {!messages.length && (
                <div className="sahayi-chips">
                  {text.chips.map((chip, index) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => {
                        if (index === text.chips.length - 1) {
                          setInput(text.callPrompt);
                          inputRef.current?.focus();
                        } else send(chip);
                      }}
                    >{chip}</button>
                  ))}
                </div>
              )}
              <div className="sahayi-controls">
                <button
                  type="button"
                  className="sahayi-icon-btn"
                  aria-pressed={autoSpeak}
                  aria-label={text.readAloud}
                  title={text.readAloud}
                  onClick={() => {
                    const next = !autoSpeak;
                    setAutoSpeak(next);
                    localStorage.setItem(SPEAK_KEY, next ? 'on' : 'off');
                    if (!next) stopTalking();
                  }}
                >{autoSpeak ? <Volume2 size={22} /> : <VolumeX size={22} />}</button>

                <button
                  type="button"
                  className={`sahayi-mic${listening ? ' is-listening' : ''}${speaking ? ' is-speaking' : ''}`}
                  style={{ ['--level' as any]: level }}
                  onClick={speaking && !listening ? stopTalking : startListening}
                  disabled={(busy || transcribing) && !listening}
                  aria-label={listening ? text.stop : speaking ? text.stop : text.speakNow}
                >
                  <span className="sahayi-mic__waves" aria-hidden="true" />
                  {speaking && !listening ? <Square size={26} /> : <Mic size={30} />}
                </button>

                <span className="sahayi-mic__label" aria-hidden="true">{listening ? text.listening : speaking ? text.stop : text.speakNow}</span>
              </div>
              <form
                className="sahayi-compose"
                onSubmit={(event) => { event.preventDefault(); send(input); }}
              >
                <input
                  ref={inputRef}
                  value={input}
                  onChange={(event) => { setInput(event.target.value); followNow(); }}
                  onFocus={followNow}
                  placeholder={text.placeholder}
                  aria-label={text.placeholder}
                  
                  enterKeyHint="send"
                />
                <button type="submit" className="sahayi-send" disabled={!input.trim() || busy} aria-label={text.send}><Send size={20} /></button>
              </form>
            </footer>
          )}
        </section>
      </>}
    </div>,
    document.body,
  );
};

export default Sahayi;
