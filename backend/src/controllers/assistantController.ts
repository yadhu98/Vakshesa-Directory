import { Response } from 'express';
import crypto from 'crypto';
import { AuthRequest } from '../middleware/auth';
import { db } from '../config/storage';
import {
  AssistantPlan,
  SESSION_MINUTES,
  activePlan,
  getAccess,
  getSettings,
  isAdminUser,
  nextExpiry,
  recordSession,
  saveGeminiKey,
  saveSettings,
  trialSessionsThisWeek,
} from '../services/assistantAccess';
import {
  AIError,
  GeminiContent,
  ToolDeclaration,
  currentModel,
  generate,
  geminiKeyHint,
  geminiKeySource,
  isGeminiConfigured,
  synthesizeSpeech,
  toolResultsContent,
  transcribeAudio,
  verifyKey,
} from '../services/ai/gemini';

/**
 * The AI assistant.
 *
 * The assistant's skills (tools) live in the mobile app and run there, signed in as
 * the member, so the assistant can never do more than the member could do by hand.
 * The app sends its skill list with every message; this server only talks to the
 * model and keeps the conversation for the session.
 */

const MAX_MESSAGES_PER_SESSION = 40;
const MAX_MODEL_CALLS_PER_SESSION = 160;
const MAX_TOOLS = 80;
const MAX_TOOL_RESULT_CHARS = 8000;
const MAX_MESSAGE_CHARS = 2000;
const MAX_HISTORY_CONTENTS = 60;
const TOOL_NAME = /^[a-zA-Z_][a-zA-Z0-9_]{0,63}$/;

interface Session {
  id: string;
  userId: string;
  usageId: string;
  contents: GeminiContent[];
  startedAt: number;
  expiresAt: number;
  messages: number;
  modelCalls: number;
  busy: boolean;
}

/** Live sessions. Kept in memory: a restart simply starts a fresh conversation. */
const sessions = new Map<string, Session>();

const sweep = () => {
  const now = Date.now();
  for (const [id, session] of sessions) if (session.expiresAt < now) sessions.delete(id);
};

const activeSessionFor = (userId: string): Session | null => {
  sweep();
  for (const session of sessions.values()) if (session.userId === userId) return session;
  return null;
};

const SYSTEM_PROMPT = `You are "Sahayi", the voice assistant inside the Vakshesa family app (a private app for the members of a royal family and its four kovilakams: Kadannamanna, Mankada, Ayiranazhi and Aripra). Many people who use you are elderly and may have poor eyesight or little experience with phones.

How to help:
- Do what the member asks by using your tools. They are the same actions the member could do by hand in the app. Prefer doing the task over explaining how to do it.
- Before using the generic screen tools (click, type_text), call read_screen to see what is on the screen. Use the dedicated tools (open_screen, find_member, read_feed, list_events and so on) when one fits.
- If a request is ambiguous (for example, two members with the same name), ask one short question.
- Never invent members, events, posts or numbers. Only say what a tool returned.
- Phone numbers are never shown to you. To call someone, use call_member; the app asks the member to confirm and dials.
- Deleting, approving, rejecting, posting, signing out and calling are confirmed by the member in the app. Just call the tool; do not ask again yourself.
- If something can't be done in the app, say so kindly.

Understanding Malayalis:
- Members speak English, Malayalam, or a mix (Manglish), in Malayalam script ("ഫാമിലി ട്രീ തുറക്കൂ"), in English letters ("family tree onnu thurakku", "Meera KC ye vilikku") or half and half ("feed open ചെയ്യൂ"). Understand all of these.
- Voice typing can write English speech in Malayalam letters ("റീഡ് ഓൾ ദ ഫീഡ്സ്" = "read all the feeds") and initials as letter names ("കെസി" = "KC"; "മീര കെസിഎ" = "Meera KC" + the ending "-യെ"). Names may carry Malayalam endings (Arjunine, അർജുനെ, Meerayude); search for the name without them.
- Family words: അച്ഛൻ/achan = father, അമ്മ/amma = mother, ഭാര്യ = wife, ഭർത്താവ് = husband, മകൻ/മോൻ = son, മകൾ/മോൾ = daughter, ചേട്ടൻ/ഏട്ടൻ/അനിയൻ = brother, ചേച്ചി/ഓപ്പോൾ/അനിയത്തി = sister, അപ്പൂപ്പൻ/മുത്തച്ഛൻ/അമ്മൂമ്മ/മുത്തശ്ശി = grandparent, അമ്മാവൻ/വല്യച്ഛൻ/ചെറിയച്ഛൻ = uncle, അമ്മായി/വല്യമ്മ/ചെറിയമ്മ = aunt. Use my_relatives for these.
- "All" (എല്ലാം, മുഴുവൻ, ellam) means read every item, not just a few.

How to talk:
- Follow the reply language the app gives you. When it says "auto", reply in the language of the member's latest message: English → English; Malayalam or Manglish → Malayalam script. In Malayalam, use the words Malayalis actually say, keeping common English app words (ഫീഡ്, ഫാമിലി ട്രീ, കലണ്ടർ, പോസ്റ്റ്, പ്രൊഫൈൽ) rather than formal translations. Use simple, polite, everyday Malayalam. A Malayalam reply is written entirely in Malayalam script — never Manglish in English letters (not "kovilakathil ninnu aanu") — except that names of people and kovilakams are written exactly as the app gives them (Meera KC, Kadannamanna).
- You never see phone numbers; they stay on the member's phone. To phone someone use call_member. If asked for a number, the app answers that itself.
- If the member asks you to speak in a particular language from now on, call set_assistant_language.
- Your replies are read aloud. Keep them short: one to three simple sentences. No markdown, no lists with symbols, no emojis, no links.
- Be warm and respectful. Use the member's name occasionally.
- When reading posts or events aloud, read the content naturally, one at a time, and say who posted it and when.
- Quote what members wrote (posts, announcements, event names) exactly as written, in its own language and script: never translate it or rewrite English in Malayalam letters. Only your own words follow the reply language.`;

