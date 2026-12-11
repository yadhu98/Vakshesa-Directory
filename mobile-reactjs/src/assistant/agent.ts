import { assistantService } from '../services/api';
import './skills';
import { runSkill, toolDeclarations } from './registry';
import { handleLocally } from './localIntents';
import { answerInApp } from './inApp';
import { screenForPath } from './routes';
import { fullName } from './text';
import type { AssistantLanguage, ReplyLanguage, SkillContext, SkillDisplay } from './types';

/**
 * One request from the member: sends it to the AI with the skill list, runs the
 * skills the AI asks for on this phone, sends the results back, and repeats until
 * the AI answers. Falls back to offline understanding when the AI is unavailable.
 */

const MAX_ROUNDS = 8;

export interface TurnResult {
  reply: string;
  displays: SkillDisplay[];
  /** ai: answered by the AI; local: answered in the app on purpose; offline: the AI could not be used. */
  mode: 'ai' | 'local' | 'offline';
  /** Set when the AI could not be reached and offline mode answered instead. */
  fallbackReason?: 'not_set_up' | 'busy' | 'error';
}

export class SessionEndedError extends Error {}

const STEP_LABELS: Record<string, [string, string]> = {
  read_screen: ['Looking at the screen', 'സ്ക്രീൻ നോക്കുന്നു'],
  click: ['Tapping', 'അമർത്തുന്നു'],
  type_text: ['Typing', 'ടൈപ്പ് ചെയ്യുന്നു'],
  scroll: ['Scrolling', 'സ്ക്രോൾ ചെയ്യുന്നു'],
  go_back: ['Going back', 'തിരികെ പോകുന്നു'],
  open_screen: ['Opening', 'തുറക്കുന്നു'],
  read_feed: ['Reading the feed', 'ഫീഡ് വായിക്കുന്നു'],
  like_post: ['Liking the post', 'ലൈക്ക് ചെയ്യുന്നു'],
  play_video: ['Playing the video', 'വീഡിയോ പ്ലേ ചെയ്യുന്നു'],
  find_member: ['Searching the directory', 'അംഗങ്ങളെ തിരയുന്നു'],
  call_member: ['Calling', 'വിളിക്കുന്നു'],
  list_events: ['Checking the calendar', 'കലണ്ടർ നോക്കുന്നു'],
  read_announcements: ['Reading announcements', 'അറിയിപ്പുകൾ വായിക്കുന്നു'],
  read_notifications: ['Checking notifications', 'നോട്ടിഫിക്കേഷനുകൾ നോക്കുന്നു'],
  my_relatives: ['Looking up your family', 'ബന്ധുക്കളെ നോക്കുന്നു'],
  how_related: ['Working out the relation', 'ബന്ധം കണ്ടെത്തുന്നു'],
};

export const stepLabel = (name: string, language: 'en' | 'ml') => {
  const label = STEP_LABELS[name];
  return label ? label[language === 'ml' ? 1 : 0] : language === 'ml' ? 'ചെയ്യുന്നു' : 'Working';
};

const contextFor = (ctx: SkillContext, replyLanguage: ReplyLanguage, heardLanguage: AssistantLanguage) => ({
  route: window.location.pathname + window.location.search,
  title: screenForPath(window.location.pathname)?.title || document.title,
  replyLanguage,
  heardLanguage,
  name: fullName(ctx.user).split(' ')[0],
  isAdmin: ctx.isAdmin,
});

export const runTurn = async (params: {
  text: string;
  sessionId: string;
  useAI: boolean;
  /** The member's setting: auto, or a fixed language. */
  replyLanguage: ReplyLanguage;
  /** The language this message was in. */
  heardLanguage: AssistantLanguage;
  ctx: SkillContext;
  onStep?: (label: string) => void;
}): Promise<TurnResult> => {
  const { text, sessionId, ctx, onStep } = params;
  const offline = async (reason?: TurnResult['fallbackReason']): Promise<TurnResult> => {
    const answer = await handleLocally(text, ctx);
    return { ...answer, mode: 'offline', fallbackReason: reason };
  };
  if (!params.useAI) return offline('not_set_up');

  // Clear, simple requests are answered in the app: instantly, without using the AI's
  // daily limit. Phone numbers are always answered here; they never go to the AI service.
  if (answerInApp(text, ctx.isAdmin)) {
    return { ...(await handleLocally(text, ctx)), mode: 'local' };
  }

  const tools = toolDeclarations(ctx.isAdmin);
  const displays: SkillDisplay[] = [];
  let response;
  try {
    response = await assistantService.chat({ sessionId, message: text, tools, context: contextFor(ctx, params.replyLanguage, params.heardLanguage) });
  } catch (error: any) {
    const status = error?.response?.status;
    if (status === 410) throw new SessionEndedError();
    if (status === 503) return offline('not_set_up');
    if (status === 429 && error?.response?.data?.code === 'SESSION_LIMIT') throw new SessionEndedError();
    return offline(status === 429 ? 'busy' : 'error');
  }

  for (let round = 0; round < MAX_ROUNDS && response.data.toolCalls.length; round += 1) {
    const results = [];
    for (const call of response.data.toolCalls) {
      onStep?.(stepLabel(call.name, ctx.language));
      const result = await runSkill(call.name, call.args, ctx);
      if (result.display) displays.push(result.display);
      results.push({ id: call.id, name: call.name, result: result.data });
    }
    try {
      response = await assistantService.chat({ sessionId, toolResults: results, tools, context: contextFor(ctx, params.replyLanguage, params.heardLanguage) });
    } catch (error: any) {
      if (error?.response?.status === 410) throw new SessionEndedError();
      return {
        reply: ctx.language === 'ml' ? 'ക്ഷമിക്കണം, ഇപ്പോൾ പൂർത്തിയാക്കാൻ കഴിഞ്ഞില്ല. ഒന്നുകൂടി ശ്രമിക്കൂ.' : 'Sorry, I could not finish that. Please try again.',
        displays,
        mode: 'ai',
      };
    }
  }

  const reply = response.data.reply
    || (response.data.toolCalls.length
      ? (ctx.language === 'ml' ? 'ഇത് പൂർത്തിയാക്കാൻ കൂടുതൽ സമയം വേണം. ചെറിയ ഘട്ടങ്ങളായി പറയാമോ?' : 'That needs more steps than I can take at once. Could you ask in smaller steps?')
      : (ctx.language === 'ml' ? 'ചെയ്തു.' : 'Done.'));
  return { reply, displays, mode: 'ai' };
};
