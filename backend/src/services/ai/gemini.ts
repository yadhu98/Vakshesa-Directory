/**
 * Google Gemini over REST (generateContent), used by the assistant.
 *
 * - The free tier needs only GEMINI_API_KEY from Google AI Studio.
 * - Model turns are kept exactly as returned (including thoughtSignature on function
 *   calls), because Gemini requires them to be sent back unchanged on the next request.
 * - If the configured model is not found, the newest available "flash" model is used.
 */

const API = 'https://generativelanguage.googleapis.com/v1beta';
const DEFAULT_MODEL = 'gemini-3.8-flash';
const DEFAULT_TTS_MODEL = 'gemini-3.8-flash-tts';
const REQUEST_TIMEOUT_MS = 45_000;
/** Per attempt when a lighter model can still be tried, so a member never waits too long. */
const ATTEMPT_TIMEOUT_MS = 22_000;
/** After the main model is overloaded, use the lighter one for this long before trying it again. */
const BUSY_PAUSE_MS = 3 * 60_000;

export type GeminiPart = Record<string, any>;
export interface GeminiContent { role: 'user' | 'model'; parts: GeminiPart[] }

export interface ToolDeclaration {
  name: string;
  description: string;
  parameters?: Record<string, any>;
}

export interface ToolCall { id: string; name: string; args: Record<string, any> }

export interface GenerateResult {
  /** The model turn to append to the conversation, unchanged. */
  content: GeminiContent;
  text: string;
  toolCalls: ToolCall[];
  blocked: boolean;
}

export class AIError extends Error {
  constructor(public code: 'not_configured' | 'rate_limited' | 'provider_error' | 'timeout', message: string, public status?: number) {
    super(message);
  }
}

/** A key an admin saved in the app; it takes priority over GEMINI_API_KEY. */
let appKey = '';
const envKey = () => (process.env.GEMINI_API_KEY || '').trim();
const apiKey = () => appKey || envKey();
export const isGeminiConfigured = () => apiKey().length > 0;
export const geminiKeySource = (): 'app' | 'env' | 'none' => (appKey ? 'app' : envKey() ? 'env' : 'none');
/** The last 4 characters, so admins can tell keys apart. The key itself never leaves the server. */
export const geminiKeyHint = () => (apiKey() ? apiKey().slice(-4) : null);

let resolvedModel: string | null = null;
let fallbackModel: string | null | undefined;

/** Uses the key saved in the app ('' to fall back to GEMINI_API_KEY). */
export const setAppKey = (key: string) => {
  const next = key.trim();
  if (next === appKey) return;
  appKey = next;
  // Which models exist depends on the key.
  resolvedModel = null;
  fallbackModel = undefined;
};
export const currentModel = () => resolvedModel || (process.env.GEMINI_MODEL || '').trim() || DEFAULT_MODEL;

const call = async (path: string, init: RequestInit = {}, timeoutMs = REQUEST_TIMEOUT_MS): Promise<any> => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(`${API}${path}`, {
      ...init,
      signal: controller.signal,
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey(), ...(init.headers || {}) },
    });
    const body: any = await response.json().catch(() => ({}));
    if (!response.ok) {
      const message = body?.error?.message || `Gemini request failed (${response.status})`;
      if (response.status === 429) throw new AIError('rate_limited', message, 429);
      throw new AIError('provider_error', message, response.status);
    }
    return body;
  } catch (error: any) {
    if (error instanceof AIError) throw error;
    if (error?.name === 'AbortError') throw new AIError('timeout', 'The AI service took too long to answer');
    throw new AIError('provider_error', error?.message || 'Could not reach the AI service');
  } finally {
    clearTimeout(timer);
  }
};

/**
 * Checks a key with Google before it is saved: listing models costs nothing and fails
 * for a wrong, revoked or restricted key.
 */
export const verifyKey = async (key: string): Promise<{ ok: true } | { ok: false; reason: 'invalid' | 'unreachable'; message: string }> => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);
  try {
    const response = await fetch(`${API}/models?pageSize=1`, { headers: { 'x-goog-api-key': key.trim() }, signal: controller.signal });
    if (response.ok) return { ok: true };
    const body: any = await response.json().catch(() => ({}));
    if ([400, 401, 403].includes(response.status)) return { ok: false, reason: 'invalid', message: body?.error?.message || 'Google did not accept this key' };
    return { ok: false, reason: 'unreachable', message: body?.error?.message || `Google answered ${response.status}` };
  } catch (error: any) {
    return { ok: false, reason: 'unreachable', message: error?.name === 'AbortError' ? 'Google took too long to answer' : 'Could not reach Google' };
  } finally {
    clearTimeout(timer);
  }
};

/**
 * Newest chat-capable "flash" model on this key, used when the configured one is missing;
 * with lite, the newest "flash-lite" model, used when the main one is overloaded.
 */
