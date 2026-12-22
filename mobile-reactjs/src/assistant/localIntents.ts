import { runSkill } from './registry';
import { memberDetails } from './skills/directory';
import type { InfoField } from './lexicon';
import { nameWithoutEndings } from './text';
import { SCREENS } from './routes';
import { detectLanguage } from './lexicon';
import { understand, When } from './understand';
import type { AssistantLanguage, SkillContext, SkillDisplay } from './types';

/**
 * Offline mode: carries out what `understand` worked out, and answers in the member's
 * language. Used when no AI key is set up or the AI service is busy, so the assistant
 * still opens screens, reads posts and events, and calls people.
 */

export interface LocalAnswer {
  reply: string;
  displays: SkillDisplay[];
}

const t = (lang: AssistantLanguage, en: string, ml: string) => (lang === 'ml' ? ml : en);
const say = (reply: string, displays: SkillDisplay[] = []): LocalAnswer => ({ reply, displays });
const shown = (result: any): SkillDisplay[] => (result?.display ? [result.display] : []);

/** Relation names as Malayalis say them. */
const RELATION_ML: Record<string, string> = {
  father: 'അച്ഛൻ', mother: 'അമ്മ', parent: 'അച്ഛൻ/അമ്മ', spouse: 'ഭാര്യ/ഭർത്താവ്', son: 'മകൻ', daughter: 'മകൾ', child: 'മക്കൾ',
  brother: 'സഹോദരൻ', sister: 'സഹോദരി', sibling: 'സഹോദരങ്ങൾ', grandparent: 'അപ്പൂപ്പൻ/അമ്മൂമ്മ', grandchild: 'പേരക്കുട്ടി',
  uncle: 'അമ്മാവൻ', aunt: 'അമ്മായി', nephew: 'മരുമകൻ', niece: 'മരുമകൾ', cousin: 'കസിൻ',
};
const relationIn = (lang: AssistantLanguage, r: any) => (lang === 'ml' && RELATION_ML[r.type] ? RELATION_ML[r.type] : r.relation);

const helpText = (lang: AssistantLanguage) => t(lang,
  'You can say things like: read all the posts, any events today, call Meera, call my father, open the family tree, or what is on this screen. English, Malayalam or a mix is fine.',
  'ഇങ്ങനെ പറയാം: എല്ലാ പോസ്റ്റും വായിക്കൂ, ഇന്ന് എന്തെങ്കിലും പരിപാടി ഉണ്ടോ, മീരയെ വിളിക്കൂ, അച്ഛനെ വിളിക്കൂ, ഫാമിലി ട്രീ തുറക്കൂ, അല്ലെങ്കിൽ ഈ പേജിൽ എന്താണ്. ഇംഗ്ലീഷിലോ മലയാളത്തിലോ രണ്ടും കൂടിയോ പറയാം.');

const placeCall = async (member: { member_id: string; name: string }, ctx: SkillContext, lang: AssistantLanguage): Promise<LocalAnswer> => {
  const result: any = await runSkill('call_member', { member_id: member.member_id }, ctx);
  if (result.data?.declined) return say(t(lang, 'Okay, I won’t call.', 'ശരി, വിളിക്കുന്നില്ല.'));
  if (result.data?.error === 'phone_not_shared') return say(t(lang, `${member.name} hasn't shared a phone number.`, `${member.name} ഫോൺ നമ്പർ പങ്കുവെച്ചിട്ടില്ല.`));
  if (result.data?.error) return say(t(lang, 'Sorry, I could not place the call.', 'ക്ഷമിക്കണം, വിളിക്കാൻ കഴിഞ്ഞില്ല.'));
  return say(t(lang, `Calling ${member.name}.`, `${member.name}-നെ വിളിക്കുന്നു.`));
};

