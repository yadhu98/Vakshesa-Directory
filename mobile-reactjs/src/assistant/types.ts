import type { NavigateFunction } from 'react-router-dom';

/** A JSON Schema object describing a skill's arguments (the subset Gemini accepts). */
export interface ParamSchema {
  type: 'object';
  properties: Record<string, {
    type: 'string' | 'number' | 'integer' | 'boolean' | 'array';
    description?: string;
    enum?: string[];
    items?: { type: string };
  }>;
  required?: string[];
}

export type AssistantLanguage = 'en' | 'ml';
/** What the member chose: match their language (auto), or always one language. */
export type ReplyLanguage = 'auto' | AssistantLanguage;

/** Something the panel shows next to the reply, such as people to call. */
export type SkillDisplay =
  | { kind: 'contacts'; items: Array<{ id: string; name: string; house?: string | null; phone?: string | null; photo?: string | null; note?: string }> }
  | { kind: 'list'; title?: string; items: Array<{ title: string; subtitle?: string; link?: string }> };

export interface SkillResult {
  /** What the model sees. Keep it small and never include phone numbers. */
  data: unknown;
  /** Shown in the panel only; stays on the phone. */
  display?: SkillDisplay;
}

export interface SkillContext {
  navigate: NavigateFunction;
  language: AssistantLanguage;
  user: any;
  isAdmin: boolean;
  /** Asks the member to confirm; resolves false if they say no. */
  confirm: (question: string) => Promise<boolean>;
  /** Reads text aloud right away (used for long readings). */
  speak: (text: string) => Promise<void>;
}

export interface Skill {
  /** snake_case, unique across the app. */
  name: string;
  /** Tells the model when to use it. Write it for the model, in English. */
  description: string;
  parameters?: ParamSchema;
  /** Only offered to admins. */
  adminOnly?: boolean;
  /** Return a question to ask the member first (in their language), or null to just run. */
  confirm?: (args: any, ctx: SkillContext) => string | null | Promise<string | null>;
  run: (args: any, ctx: SkillContext) => Promise<SkillResult>;
}