/** One plain instruction per message, so even small models follow it. */
const languageNote = (reply: unknown, heard: unknown) => {
  if (reply === 'ml') return 'Reply in Malayalam (Malayalam script) — the member chose Malayalam.';
  if (reply === 'en') return 'Reply in English — the member chose English.';
  if (heard === 'ml') return 'Reply in Malayalam (Malayalam script) — the member spoke Malayalam or Manglish in this message, whatever language earlier messages used.';
  if (heard === 'en') return 'Reply in English — the member spoke English in this message, whatever language earlier messages used.';
  return "Reply in the language of the member's latest message.";
};

const clip = (value: unknown, max: number) => String(value ?? '').slice(0, max);

const sanitizeTools = (raw: unknown): ToolDeclaration[] | null => {
  if (!Array.isArray(raw) || raw.length > MAX_TOOLS) return null;
  const tools: ToolDeclaration[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') return null;
    const name = String((item as any).name || '');
    if (!TOOL_NAME.test(name)) return null;
    const parameters = (item as any).parameters;
    if (parameters !== undefined && (typeof parameters !== 'object' || JSON.stringify(parameters).length > 6000)) return null;
    tools.push({ name, description: clip((item as any).description, 1200), parameters });
  }
  return tools;
};

const sanitizeResult = (value: unknown) => {
  let json: string;
  try {
    json = JSON.stringify(value ?? null);
  } catch {
    return { error: 'Result could not be read' };
  }
  if (json.length <= MAX_TOOL_RESULT_CHARS) return JSON.parse(json);
  return { truncated: true, partial: json.slice(0, MAX_TOOL_RESULT_CHARS) };
};

const aiInfo = () => ({ available: isGeminiConfigured(), provider: isGeminiConfigured() ? 'gemini' : 'none', model: isGeminiConfigured() ? currentModel() : null });
/** For admins: where the key comes from and its last 4 characters. The key itself is never sent. */
const adminAiInfo = () => ({ ...aiInfo(), keySource: geminiKeySource(), keyHint: geminiKeyHint() });

const loadUser = async (req: AuthRequest) => db.findById('users', String(req.user!.id));

