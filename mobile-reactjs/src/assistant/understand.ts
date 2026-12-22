import {
  ALL, ASSISTANT, BACK, CALL, COUNT, DARK, EXACT_QUESTION, FILLER, KOVILAKAMS, FIND, HELP, INFO, InfoField, KIN, LANG_VERB, LATEST, LIGHT, LIKE, MY, NO, NOTIFICATIONS, OPEN, PLAY, QUESTION, READ,
  READ_SCREEN, RELATIVES, HOME_SCREEN, SCREEN_WORDS, SIGN_OUT, SPEAK_AUTO, SPEAK_EN, SPEAK_ML, THEME, TURN_OFF, VIDEO, WHEN, YES, bestMatch, has, phon, prepare, wordIsStrictly,
} from './lexicon';

/**
 * Works out what a member wants from what they said, without the AI.
 * Pure function (no side effects) so it can be tested with many real phrases.
 */

export type When = 'upcoming' | 'today' | 'tomorrow' | 'this_week' | 'this_month' | 'past';

export type Intent =
  | { type: 'help' }
  | { type: 'language'; language: 'en' | 'ml' | 'auto' }
  | { type: 'sign_out' }
  | { type: 'theme'; mode: 'light' | 'dark' }
  | { type: 'back' }
  | { type: 'call'; name?: string; kin?: string[] }
  | { type: 'relatives'; kin?: string[] }
  | { type: 'notifications' }
  | { type: 'read_screen' }
  | { type: 'read_posts'; all: boolean }
  | { type: 'like_latest' }
  | { type: 'play_video' }
  | { type: 'events'; when: When; all: boolean }
  | { type: 'announcements'; all: boolean }
  | { type: 'open'; screen: string; when?: When }
  | { type: 'find'; name: string }
  | { type: 'member_info'; name: string; field: InfoField }
  | { type: 'assistant_off' }
  | { type: 'add_to_home_screen' }
  | { type: 'unknown' };

