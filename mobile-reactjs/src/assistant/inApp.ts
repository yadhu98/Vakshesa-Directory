import { COUNT, has, prepare } from './lexicon';
import { understand } from './understand';

/** Requests the app carries out fully by itself, when nothing else is asked with them. */
const IN_APP = new Set(['assistant_off', 'member_info', 'call', 'open', 'theme', 'language', 'sign_out', 'back', 'read_posts', 'events', 'announcements', 'notifications', 'relatives', 'like_latest', 'play_video']);

/** Words joining two requests ("…and call her") or pointing back at earlier talk ("call her"). */
const COMPOUND = /\b(and|then|also|after|before|but|if|or|her|him|them|that|this one|it|pinne|ennitt|kazhinj|avale|avane|avare|athu)\b|പിന്നെ|എന്നിട്ട്|ശേഷം|കഴിഞ്ഞ്|അവളെ|അവനെ|അവരെ|അത്|ഇത്|അല്ലെങ്കിൽ/i;

/** Questions that want thought, advice or an explanation, not a lookup. */
const OPEN_ENDED = /\b(should|why|how come|explain|suggest|recommend|advice|idea|ideas|wear|plan|write|draft|summari[sz]e|compare|enthukond|engane|vendath)\b|എന്തുകൊണ്ട്|എങ്ങനെ|വേണ്ടത്|ഉപദേശം|നിർദ്ദേശ|എഴുതി|ധരിക്ക/i;

export const answerInApp = (text: string, isAdmin: boolean) => {
  const intent = understand(text, isAdmin);
  if (intent.type === 'member_info' && intent.field === 'phone') return true;
  // "How many members in Mankada?": counting needs the AI.
  if (has(prepare(text), COUNT)) return false;
  if (!IN_APP.has(intent.type)) return false;
  if (intent.type === 'call' && !intent.name && !intent.kin) return false;
  return text.trim().split(/\s+/).length <= 8 && !COMPOUND.test(text) && !OPEN_ENDED.test(text);
};