const callByName = async (name: string, ctx: SkillContext, lang: AssistantLanguage): Promise<LocalAnswer> => {
  const found: any = await runSkill('find_member', { name }, ctx);
  const members = found.data?.members || [];
  const said = nameWithoutEndings(name);
  if (!members.length) return say(t(lang, `I couldn't find anyone called ${said} in the directory.`, `${said} എന്ന പേരിൽ ആരെയും കണ്ടില്ല.`));
  if (members.length > 1) {
    return say(t(lang, `I found ${members.length} people. Tap Call next to the one you want.`, `${members.length} പേരെ കണ്ടു. വിളിക്കേണ്ടയാളുടെ അടുത്തുള്ള ‘വിളിക്കുക’ അമർത്തൂ.`), shown(found));
  }
  return placeCall(members[0], ctx, lang);
};

/** Spaced out so it is easy to read and is spoken digit by digit: "+91 90000 00011". */
const spacedNumber = (phone: string) => phone.replace(/^(\+\d{2})(\d{5})(\d+)$/, '$1 $2 $3');

const longDate = (ymdText: string, lang: AssistantLanguage) =>
  new Date(`${ymdText}T00:00:00`).toLocaleDateString(lang === 'ml' ? 'ml-IN' : 'en-IN', { day: 'numeric', month: 'long', year: 'numeric' });

/** One member's answer: "Meera KC is from Kadannamanna." */
const infoLine = async (member: { member_id: string; name: string; house?: string | null }, field: InfoField, lang: AssistantLanguage): Promise<string> => {
  const n = member.name;
  if (field === 'house') {
    return member.house
      ? t(lang, `${n} is from ${member.house}.`, `${n} ${member.house} കോവിലകത്തിലെ ആണ്.`)
      : t(lang, `${n}'s kovilakam is not listed.`, `${n}-ന്റെ കോവിലകം ചേർത്തിട്ടില്ല.`);
  }
  const d = await memberDetails(member.member_id);
  switch (field) {
    case 'phone':
      return d.phone
        ? t(lang, `${n}'s number is ${spacedNumber(d.phone)}.`, `${n}-ന്റെ നമ്പർ ${spacedNumber(d.phone)}.`)
        : t(lang, `${n} hasn't shared a phone number.`, `${n} ഫോൺ നമ്പർ പങ്കുവെച്ചിട്ടില്ല.`);
    case 'job':
      return d.occupation
        ? t(lang, `${n} works as ${d.occupation}.`, `${n}-ന്റെ ജോലി: ${d.occupation}.`)
        : t(lang, `${n}'s job is not shared.`, `${n}-ന്റെ ജോലി വിവരം ലഭ്യമല്ല.`);
    case 'birthday':
      if (!d.birthday) return t(lang, `${n}'s birthday is not shared.`, `${n}-ന്റെ ജന്മദിനം ലഭ്യമല്ല.`);
      return t(lang,
        `${n}'s birthday is ${longDate(d.birthday, lang)}${d.age != null ? `; ${d.age} years old` : ''}.`,
        `${n}-ന്റെ ജന്മദിനം ${longDate(d.birthday, lang)}${d.age != null ? `, ${d.age} വയസ്സ്` : ''}.`);
    case 'address':
      return d.address
        ? t(lang, `${n} lives at ${d.address}.`, `${n}-ന്റെ വിലാസം: ${d.address}.`)
        : t(lang, `${n}'s address is not shared.`, `${n}-ന്റെ വിലാസം ലഭ്യമല്ല.`);
    default:
      return n;
  }
};

const memberInfo = async (name: string, field: InfoField, ctx: SkillContext, lang: AssistantLanguage): Promise<LocalAnswer> => {
  const found: any = await runSkill('find_member', { name }, ctx);
  const members: any[] = found.data?.members || [];
  const said = nameWithoutEndings(name);
  if (!members.length) return say(t(lang, `I couldn't find anyone called ${said} in the directory.`, `${said} എന്ന പേരിൽ ആരെയും കണ്ടില്ല.`));
  const lines = await Promise.all(members.slice(0, 4).map((m) => infoLine(m, field, lang)));
  const intro = members.length > 1 ? t(lang, `There are ${members.length} people with that name. `, `ആ പേരിൽ ${members.length} പേരുണ്ട്. `) : '';
  return say(intro + lines.join(' '), shown(found));
};