const discoverModel = async (lite = false): Promise<string | null> => {
  const body = await call('/models?pageSize=200', { method: 'GET' });
  const candidates = (body.models || [])
    .filter((m: any) => (m.supportedGenerationMethods || []).includes('generateContent'))
    .map((m: any) => String(m.name || '').replace(/^models\//, ''))
    .filter((name: string) => /flash/.test(name) && !/(tts|image|live|audio|embed|transcribe|thinking-exp)/.test(name))
    .filter((name: string) => (lite ? /lite/.test(name) : !/lite/.test(name)));
  const version = (name: string) => {
    const match = name.match(/gemini-(\d+(?:\.\d+)?)/);
    return match ? parseFloat(match[1]) : 0;
  };
  candidates.sort((a: string, b: string) => version(b) - version(a) || Number(/preview|exp/.test(a)) - Number(/preview|exp/.test(b)));
  return candidates[0] || null;
};

const SCHEMA_KEYS = new Set(['type', 'description', 'properties', 'required', 'items', 'enum', 'minimum', 'maximum', 'nullable', 'format']);

/** Keeps only the JSON Schema keywords Gemini's function parameters accept. */
const cleanSchema = (schema: any): any => {
  if (!schema || typeof schema !== 'object') return schema;
  const out: any = {};
  for (const [key, value] of Object.entries(schema)) {
    if (!SCHEMA_KEYS.has(key)) continue;
    if (key === 'properties' && value && typeof value === 'object') {
      out.properties = Object.fromEntries(Object.entries(value as any).map(([k, v]) => [k, cleanSchema(v)]));
    } else if (key === 'items') {
      out.items = cleanSchema(value);
    } else {
      out[key] = value;
    }
  }
  return out;
};

let mainBusyUntil = 0;

/** The lighter model to use when the main one is busy: GEMINI_FALLBACK_MODEL, or the newest flash-lite. */
const lighterModel = async (): Promise<string | null> => {
  const configured = (process.env.GEMINI_FALLBACK_MODEL || '').trim();
  if (configured) return configured;
  if (fallbackModel === undefined) fallbackModel = await discoverModel(true).catch(() => null);
  return fallbackModel;
};

/** Overloaded, rate-limited or slow: worth trying the lighter model. */
const isBusy = (error: unknown) => error instanceof AIError
  && (error.code === 'timeout' || error.code === 'rate_limited' || [500, 503, 504].includes(error.status || 0));

/**
 * Runs a request on the main model, and on the lighter model when the main one is
 * overloaded, rate-limited or too slow. Free-tier requests are the first to be turned
 * away when Google is busy ("This model is currently experiencing high demand").
 */
const runModel = async (body: any): Promise<any> => {
  const send = (model: string, timeoutMs: number) => call(`/models/${encodeURIComponent(model)}:generateContent`, {
    method: 'POST',
    body: JSON.stringify(body),
  }, timeoutMs);

  const lighter = await lighterModel();
  if (lighter && Date.now() < mainBusyUntil) {
    try {
      return await send(lighter, ATTEMPT_TIMEOUT_MS);
    } catch (error) {
      if (!isBusy(error)) throw error;
      mainBusyUntil = 0; // both busy: try the main model below
    }
  }

  try {
    return await send(currentModel(), lighter ? ATTEMPT_TIMEOUT_MS : REQUEST_TIMEOUT_MS);
  } catch (error) {
    if (error instanceof AIError && error.status === 404) {
      const found = await discoverModel();
      if (!found) throw error;
      console.warn(`⚠️  Gemini model "${currentModel()}" not found; using "${found}". Set GEMINI_MODEL to choose one.`);
      resolvedModel = found;
      return send(found, REQUEST_TIMEOUT_MS);
    }
    if (!lighter || lighter === currentModel() || !isBusy(error)) throw error;
    console.warn(`⚠️  Gemini "${currentModel()}" is busy (${(error as AIError).message}); using "${lighter}" for a few minutes.`);
    mainBusyUntil = Date.now() + BUSY_PAUSE_MS;
    return send(lighter, ATTEMPT_TIMEOUT_MS);
  }
};

export const generate = async (params: {
  system: string;
  contents: GeminiContent[];
  tools: ToolDeclaration[];
}): Promise<GenerateResult> => {
  if (!isGeminiConfigured()) throw new AIError('not_configured', 'GEMINI_API_KEY is not set');

  const body: any = {
    systemInstruction: { parts: [{ text: params.system }] },
    contents: params.contents,
    generationConfig: { maxOutputTokens: 2048 },
  };
  if (params.tools.length) {
    body.tools = [{
      functionDeclarations: params.tools.map((tool) => ({
        name: tool.name,
        description: tool.description,
        ...(tool.parameters && Object.keys(tool.parameters.properties || {}).length
          ? { parameters: cleanSchema(tool.parameters) }
          : {}),
      })),
    }];
    body.toolConfig = { functionCallingConfig: { mode: 'AUTO' } };
  }

  const data = await runModel(body);

  const candidate = data?.candidates?.[0];
  const parts: GeminiPart[] = candidate?.content?.parts || [];
  const blocked = !candidate || ['SAFETY', 'PROHIBITED_CONTENT', 'BLOCKLIST', 'SPII'].includes(candidate?.finishReason);
  const text = parts
    .filter((part) => typeof part.text === 'string' && !part.thought)
    .map((part) => part.text)
    .join('')
    .trim();
  const toolCalls: ToolCall[] = parts
    .filter((part) => part.functionCall)
    .map((part, index) => ({
      id: String(part.functionCall.id || `call_${Date.now()}_${index}`),
      name: String(part.functionCall.name),
      args: part.functionCall.args || {},
    }));

  return { content: { role: 'model', parts: parts.length ? parts : [{ text: text || '' }] }, text, toolCalls, blocked };
};

/** The user turn that answers the model's function calls. */
export const toolResultsContent = (results: Array<{ id?: string; name: string; result: unknown }>): GeminiContent => ({
  role: 'user',
  parts: results.map((item) => ({
    functionResponse: {
      ...(item.id ? { id: item.id } : {}),
      name: item.name,
      response: { result: item.result },
    },
  })),
});

/** 16-bit mono PCM to a playable WAV file. */
const pcmToWav = (pcm: Buffer, sampleRate: number): Buffer => {
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
};

/**
 * Speech for phones without a Malayalam voice. Returns a WAV file.
 * The voice reads the text as written; the language comes from the text itself.
 */
export const synthesizeSpeech = async (text: string): Promise<Buffer> => {
  if (!isGeminiConfigured()) throw new AIError('not_configured', 'GEMINI_API_KEY is not set');
  const model = (process.env.GEMINI_TTS_MODEL || '').trim() || DEFAULT_TTS_MODEL;
  const data = await call(`/models/${encodeURIComponent(model)}:generateContent`, {
    method: 'POST',
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: `Read this aloud slowly and warmly, for an elderly listener:\n\n${text}` }] }],
      generationConfig: {
        responseModalities: ['AUDIO'],
        speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: process.env.GEMINI_TTS_VOICE || 'Kore' } } },
      },
    }),
  });
  const inline = (data?.candidates?.[0]?.content?.parts || []).find((part: any) => part.inlineData?.data)?.inlineData;
  if (!inline) throw new AIError('provider_error', 'No audio returned');
  const rate = Number(String(inline.mimeType || '').match(/rate=(\d+)/)?.[1]) || 24000;
  return pcmToWav(Buffer.from(inline.data, 'base64'), rate);
};