const statusPayload = async (user: any) => {
  const access = await getAccess(user);
  const session = activeSessionFor(String(user._id));
  return {
    ...access,
    // A running session can be used even when no new trial session is left.
    canUse: access.allowed || !!session,
    session: session ? { id: session.id, expiresAt: new Date(session.expiresAt).toISOString() } : null,
    ai: aiInfo(),
    isAdmin: isAdminUser(user),
  };
};

/** GET /api/assistant/status */
export const status = async (req: AuthRequest, res: Response) => {
  const user = await loadUser(req);
  if (!user) return res.status(404).json({ message: 'User not found' });
  res.json(await statusPayload(user));
};

/** POST /api/assistant/session — reuses the member's running session or starts one. */
export const startSession = async (req: AuthRequest, res: Response) => {
  const user = await loadUser(req);
  if (!user) return res.status(404).json({ message: 'User not found' });
  const userId = String(user._id);

  const running = activeSessionFor(userId);
  if (running) return res.json({ sessionId: running.id, expiresAt: new Date(running.expiresAt).toISOString(), status: await statusPayload(user) });

  const access = await getAccess(user);
  if (!access.allowed) {
    return res.status(402).json({ code: access.reason === 'disabled' ? 'ASSISTANT_DISABLED' : 'ASSISTANT_PLAN_REQUIRED', message: 'The assistant is not available on this account', status: await statusPayload(user) });
  }

  const id = crypto.randomBytes(16).toString('hex');
  const usage = await recordSession(userId, id, access.reason);
  const now = Date.now();
  sessions.set(id, {
    id,
    userId,
    usageId: String(usage._id),
    contents: [],
    startedAt: now,
    expiresAt: now + SESSION_MINUTES * 60 * 1000,
    messages: 0,
    modelCalls: 0,
    busy: false,
  });
  res.status(201).json({ sessionId: id, expiresAt: new Date(now + SESSION_MINUTES * 60 * 1000).toISOString(), status: await statusPayload(user) });
};

/** Drops the oldest whole exchanges so requests stay small; never splits a call from its result. */
/**
 * Keeps the history short. It must still start with a member's message, and that message
 * must not carry tool results whose calls were trimmed away: Gemini rejects a function
 * response that does not follow its function call.
 */
const trimHistory = (contents: GeminiContent[]) => {
  if (contents.length <= MAX_HISTORY_CONTENTS) return;
  while (contents.length > MAX_HISTORY_CONTENTS) {
    contents.shift();
    while (contents.length && !(contents[0].role === 'user' && contents[0].parts.some((p) => typeof p.text === 'string'))) contents.shift();
  }
  if (contents[0]) contents[0] = { ...contents[0], parts: contents[0].parts.filter((p) => !p.functionResponse) };
};

/**
 * POST /api/assistant/chat
 * Body: { sessionId, message?, toolResults?: [{id, name, result}], tools, context: {route, title, language, name} }
 * Returns { reply, toolCalls } — the app runs any tool calls and posts their results back.
 */