const relativesOf = async (ctx: SkillContext, kin?: string[]) => {
  const result: any = await runSkill('my_relatives', {}, ctx);
  const all: any[] = result.data?.relatives || [];
  const items = kin ? all.filter((r) => kin.includes(String(r.type))) : all;
  return { items, result };
};

const callRelative = async (kin: string[], ctx: SkillContext, lang: AssistantLanguage): Promise<LocalAnswer> => {
  const { items } = await relativesOf(ctx, kin);
  if (!items.length) return say(t(lang, 'That relative is not linked to your profile yet.', 'ആ ബന്ധുവിനെ നിങ്ങളുടെ പ്രൊഫൈലിൽ ചേർത്തിട്ടില്ല.'));
  if (items.length > 1) {
    return say(
      t(lang, `There are ${items.length}. Tap Call next to the one you want.`, `${items.length} പേരുണ്ട്. വിളിക്കേണ്ടയാളുടെ അടുത്തുള്ള ‘വിളിക്കുക’ അമർത്തൂ.`),
      [{ kind: 'contacts', items: items.map((r) => ({ id: r.member_id, name: r.name, note: relationIn(lang, r) })) }],
    );
  }
  return placeCall(items[0], ctx, lang);
};

const readPosts = async (all: boolean, ctx: SkillContext, lang: AssistantLanguage): Promise<LocalAnswer> => {
  const result: any = await runSkill('read_feed', { count: all ? 10 : 3 }, ctx);
  const posts: any[] = result.data?.posts || [];
  if (!posts.length) return say(t(lang, 'There are no posts yet.', 'ഇതുവരെ പോസ്റ്റുകളൊന്നുമില്ല.'));
  const lines = posts.map((p) => {
    if (p.kind === 'event') {
      const day = /^\d{4}-\d{2}-\d{2}$/.test(String(p.date))
        ? new Date(`${p.date}T00:00:00`).toLocaleDateString(lang === 'ml' ? 'ml-IN' : 'en-IN', { weekday: 'long', day: 'numeric', month: 'long' })
        : p.date;
      return t(lang, `Event: ${p.title}, on ${day}.`, `പരിപാടി: ${p.title}, ${day}-ന്.`);
    }
    const media = p.videos
      ? t(lang, ' It has a video.', ' ഒരു വീഡിയോ ഉണ്ട്.')
      : p.photos ? t(lang, ` It has ${p.photos} photo${p.photos > 1 ? 's' : ''}.`, ` ${p.photos} ഫോട്ടോ ഉണ്ട്.`) : '';
    return t(lang, `${p.by} posted ${p.when}: ${p.text || '(no text)'}${/[.!?]$/.test(p.text) ? '' : '.'}${media}`, `${p.by}, ${p.when}: ${p.text || ''}${/[.!?]$/.test(p.text) ? '' : '.'}${media}`);
  });
  const intro = posts.length > 1 ? t(lang, `Here are ${posts.length} posts. `, `${posts.length} പോസ്റ്റുകൾ ഉണ്ട്. `) : '';
  return say(intro + lines.join(' '), shown(result));
};

const readEvents = async (when: When, ctx: SkillContext, lang: AssistantLanguage): Promise<LocalAnswer> => {
  const result: any = await runSkill('list_events', { when }, ctx);
  const events: any[] = result.data?.events || [];
  if (!events.length) return say(t(lang, 'There are no events for that time.', 'ആ സമയത്ത് പരിപാടികളൊന്നുമില്ല.'));
  const lines = events.slice(0, 6).map((e) => {
    const date = new Date(`${e.date}T00:00:00`).toLocaleDateString(lang === 'ml' ? 'ml-IN' : 'en-IN', { weekday: 'long', day: 'numeric', month: 'long' });
    const time = e.start && e.start !== 'all day' ? t(lang, ` at ${e.start}`, `, ${e.start}-ന്`) : '';
    return `${e.title}, ${date}${time}.`;
  });
  return say(lines.join(' '), shown(result));
};