/** Words of the request, with punctuation removed. */
const tokens = (text: string) => text.split(/[\s,.!?;:'"()]+/).filter(Boolean);

const NOT_NAME = [CALL, FIND, FILLER, OPEN, MY, READ, QUESTION, ...INFO.map((i) => i.words), ...WHEN.map((w) => w.words)];

/** What is left after removing command and question words: the person's name. */
export const extractName = (text: string): string => tokens(text)
  .filter((word) => !EXACT_QUESTION.has(word.toLowerCase()))
  .filter((word) => !NOT_NAME.some((list) => wordIsStrictly(word, list)))
  .filter((word) => !/^[ാ-്ംഃ]+$/.test(word))
  // A lone "s" left from "Meera's".
  .filter((word) => !/^[a-z]$/i.test(word))
  .join(' ')
  .trim();

const infoField = (prepared: string): InfoField | undefined => {
  const found = INFO.find((entry) => has(prepared, entry.words))?.field;
  if (found) return found;
  // "Where is Meera from?", "മീര എവിടുന്നാ?"
  if (has(prepared, keys(['from', 'evidunna', 'evidunnu', 'എവിടുന്നാ', 'എവിടെനിന്ന്'])) && has(prepared, QUESTION)) return 'house';
  // "how old is Anu"
  if (has(prepared, keys(['how old']))) return 'birthday';
  return undefined;
};

const keys = (words: string[]) => words.map(phon);

/** "Meera's", "മീരയുടെ", "Meerayude": asking about something of hers. */
const possessive = (text: string) => /('s|s'|ുടെ|ന്റെ|യുടെ|ude|nte|inte)(\s|$|[?.!,])/i.test(text);

/** Call words that mean "phone them", not "phone number". */
const CALL_VERB = CALL.filter((key) => !keys(['phone', 'ഫോൺ']).includes(key));

/** The request without question words that sound like relations ("ഏതാണ്" ≈ ഏട്ടൻ). */
const withoutQuestions = (text: string) => prepare(tokens(text).filter((w) => !EXACT_QUESTION.has(w.toLowerCase())).join(' '));

const kinTypes = (prepared: string): string[] | undefined => {
  const found = KIN.filter((entry) => has(prepared, entry.words));
  if (!found.length) return undefined;
  return Array.from(new Set(found.flatMap((entry) => entry.types)));
};

const whenOf = (prepared: string): When | undefined => WHEN.find((w) => has(prepared, w.words))?.when;

export const isYes = (text: string) => {
  const p = prepare(text);
  return !has(p, NO) && has(p, YES);
};

export const isNo = (text: string) => has(prepare(text), NO);

export const understand = (text: string, isAdmin = false): Intent => {
  const p = prepare(text);
  const words = tokens(text);
  const short = words.length <= 3;

  const open = has(p, OPEN);
  const read = has(p, READ);
  const all = has(p, ALL);
  const latest = has(p, LATEST);
  const kin = kinTypes(withoutQuestions(text));
  const screens = SCREEN_WORDS
    .filter((s) => isAdmin || !['admin', 'admin_assistant'].includes(s.key))
    .map((s) => ({ key: s.key, score: bestMatch(p, s.words) }))
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score);
  const about = (key: string) => screens.some((s) => s.key === key);

  if (has(p, SPEAK_AUTO) && (has(p, LANG_VERB) || has(p, SPEAK_ML) || has(p, SPEAK_EN) || words.length <= 3)) return { type: 'language', language: 'auto' };
  if ((has(p, SPEAK_ML) || has(p, SPEAK_EN)) && (has(p, LANG_VERB) || words.length <= 2)) {
    return { type: 'language', language: has(p, SPEAK_ML) ? 'ml' : 'en' };
  }
  if (has(p, ASSISTANT) && has(p, TURN_OFF) && words.length <= 6) return { type: 'assistant_off' };
  if (has(p, HOME_SCREEN)) return { type: 'add_to_home_screen' };
  if (has(p, SIGN_OUT)) return { type: 'sign_out' };
  if (has(p, DARK) && (has(p, THEME) || words.length <= 3)) return { type: 'theme', mode: 'dark' };
  if (has(p, LIGHT) && (has(p, THEME) || words.length <= 2)) return { type: 'theme', mode: 'light' };

  // A question about a member: "മീര ഏത് വീട്ടിലെ ആണ്", "Meera's number", "where does Arjun live".
  const field = infoField(p);
  const asking = has(p, QUESTION) || words.some((w) => EXACT_QUESTION.has(w.toLowerCase()));
  if (field && !kin && !(field === 'birthday' && whenOf(p) && whenOf(p) !== 'past') && !(field === 'phone' && has(p, CALL_VERB)) && (asking || possessive(text) || field === 'phone')) {
    const name = extractName(text);
    const aboutPlace = has(p, KOVILAKAMS) || (field !== 'phone' && has(p, COUNT));
    if (name && !aboutPlace && tokens(name).length <= 4) return { type: 'member_info', name, field };
  }

  if (has(p, CALL)) {
    if (kin) return { type: 'call', kin };
    const name = extractName(text);
    if (name) return { type: 'call', name };
    if (about('directory')) return { type: 'open', screen: 'directory' };
    return { type: 'call' };
  }

  if (has(p, HELP) && !screens.length) return { type: 'help' };
  if (has(p, BACK) && short && !screens.length) return { type: 'back' };

  if (kin || has(p, RELATIVES)) return { type: 'relatives', kin };
  if (has(p, NOTIFICATIONS)) return { type: 'notifications' };

  if (has(p, READ_SCREEN) && !screens.length && (read || short)) return { type: 'read_screen' };

  const top = screens[0]?.key;

  const feedScore = screens.find((s) => s.key === 'feed')?.score || 0;
  if (feedScore && feedScore >= screens[0].score) {
    if (has(p, LIKE)) return { type: 'like_latest' };
    if (has(p, PLAY) || (has(p, VIDEO) && open && !read)) return { type: 'play_video' };
    if (read || all || latest) return { type: 'read_posts', all };
    if (open) return { type: 'open', screen: 'feed' };
    return { type: 'read_posts', all };
  }

  if (about('events') && top !== 'family_tree') {
    const when = whenOf(p) || 'upcoming';
    if (open && !read && !all && !latest) return { type: 'open', screen: 'calendar', when };
    return { type: 'events', when, all };
  }

  if (top === 'calendar') {
    const when = whenOf(p);
    if (read && when) return { type: 'events', when, all };
    return { type: 'open', screen: 'calendar', when };
  }

  if (top === 'announcements') {
    if (open && !read && !all && !latest) return { type: 'open', screen: 'announcements' };
    return { type: 'announcements', all };
  }

  if (top) return { type: 'open', screen: top };

  if (has(p, FIND)) {
    const name = extractName(text);
    if (name) return { type: 'find', name };
  }

  // A bare name ("Meera KC", "അർജുൻ") — look the person up.
  const name = extractName(text);
  if (name && tokens(name).length <= 4 && name.length >= 2) return { type: 'find', name };

  if (has(p, HELP)) return { type: 'help' };
  return { type: 'unknown' };
};