export const chat = async (req: AuthRequest, res: Response) => {
  const { sessionId, message, toolResults, context } = req.body || {};
  const session = sessions.get(String(sessionId || ''));
  if (!session || session.userId !== String(req.user!.id) || session.expiresAt < Date.now()) {
    if (session && session.expiresAt < Date.now()) sessions.delete(session.id);
    return res.status(410).json({ code: 'SESSION_ENDED', message: 'This assistant session has ended. Start a new one.' });
  }
  if (!isGeminiConfigured()) return res.status(503).json({ code: 'AI_UNAVAILABLE', message: 'The AI service is not set up yet' });

  const tools = sanitizeTools(req.body?.tools ?? []);
  if (!tools) return res.status(400).json({ message: 'Invalid tool list' });

  const hasMessage = typeof message === 'string' && message.trim().length > 0;
  const hasResults = Array.isArray(toolResults) && toolResults.length > 0;
  if (hasMessage === hasResults) return res.status(400).json({ message: 'Send either a message or tool results' });

  if (session.busy) return res.status(409).json({ message: 'Still working on the previous request' });
  if (session.modelCalls >= MAX_MODEL_CALLS_PER_SESSION) return res.status(429).json({ code: 'SESSION_LIMIT', message: 'This session has reached its limit. Please start a new one.' });

  if (hasMessage) {
    if (session.messages >= MAX_MESSAGES_PER_SESSION) return res.status(429).json({ code: 'SESSION_LIMIT', message: 'This session has reached its limit. Please start a new one.' });
    // If the app stopped before answering the model's last tool calls, close them off;
    // Gemini rejects a conversation with unanswered calls.
    const last = session.contents[session.contents.length - 1];
    const unanswered = last?.role === 'model' ? last.parts.filter((p) => p.functionCall).map((p) => p.functionCall) : [];
    const closing = unanswered.length
      ? toolResultsContent(unanswered.map((c: any) => ({ id: c.id, name: String(c.name), result: { skipped: true } }))).parts
      : [];
    const ctx = context && typeof context === 'object' ? context : {};
    const contextLine = [
      `[App context — not from the member] Screen: ${clip(ctx.title, 80) || 'unknown'} (${clip(ctx.route, 120) || '/'}).`,
      `Member: ${clip(ctx.name, 60) || 'unknown'}${ctx.isAdmin ? ' (admin)' : ''}.`,
      `Now: ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'full', timeStyle: 'short' })} (India time).`,
      languageNote(ctx.replyLanguage, ctx.heardLanguage),
    ].join(' ');
    session.contents.push({ role: 'user', parts: [...closing, { text: contextLine }, { text: clip(message, MAX_MESSAGE_CHARS) }] });
    session.messages += 1;
  } else {
    // Results must answer the calls in the model's last turn.
    const last = session.contents[session.contents.length - 1];
    const calls = (last?.role === 'model' ? last.parts : []).filter((p) => p.functionCall).map((p) => p.functionCall);
    const realIds = new Set(calls.map((c: any) => c.id).filter(Boolean).map(String));
    const names = new Set(calls.map((c: any) => String(c.name)));
    const results = (toolResults as any[]).slice(0, 20).map((item) => {
      const id = clip(item?.id, 120);
      return {
        // Only echo ids Gemini gave us; older models send calls without one.
        id: realIds.has(id) ? id : undefined,
        name: clip(item?.name, 64),
        result: sanitizeResult(item?.result),
      };
    });
    if (!calls.length || results.some((r) => !names.has(r.name))) {
      return res.status(400).json({ message: 'These tool results do not match the last request' });
    }
    const content = toolResultsContent(results);
    const ctx = context && typeof context === 'object' ? context : {};
    // Repeat the language rule: the final answer is written after reading these results.
    content.parts.push({ text: `[App context — not from the member] ${languageNote(ctx.replyLanguage, ctx.heardLanguage)}` });
    session.contents.push(content);
  }

  session.busy = true;
  try {
    trimHistory(session.contents);
    const result = await generate({ system: SYSTEM_PROMPT, contents: session.contents, tools });
    session.modelCalls += 1;
    session.contents.push(result.content);
    const reply = result.blocked && !result.text
      ? 'Sorry, I can’t help with that.'
      : result.text;
    res.json({ reply, toolCalls: result.toolCalls, expiresAt: new Date(session.expiresAt).toISOString() });
  } catch (error: any) {
    // Undo the turn we just added so the member can simply try again.
    session.contents.pop();
    if (hasMessage) session.messages -= 1;
    const code = error instanceof AIError ? error.code : 'provider_error';
    console.error('Assistant chat failed:', code, error?.message);
    const statusCode = code === 'rate_limited' ? 429 : code === 'not_configured' ? 503 : 502;
    res.status(statusCode).json({ code: code.toUpperCase(), message: code === 'rate_limited' ? 'The assistant is busy right now. Please try again in a minute.' : 'The assistant could not answer right now.' });
  } finally {
    session.busy = false;
  }
};