/**
 * Speech to text for mixed Malayalam and English. Gemini hears both languages in one
 * sentence, which the phone's own voice typing cannot.
 */
export const transcribeAudio = async (audioBase64: string, mimeType: string, names: string[] = []): Promise<{ text: string; language: 'en' | 'ml' }> => {
  if (!isGeminiConfigured()) throw new AIError('not_configured', 'GEMINI_API_KEY is not set');
  const instruction = [
    'Transcribe what this person says, exactly, for a family app assistant. It is a short spoken request to the app.',
    'They may speak English, Malayalam, or a mix of both (Manglish), often with an Indian accent.',
    'Write English words in English letters and Malayalam words in Malayalam script, e.g. "Meera KC-യെ വിളിക്കൂ", "family tree തുറക്കൂ", "ഹരീഷിന്റെ നമ്പർ തരുമോ".',
    'Common Malayalam words in these requests: വിളിക്കൂ/വിളിക്ക് (vilikku, call), തുറക്കൂ (thurakku, open), കാണിക്കൂ (kaanikku, show), വായിക്കൂ (vaayikku, read), പറയൂ (parayu, tell), നമ്പർ തരുമോ (number tharumo), ഏത് (ethu, which), എത്ര (ethra, how many), എന്താണ് (enthaanu, what), ഉണ്ടോ (undo, is there), ഇന്ന് (today), നാളെ (tomorrow), പരിപാടി (event), വീട്/കോവിലകം (house).',
    'Never turn a Malayalam word into an English word that merely sounds alike: "…ye vilikku" is "…-യെ വിളിക്കൂ" (call …), never "barbecue".',
    'Write people’s names and initials as they are usually spelled in English when they sound English or are initials (for example "Meera KC").',
    ...(names.length ? [`Family members who may be mentioned (use these spellings when you hear them): ${names.join(', ')}.`] : []),
    'Reply with JSON only: {"text": "...", "language": "en" or "ml"}. language is "ml" if the sentence is mainly Malayalam or Manglish, otherwise "en".',
    'If nothing was said, return {"text": "", "language": "en"}.',
  ].join(' ');
  const body = {
    contents: [{ role: 'user', parts: [{ inlineData: { mimeType, data: audioBase64 } }, { text: instruction }] }],
    generationConfig: { responseMimeType: 'application/json', maxOutputTokens: 512 },
  };
  const data = await runModel(body);
  const raw = (data?.candidates?.[0]?.content?.parts || []).filter((p: any) => typeof p.text === 'string' && !p.thought).map((p: any) => p.text).join('').trim();
  try {
    const parsed = JSON.parse(raw.replace(/^```(?:json)?|```$/g, '').trim());
    return { text: String(parsed.text || '').trim(), language: parsed.language === 'ml' ? 'ml' : 'en' };
  } catch {
    return { text: raw, language: /[ഀ-ൿ]/.test(raw) ? 'ml' : 'en' };
  }
};