const ymd = (when?: When) => {
  if (when !== 'today' && when !== 'tomorrow') return null;
  const d = new Date();
  if (when === 'tomorrow') d.setDate(d.getDate() + 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export const handleLocally = async (input: string, ctx: SkillContext): Promise<LocalAnswer> => {
  const text = input.trim();
  // ctx.language is the member's fixed reply language, or the language they just used.
  const lang: AssistantLanguage = ctx.language;
  const local = { ...ctx, language: lang };
  const intent = understand(text, ctx.isAdmin);

  switch (intent.type) {
    case 'help':
      return say(helpText(lang));
    case 'language':
      await runSkill('set_assistant_language', { language: intent.language }, local);
      if (intent.language === 'auto') return say(detectLanguage(text) === 'ml' ? 'ശരി, നിങ്ങൾ പറയുന്ന ഭാഷയിൽ മറുപടി പറയാം.' : 'Okay, I’ll reply in whichever language you use.');
      return say(intent.language === 'ml' ? 'ശരി, ഇനി മലയാളത്തിൽ സംസാരിക്കാം.' : 'Okay, I’ll speak English.');
    case 'sign_out': {
      const result: any = await runSkill('sign_out', {}, local);
      return say(result.data?.declined ? t(lang, 'Okay.', 'ശരി.') : t(lang, 'You are signed out.', 'സൈൻ ഔട്ട് ചെയ്തു.'));
    }
    case 'theme':
      await runSkill('set_theme', { mode: intent.mode }, local);
      return say(intent.mode === 'dark' ? t(lang, 'Dark mode is on.', 'ഡാർക്ക് മോഡ് ഓണാക്കി.') : t(lang, 'Light mode is on.', 'ലൈറ്റ് മോഡ് ഓണാക്കി.'));
    case 'back':
      await runSkill('go_back', {}, local);
      return say(t(lang, 'Gone back.', 'തിരികെ പോയി.'));
    case 'call':
      if (intent.kin) return callRelative(intent.kin, local, lang);
      if (intent.name) return callByName(intent.name, local, lang);
      return say(t(lang, 'Who should I call? Say their name.', 'ആരെയാണ് വിളിക്കേണ്ടത്? പേര് പറയൂ.'));
    case 'relatives': {
      const { items } = await relativesOf(local, intent.kin);
      if (!items.length) {
        return say(intent.kin
          ? t(lang, 'That relative is not linked to your profile yet.', 'ആ ബന്ധുവിനെ നിങ്ങളുടെ പ്രൊഫൈലിൽ ചേർത്തിട്ടില്ല.')
          : t(lang, 'No relatives are linked to your profile yet.', 'നിങ്ങളുടെ പ്രൊഫൈലിൽ ബന്ധുക്കളെ ചേർത്തിട്ടില്ല.'));
      }
      const display: SkillDisplay = { kind: 'contacts', items: items.map((r) => ({ id: r.member_id, name: r.name, note: relationIn(lang, r) })) };
      return say(items.slice(0, 12).map((r) => `${r.name}, ${relationIn(lang, r)}`).join('. ') + '.', [display]);
    }
    case 'notifications': {
      const result: any = await runSkill('read_notifications', {}, local);
      const items: any[] = result.data?.items || [];
      if (!items.length) return say(t(lang, 'You have no notifications.', 'നോട്ടിഫിക്കേഷനുകളൊന്നുമില്ല.'));
      return say(items.slice(0, 5).map((n) => `${n.title}. ${n.text}`).join(' '), shown(result));
    }
    case 'read_screen': {
      const result: any = await runSkill('read_screen', {}, local);
      const body = String(result.data?.text || '').split('\n').filter((line) => line.trim().length > 2).slice(0, 16).join('. ');
      return say(body ? `${result.data.screen}. ${body.slice(0, 1200)}` : t(lang, 'This screen is empty.', 'ഈ സ്ക്രീൻ ശൂന്യമാണ്.'));
    }
    case 'read_posts':
      return readPosts(intent.all, local, lang);
    case 'like_latest': {
      const feed: any = await runSkill('read_feed', { count: 5 }, local);
      const post = (feed.data?.posts || []).find((p: any) => p.kind === 'post');
      if (!post) return say(t(lang, 'There is no post to like.', 'ലൈക്ക് ചെയ്യാൻ പോസ്റ്റില്ല.'));
      await runSkill('like_post', { post_id: post.post_id }, local);
      return say(t(lang, `Liked ${post.by}'s post.`, `${post.by}-ന്റെ പോസ്റ്റ് ലൈക്ക് ചെയ്തു.`));
    }
    case 'play_video': {
      const feed: any = await runSkill('read_feed', { count: 10 }, local);
      const post = (feed.data?.posts || []).find((p: any) => p.videos > 0);
      if (!post) return say(t(lang, 'There are no videos in the feed.', 'ഫീഡിൽ വീഡിയോകളൊന്നുമില്ല.'));
      await runSkill('play_video', { post_id: post.post_id }, local);
      return say(t(lang, `Playing ${post.by}'s video.`, `${post.by}-ന്റെ വീഡിയോ പ്ലേ ചെയ്യുന്നു.`));
    }
    case 'events':
      return readEvents(intent.when, local, lang);
    case 'announcements': {
      const result: any = await runSkill('read_announcements', { count: intent.all ? 10 : 3 }, local);
      const items: any[] = result.data?.announcements || [];
      if (!items.length) return say(t(lang, 'There are no announcements.', 'അറിയിപ്പുകളൊന്നുമില്ല.'));
      return say(items.map((a) => `${a.title ? `${a.title}. ` : ''}${a.text}`).join(' '), shown(result));
    }
    case 'open': {
      const screen = SCREENS.find((s) => s.key === intent.screen);
      if (!screen) break;
      const date = intent.screen === 'calendar' ? ymd(intent.when) : null;
      if (date) await runSkill('open_calendar_date', { date }, local);
      else await runSkill('open_screen', { screen: screen.key }, local);
      return say(t(lang, `Opened ${screen.title}.`, `${screen.titleMl} തുറന്നു.`));
    }
    case 'assistant_off': {
      const result: any = await runSkill('turn_off_assistant', {}, local);
      if (result.data?.declined) return say(t(lang, 'Okay, I’ll stay.', 'ശരി, ഞാൻ ഇവിടെത്തന്നെയുണ്ട്.'));
      return say(t(lang, 'Turning off. To bring me back, open My Profile and switch on Sahayi assistant.', 'ഓഫ് ചെയ്യുന്നു. തിരികെ വേണമെങ്കിൽ My Profile തുറന്ന് സഹായി ഓണാക്കൂ.'));
    }
    case 'add_to_home_screen': {
      const result: any = await runSkill('add_to_home_screen', {}, local);
      if (result.data?.already) return say(t(lang, 'You opened the app from its home-screen icon, so it is already there.', 'ഹോം സ്ക്രീനിലെ ഐക്കണിൽ നിന്നാണ് ആപ്പ് തുറന്നത്, അതിനാൽ അത് ഇതിനകം അവിടെയുണ്ട്.'));
      return say(t(lang, 'Tap “Add to home screen” and follow the steps.', '“Add to home screen” അമർത്തി കാണിക്കുന്ന പടികൾ ചെയ്യൂ.'));
    }
    case 'member_info':
      return memberInfo(intent.name, intent.field, local, lang);
    case 'find': {
      const result: any = await runSkill('find_member', { name: intent.name }, local);
      const members: any[] = result.data?.members || [];
      const said = nameWithoutEndings(intent.name);
      if (!members.length) return say(t(lang, `I couldn't find anyone called ${said}.`, `${said} എന്ന പേരിൽ ആരെയും കണ്ടില്ല.`));
      return say(
        members.length === 1
          ? t(lang, `${members[0].name}${members[0].house ? `, from ${members[0].house}` : ''}. Tap Call to phone them.`, `${members[0].name}${members[0].house ? `, ${members[0].house}` : ''}. വിളിക്കാൻ ‘വിളിക്കുക’ അമർത്തൂ.`)
          : t(lang, `I found ${members.length} people.`, `${members.length} പേരെ കണ്ടു.`),
        shown(result),
      );
    }
    default:
      break;
  }
  return say(t(lang, `Sorry, I didn't understand. ${helpText('en')}`, `ക്ഷമിക്കണം, മനസ്സിലായില്ല. ${helpText('ml')}`));
};