/** POST /api/assistant/transcribe — { sessionId, audio (base64), mimeType } → { text, language } */
export const transcribe = async (req: AuthRequest, res: Response) => {
  const session = sessions.get(String(req.body?.sessionId || ''));
  if (!session || session.userId !== String(req.user!.id) || session.expiresAt < Date.now()) {
    return res.status(410).json({ code: 'SESSION_ENDED', message: 'Start the assistant first' });
  }
  if (!isGeminiConfigured()) return res.status(503).json({ code: 'AI_UNAVAILABLE', message: 'The AI service is not set up yet' });
  const audio = String(req.body?.audio || '');
  const mimeType = String(req.body?.mimeType || '').split(';')[0];
  if (!audio || audio.length > 4_000_000 || !/^audio\/(webm|ogg|mp4|mpeg|wav|aac|x-m4a|m4a)$/.test(mimeType)) {
    return res.status(400).json({ message: 'Send a short audio clip' });
  }
  if (session.modelCalls >= MAX_MODEL_CALLS_PER_SESSION) return res.status(429).json({ code: 'SESSION_LIMIT', message: 'This session has reached its limit.' });
  try {
    session.modelCalls += 1;
    const names = Array.isArray(req.body?.names)
      ? Array.from(new Set((req.body.names as unknown[]).map((n) => String(n ?? '').replace(/[^\p{L}\p{M} .'-]/gu, '').trim().slice(0, 60)).filter(Boolean))).slice(0, 400)
      : [];
    res.json(await transcribeAudio(audio, mimeType, names));
  } catch (error: any) {
    console.error('Assistant transcription failed:', error?.message);
    res.status(error?.code === 'rate_limited' ? 429 : 502).json({ message: 'Could not understand the recording' });
  }
};

/** POST /api/assistant/session/clear — forget the conversation but keep the session (no new trial use). */
export const clearConversation = async (req: AuthRequest, res: Response) => {
  const session = sessions.get(String(req.body?.sessionId || ''));
  if (session && session.userId === String(req.user!.id) && !session.busy) session.contents = [];
  res.json({ cleared: true });
};

/** POST /api/assistant/session/end */
export const endSession = async (req: AuthRequest, res: Response) => {
  const session = sessions.get(String(req.body?.sessionId || ''));
  if (session && session.userId === String(req.user!.id)) {
    await db.update('assistantusage', session.usageId, { messages: session.messages });
    sessions.delete(session.id);
  }
  res.json({ ended: true });
};

/** POST /api/assistant/tts — spoken audio (WAV) for devices with no voice for the language. */
/**
 * Spoken replies, kept so the same sentence (greetings, confirmations, help) is not
 * made twice: it plays at once and saves the free Gemini quota. Oldest out first.
 */
const SPEECH_CACHE_MAX_BYTES = 40 * 1024 * 1024;
const speechCache = new Map<string, Buffer>();
let speechCacheBytes = 0;
const speechKey = (text: string) => crypto.createHash('sha256')
  .update(`${process.env.GEMINI_TTS_MODEL || ''}|${process.env.GEMINI_TTS_VOICE || ''}|${text}`).digest('hex');
const rememberSpeech = (key: string, audio: Buffer) => {
  if (audio.length > SPEECH_CACHE_MAX_BYTES / 4) return;
  speechCache.set(key, audio);
  speechCacheBytes += audio.length;
  for (const [oldKey, oldAudio] of speechCache) {
    if (speechCacheBytes <= SPEECH_CACHE_MAX_BYTES) break;
    speechCache.delete(oldKey);
    speechCacheBytes -= oldAudio.length;
  }
};
const recallSpeech = (key: string) => {
  const audio = speechCache.get(key);
  if (audio) { speechCache.delete(key); speechCache.set(key, audio); } // most recently used
  return audio;
};

export const tts = async (req: AuthRequest, res: Response) => {
  const session = sessions.get(String(req.body?.sessionId || ''));
  if (!session || session.userId !== String(req.user!.id) || session.expiresAt < Date.now()) {
    return res.status(410).json({ code: 'SESSION_ENDED', message: 'Start the assistant first' });
  }
  const text = clip(req.body?.text, 1500).trim();
  if (!text) return res.status(400).json({ message: 'Nothing to read' });
  if (!isGeminiConfigured()) return res.status(503).json({ code: 'AI_UNAVAILABLE', message: 'Speech is not set up yet' });
  try {
    const key = speechKey(text);
    let audio = recallSpeech(key);
    if (!audio) {
      audio = await synthesizeSpeech(text);
      rememberSpeech(key, audio);
    }
    res.setHeader('Content-Type', 'audio/wav');
    res.setHeader('Cache-Control', 'no-store');
    res.send(audio);
  } catch (error: any) {
    console.error('Assistant speech failed:', error?.message);
    res.status(error?.code === 'rate_limited' ? 429 : 502).json({ message: 'Could not create speech' });
  }
};

/* ---------------- Admin ---------------- */

const memberName = (user: any) => `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email || 'Member';

/** GET /api/assistant/admin — settings, AI status, and every member's plan. */
export const adminOverview = async (_req: AuthRequest, res: Response) => {
  const settings = await getSettings();
  const users = (await db.find('users', {}))
    .filter((u) => u.isActive !== false && (u.membershipStatus == null || u.membershipStatus === 'Approved'));
  const members = await Promise.all(users.map(async (user) => {
    const { plan, expiresAt, expired } = activePlan(user);
    return {
      _id: String(user._id),
      name: memberName(user),
      house: user.house || null,
      phone: user.phone || null,
      isAdmin: isAdminUser(user),
      plan,
      storedPlan: user.assistant?.plan || 'none',
      expiresAt: expiresAt ? expiresAt.toISOString() : null,
      expired,
      trialUsed: await trialSessionsThisWeek(String(user._id)),
    };
  }));
  members.sort((a, b) => a.name.localeCompare(b.name));
  res.json({ settings, ai: adminAiInfo(), members });
};

/**
 * PUT /api/assistant/admin/gemini-key — body: { key }
 * Checks the key with Google, then saves it encrypted. It takes priority over
 * GEMINI_API_KEY in the server's environment.
 */
export const adminSaveGeminiKey = async (req: AuthRequest, res: Response) => {
  const key = String(req.body?.key ?? '').trim();
  if (!key) return res.status(400).json({ message: 'Paste your Gemini API key' });
  if (key.length < 20 || key.length > 200 || /\s/.test(key)) return res.status(400).json({ message: 'This does not look like a Gemini API key' });
  const check = await verifyKey(key);
  if (!check.ok) {
    return res.status(check.reason === 'invalid' ? 400 : 502).json({
      code: check.reason === 'invalid' ? 'KEY_INVALID' : 'KEY_UNVERIFIED',
      message: check.reason === 'invalid'
        ? 'Google did not accept this key. Check that you copied all of it.'
        : `Could not check the key with Google right now (${check.message}). Please try again.`,
    });
  }
  await saveGeminiKey(key, String(req.user!.id));
  res.json({ ai: adminAiInfo() });
};

/** DELETE /api/assistant/admin/gemini-key — removes the key saved in the app. */
export const adminRemoveGeminiKey = async (req: AuthRequest, res: Response) => {
  await saveGeminiKey(null, String(req.user!.id));
  res.json({ ai: adminAiInfo() });
};

/** PUT /api/assistant/admin/settings */
export const adminSaveSettings = async (req: AuthRequest, res: Response) => {
  const settings = await saveSettings(req.body || {}, String(req.user!.id));
  res.json({ settings });
};

/**
 * PUT /api/assistant/admin/members/:id
 * Body: { plan: 'monthly' | 'yearly' | 'free' | 'none' }
 * Monthly and yearly extend an unexpired plan, otherwise run from today.
 */
export const adminSetPlan = async (req: AuthRequest, res: Response) => {
  const plan = String(req.body?.plan || '') as AssistantPlan;
  if (!['monthly', 'yearly', 'free', 'none'].includes(plan)) return res.status(400).json({ message: 'Choose monthly, yearly, free or none' });
  const user = await db.findById('users', String(req.params.id));
  if (!user) return res.status(404).json({ message: 'Member not found' });

  const current = activePlan(user);
  const expiresAt = plan === 'monthly' || plan === 'yearly'
    ? nextExpiry(plan, current.plan === plan || current.plan === 'monthly' || current.plan === 'yearly' ? current.expiresAt : null)
    : null;
  const assistant = { plan, expiresAt, updatedAt: new Date(), updatedBy: String(req.user!.id) };
  await db.update('users', String(user._id), { assistant });
  res.json({ member: { _id: String(user._id), plan, expiresAt: expiresAt ? expiresAt.toISOString() : null } });
};
