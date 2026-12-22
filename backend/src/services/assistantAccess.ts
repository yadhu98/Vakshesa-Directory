import { db } from '../config/storage';
import { setAppKey } from './ai/gemini';
import { open, seal } from '../utils/secretBox';

/**
 * Who may use the AI assistant, and the weekly free trial.
 *
 * Access order: admins always; everyone when "free for all" is on; members on an
 * active monthly/yearly plan or a complimentary ("free") plan; otherwise a limited
 * number of trial sessions per week (Monday 00:00 India time to the next Monday).
 */

export type AssistantPlan = 'none' | 'monthly' | 'yearly' | 'free';
export type AccessReason = 'admin' | 'free_for_all' | 'complimentary' | 'subscribed' | 'trial' | 'trial_used_up' | 'disabled';

export interface AssistantSettingsValue {
  enabled: boolean;
  freeForAll: boolean;
  trialPerWeek: number;
  priceMonthly: number;
  priceYearly: number;
}

export const DEFAULT_SETTINGS: AssistantSettingsValue = {
  enabled: true,
  freeForAll: false,
  trialPerWeek: 2,
  priceMonthly: 50,
  priceYearly: 500,
};

/** How long one assistant session lasts once started. */
export const SESSION_MINUTES = 30;

const SETTINGS = 'assistantsettings';
const USAGE = 'assistantusage';
const IST_OFFSET_MS = (5 * 60 + 30) * 60 * 1000;

export const getSettings = async (): Promise<AssistantSettingsValue> => {
  const doc = await db.findOne(SETTINGS, { key: 'global' });
  // Keeps every server instance on the key admins last saved in the app.
  setAppKey(open(doc?.geminiKey) || '');
  return {
    enabled: doc?.enabled ?? DEFAULT_SETTINGS.enabled,
    freeForAll: doc?.freeForAll ?? DEFAULT_SETTINGS.freeForAll,
    trialPerWeek: Number.isFinite(Number(doc?.trialPerWeek)) ? Number(doc!.trialPerWeek) : DEFAULT_SETTINGS.trialPerWeek,
    priceMonthly: Number.isFinite(Number(doc?.priceMonthly)) ? Number(doc!.priceMonthly) : DEFAULT_SETTINGS.priceMonthly,
    priceYearly: Number.isFinite(Number(doc?.priceYearly)) ? Number(doc!.priceYearly) : DEFAULT_SETTINGS.priceYearly,
  };
};

export const saveSettings = async (patch: Partial<AssistantSettingsValue>, adminId: string): Promise<AssistantSettingsValue> => {
  const current = await getSettings();
  const next: AssistantSettingsValue = { ...current };
  if (typeof patch.enabled === 'boolean') next.enabled = patch.enabled;
  if (typeof patch.freeForAll === 'boolean') next.freeForAll = patch.freeForAll;
  const int = (value: unknown, min: number, max: number) => {
    const n = Math.round(Number(value));
    return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : undefined;
  };
  const trial = int(patch.trialPerWeek, 0, 50);
  if (trial !== undefined) next.trialPerWeek = trial;
  const monthly = int(patch.priceMonthly, 0, 100000);
  if (monthly !== undefined) next.priceMonthly = monthly;
  const yearly = int(patch.priceYearly, 0, 1000000);
  if (yearly !== undefined) next.priceYearly = yearly;

  const existing = await db.findOne(SETTINGS, { key: 'global' });
  if (existing) await db.update(SETTINGS, String(existing._id), { ...next, updatedBy: adminId });
  else await db.create(SETTINGS, { key: 'global', ...next, updatedBy: adminId });
  return next;
};

/**
 * Saves the Gemini key an admin entered in the app (encrypted), or removes it with
 * null so GEMINI_API_KEY from the server's environment is used again.
 */
export const saveGeminiKey = async (key: string | null, adminId: string): Promise<void> => {
  const fields = { geminiKey: key ? seal(key) : null, geminiKeyUpdatedBy: adminId, geminiKeyUpdatedAt: new Date() };
  const existing = await db.findOne(SETTINGS, { key: 'global' });
  if (existing) await db.update(SETTINGS, String(existing._id), fields);
  else await db.create(SETTINGS, { key: 'global', ...DEFAULT_SETTINGS, ...fields, updatedBy: adminId });
  setAppKey(key || '');
};

/** Start of the current trial week: Monday 00:00 in India, as a UTC Date. */
export const weekStart = (now = new Date()): Date => {
  const ist = new Date(now.getTime() + IST_OFFSET_MS);
  const daysSinceMonday = (ist.getUTCDay() + 6) % 7;
  const mondayIst = Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate() - daysSinceMonday);
  return new Date(mondayIst - IST_OFFSET_MS);
};

export const isAdminUser = (user: any) => user?.role === 'admin' || !!user?.isSuperUser;

/** The member's plan, with an expired monthly/yearly plan reported as "none". */
export const activePlan = (user: any, now = new Date()): { plan: AssistantPlan; expiresAt: Date | null; expired: boolean } => {
  const plan = (user?.assistant?.plan || 'none') as AssistantPlan;
  const expiresAt = user?.assistant?.expiresAt ? new Date(user.assistant.expiresAt) : null;
  if (plan === 'monthly' || plan === 'yearly') {
    if (!expiresAt || expiresAt.getTime() <= now.getTime()) return { plan: 'none', expiresAt, expired: true };
  }
  return { plan, expiresAt: plan === 'free' ? null : expiresAt, expired: false };
};

export const trialSessionsThisWeek = async (userId: string, now = new Date()): Promise<number> => {
  const since = weekStart(now).getTime();
  const rows = await db.find(USAGE, { userId: String(userId) });
  return rows.filter((row) => row.kind === 'trial' && new Date(row.startedAt).getTime() >= since).length;
};

export interface AccessState {
  allowed: boolean;
  reason: AccessReason;
  plan: AssistantPlan;
  planExpiresAt: string | null;
  planExpired: boolean;
  trial: { limit: number; used: number; remaining: number; resetsAt: string };
  prices: { monthly: number; yearly: number };
  enabled: boolean;
}

/**
 * Whether the user may start a new session now. A trial user with sessions left is
 * "allowed" — starting the session is what uses one up.
 */
export const getAccess = async (user: any, now = new Date()): Promise<AccessState> => {
  const settings = await getSettings();
  const { plan, expiresAt, expired } = activePlan(user, now);
  const used = await trialSessionsThisWeek(String(user._id), now);
  const resetsAt = new Date(weekStart(now).getTime() + 7 * 24 * 3600 * 1000);
  const base = {
    plan,
    planExpiresAt: expiresAt ? expiresAt.toISOString() : null,
    planExpired: expired,
    trial: {
      limit: settings.trialPerWeek,
      used,
      remaining: Math.max(0, settings.trialPerWeek - used),
      resetsAt: resetsAt.toISOString(),
    },
    prices: { monthly: settings.priceMonthly, yearly: settings.priceYearly },
    enabled: settings.enabled,
  };

  if (isAdminUser(user)) return { ...base, allowed: true, reason: 'admin' };
  if (!settings.enabled) return { ...base, allowed: false, reason: 'disabled' };
  if (settings.freeForAll) return { ...base, allowed: true, reason: 'free_for_all' };
  if (plan === 'free') return { ...base, allowed: true, reason: 'complimentary' };
  if (plan === 'monthly' || plan === 'yearly') return { ...base, allowed: true, reason: 'subscribed' };
  if (base.trial.remaining > 0) return { ...base, allowed: true, reason: 'trial' };
  return { ...base, allowed: false, reason: 'trial_used_up' };
};

/** The usage kind recorded for a session started under this access reason. */
export const usageKind = (reason: AccessReason): 'trial' | 'plan' | 'free' | 'admin' => {
  if (reason === 'trial') return 'trial';
  if (reason === 'subscribed') return 'plan';
  if (reason === 'admin') return 'admin';
  return 'free';
};

export const recordSession = async (userId: string, sessionId: string, reason: AccessReason) =>
  db.create(USAGE, { userId: String(userId), sessionId, kind: usageKind(reason), startedAt: new Date(), messages: 0 });

/** New expiry for a monthly or yearly plan: extends an unexpired plan, otherwise starts today. */
export const nextExpiry = (plan: 'monthly' | 'yearly', current: Date | null, now = new Date()): Date => {
  const start = current && current.getTime() > now.getTime() ? new Date(current) : new Date(now);
  if (plan === 'monthly') start.setMonth(start.getMonth() + 1);
  else start.setFullYear(start.getFullYear() + 1);
  return start;
};
