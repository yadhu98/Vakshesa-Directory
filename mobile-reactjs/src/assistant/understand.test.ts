import { extractName, isNo, isYes, understand } from './understand';
import { nameScore } from './text';
import { phon } from './lexicon';
import { answerInApp } from './inApp';

const cases: Array<[string, Partial<ReturnType<typeof understand>>]> = [
  // Opening screens — English, Malayalam, Manglish, mixed
  ['open family tree', { type: 'open', screen: 'family_tree' }],
  ['family tree തുറക്കൂ', { type: 'open', screen: 'family_tree' }],
  ['ഫാമിലി ട്രീ തുറക്കൂ', { type: 'open', screen: 'family_tree' }],
  ['family tree onnu thurakku', { type: 'open', screen: 'family_tree' }],
  ['വംശാവലി കാണിക്കൂ', { type: 'open', screen: 'family_tree' }],
  ['ente family tree kaanikku', { type: 'open', screen: 'family_tree' }],
  ['tree', { type: 'open', screen: 'family_tree' }],
  ['feed open ചെയ്യൂ', { type: 'open', screen: 'feed' }],
  ['ഫീഡ് തുറക്ക്', { type: 'open', screen: 'feed' }],
  ['directory', { type: 'open', screen: 'directory' }],
  ['ഡയറക്ടറി തുറക്കൂ', { type: 'open', screen: 'directory' }],
  ['members list kanikku', { type: 'open', screen: 'directory' }],
  ['അംഗങ്ങളുടെ ലിസ്റ്റ് കാണിക്കൂ', { type: 'open', screen: 'directory' }],
  ['calendar', { type: 'open', screen: 'calendar' }],
  ['കലണ്ടർ തുറക്കൂ', { type: 'open', screen: 'calendar' }],
  ['open my profile', { type: 'open', screen: 'my_profile' }],
  ['എന്റെ പ്രൊഫൈൽ', { type: 'open', screen: 'my_profile' }],
  ['profile onnu open aakku', { type: 'open', screen: 'my_profile' }],
  ['change password', { type: 'open', screen: 'change_password' }],
  ['പാസ്‌വേഡ് മാറ്റണം', { type: 'open', screen: 'change_password' }],
  ['home page', { type: 'open', screen: 'home' }],
  ['സ്ഥാനികളെ കാണിക്കൂ', { type: 'open', screen: 'home' }],
  ['open announcements', { type: 'open', screen: 'announcements' }],
  // Questions about a member — the name must not include the question words
  ['മീര ഏത് വീട്ടിലെ ആണ്', { type: 'member_info', name: 'മീര', field: 'house' }],
  ['മീര ഏത് വീട്ടിലെ ആണ്?', { type: 'member_info', name: 'മീര', field: 'house' }],
  ['മീര ഏത് കോവിലകത്തെ ആണ്', { type: 'member_info', name: 'മീര', field: 'house' }],
  ['മീര കെസി ഏത് തറവാട്ടിലെ ആണ്', { type: 'member_info', name: 'മീര കെസി', field: 'house' }],
  ['ഏത് വീട്ടിലെ ആണ് മീര', { type: 'member_info', name: 'മീര', field: 'house' }],
  ['മീരയുടെ വീട് ഏതാണ്', { type: 'member_info', name: 'മീരയുടെ', field: 'house' }],
  ['meera ethu veettile aanu', { type: 'member_info', name: 'meera', field: 'house' }],
  ['meera evidunna', { type: 'member_info', name: 'meera', field: 'house' }],
  ['Meera is from which house', { type: 'member_info', name: 'Meera', field: 'house' }],
  ['which kovilakam is Arjun from', { type: 'member_info', name: 'Arjun', field: 'house' }],
  ['where is Anil from', { type: 'member_info', name: 'Anil', field: 'house' }],
  ['Meera house ഏതാ', { type: 'member_info', name: 'Meera', field: 'house' }],
  ['മീരയുടെ നമ്പർ', { type: 'member_info', name: 'മീരയുടെ', field: 'phone' }],
  ['മീരയുടെ ഫോൺ നമ്പർ എത്രയാണ്', { type: 'member_info', name: 'മീരയുടെ', field: 'phone' }],
  ["what is Meera's phone number", { type: 'member_info', name: 'Meera', field: 'phone' }],
  ['Hareesh number tharu', { type: 'member_info', name: 'Hareesh', field: 'phone' }],
  ['ഹരീഷിനെ നമ്പർ തരുമോ', { type: 'member_info', name: 'ഹരീഷിനെ', field: 'phone' }],
  ['ഹരീഷിന്റെ നമ്പർ ഒന്ന് തരാമോ', { type: 'member_info', name: 'ഹരീഷിന്റെ', field: 'phone' }],
  ['ഹരീഷിന്റെ ഫോൺ നമ്പർ പറയൂ', { type: 'member_info', name: 'ഹരീഷിന്റെ', field: 'phone' }],
  ['hareeshinte number onnu tharumo', { type: 'member_info', name: 'hareeshinte', field: 'phone' }],
  ['അർജുന്റെ ജോലി എന്താണ്', { type: 'member_info', name: 'അർജുന്റെ', field: 'job' }],
  ['what does Arjun do for work', { type: 'member_info', name: 'Arjun', field: 'job' }],
  ['മീരയുടെ പിറന്നാൾ എപ്പോഴാണ്', { type: 'member_info', name: 'മീരയുടെ', field: 'birthday' }],
  ['how old is Anu', { type: 'member_info', name: 'Anu', field: 'birthday' }],
  ['മീര എവിടെയാണ് താമസം', { type: 'member_info', name: 'മീര', field: 'address' }],
  ['where does Satheesh live', { type: 'member_info', name: 'Satheesh', field: 'address' }],
  // …and these are still what they were
  ['മീരയുടെ ഫോണിൽ വിളിക്കൂ', { type: 'call', name: 'മീരയുടെ' }],
  ['അനുവിനെ വിളിക്കൂ', { type: 'call', name: 'അനുവിനെ' }],
  ['ഏട്ടനെ വിളിക്കൂ', { type: 'call', kin: ['brother', 'sibling'] }],
  ['call Meera on her phone number', { type: 'call' }],
  ['ഇന്ന് ആരുടെ പിറന്നാൾ ആണ്', { type: 'events', when: 'today' }],
  ['kovilakam kanikku', { type: 'open', screen: 'home' }],
  ['മീര ആരാണ്', { type: 'find', name: 'മീര' }],
  ['who is Anil Kumar', { type: 'find', name: 'Anil Kumar' }],
  ['Mankada kovilakam ethra perundu', { type: 'open', screen: 'home' }],
  ['call Anu', { type: 'call', name: 'Anu' }],
  // Turning the assistant off
  ['സഹായി ഓഫ് ചെയ്യൂ', { type: 'assistant_off' }],
  ['sahayi off aakku', { type: 'assistant_off' }],
  ['turn off the assistant', { type: 'assistant_off' }],
  ['hide the AI', { type: 'assistant_off' }],
  ['എനിക്ക് സഹായി വേണ്ട', { type: 'assistant_off' }],
  ['സഹായിക്കൂ', { type: 'help' }],
  // Reading posts
  ['Read all the feeds', { type: 'read_posts', all: true }],
  ['read the latest posts', { type: 'read_posts', all: false }],
  ['പുതിയ പോസ്റ്റുകൾ വായിക്കൂ', { type: 'read_posts' }],
  ['എല്ലാ പോസ്റ്റും വായിക്കൂ', { type: 'read_posts', all: true }],
  ['feed vaayikku', { type: 'read_posts' }],
  ['feed onnu vayichu tharu', { type: 'read_posts' }],
  ['എന്താ വിശേഷം', { type: 'read_posts' }],
  ['puthiya post enthenkilum undo', { type: 'read_posts' }],
  ['റീഡ് ഓൾ ദ ഫീഡ്സ്', { type: 'read_posts', all: true }],
  ['ഫീഡ് മുഴുവൻ വായിക്കൂ', { type: 'read_posts', all: true }],
  ['like the latest post', { type: 'like_latest' }],
  ['video play ചെയ്യൂ', { type: 'play_video' }],
  // Events
  ['upcoming events', { type: 'events', when: 'upcoming' }],
  ['what events are there today', { type: 'events', when: 'today' }],
  ['ഇന്ന് എന്തെങ്കിലും പരിപാടി ഉണ്ടോ', { type: 'events', when: 'today' }],
  ['naale enthenkilum function undo', { type: 'events', when: 'tomorrow' }],
  ['ഈ ആഴ്ചത്തെ പരിപാടികൾ', { type: 'events', when: 'this_week' }],
  ['അടുത്ത കല്യാണം എന്നാണ്', { type: 'events' }],
  ['read announcements', { type: 'announcements' }],
  ['പുതിയ അറിയിപ്പുകൾ വായിക്കൂ', { type: 'announcements' }],
  // Calling
  ['call Meera KC', { type: 'call', name: 'Meera KC' }],
  ['മീര കെസിഎ വിളിക്കൂ', { type: 'call' }],
  ['Meera KC ye vilikku', { type: 'call' }],
  ['Arjunine onnu vilikkamo', { type: 'call' }],
  ['അർജുനെ വിളിക്ക്', { type: 'call' }],
  ['അച്ഛനെ വിളിക്കൂ', { type: 'call', kin: ['father', 'parent'] }],
  ['call my mother', { type: 'call', kin: ['mother', 'parent'] }],
  ['ammaye vilikku', { type: 'call', kin: ['mother', 'parent'] }],
  ['അമ്മാവനെ വിളിക്കൂ', { type: 'call', kin: ['uncle'] }],
  ['phone ചെയ്യൂ Rahul', { type: 'call' }],
  // Family
  ['who is my father', { type: 'relatives', kin: ['father', 'parent'] }],
  ['എന്റെ ബന്ധുക്കൾ ആരൊക്കെ', { type: 'relatives' }],
  ['എന്റെ മക്കൾ', { type: 'relatives' }],
  // Finding
  ['find Arjun', { type: 'find', name: 'Arjun' }],
  ['Meera evide', { type: 'find' }],
  ['അർജുൻ ആരാണ്', { type: 'find' }],
  ['Meera KC', { type: 'find' }],
  // Settings and others
  ['dark mode', { type: 'theme', mode: 'dark' }],
  ['ഡാർക്ക് മോഡ് ആക്കൂ', { type: 'theme', mode: 'dark' }],
  ['light mode on', { type: 'theme', mode: 'light' }],
  ['malayalathil samsarikku', { type: 'language', language: 'ml' }],
  ['speak english', { type: 'language', language: 'en' }],
  ['logout', { type: 'sign_out' }],
  ['go back', { type: 'back' }],
  ['തിരിച്ചു പോ', { type: 'back' }],
  ['ഈ പേജിൽ എന്താണ്', { type: 'read_screen' }],
  ['what is on this screen', { type: 'read_screen' }],
  ['read this', { type: 'read_screen' }],
  ['notifications', { type: 'notifications' }],
  ['എനിക്ക് എന്തെങ്കിലും മെസ്സേജ് ഉണ്ടോ', { type: 'notifications' }],
  ['help', { type: 'help' }],
  ['add to home screen', { type: 'add_to_home_screen' }],
  ['ഹോം സ്ക്രീനിൽ ചേർക്കൂ', { type: 'add_to_home_screen' }],
  ['app home screenil add cheyyu', { type: 'add_to_home_screen' }],
  ['shortcut undakku', { type: 'add_to_home_screen' }],
  ['ആപ്പ് ഇൻസ്റ്റാൾ ചെയ്യൂ', { type: 'add_to_home_screen' }],
  ['install the app', { type: 'add_to_home_screen' }],
  ['home page', { type: 'open', screen: 'home' }],
  ['എന്തൊക്കെ ചെയ്യാൻ പറ്റും', { type: 'help' }],
];

describe('understand', () => {
  it.each(cases)('%s', (text, expected) => {
    expect(understand(text)).toMatchObject(expected);
  });
});

describe('admin screens', () => {
  it.each([
    ['open gemini key settings', 'admin_assistant'],
    ['gemini key', 'admin_assistant'],
    ['ജെമിനി കീ തുറക്കൂ', 'admin_assistant'],
    ['gemini key onnu kaanikku', 'admin_assistant'],
    ['api key settings open cheyyu', 'admin_assistant'],
    ['എപിഐ കീ കാണിക്കൂ', 'admin_assistant'],
  ])('%s', (text, screen) => expect(understand(text, true)).toMatchObject({ type: 'open', screen }));
  it('keeps admin screens from members', () => {
    expect(understand('gemini key', false)).not.toMatchObject({ type: 'open', screen: 'admin_assistant' });
  });
});

describe('names', () => {
  it('finds the name in a call request', () => {
    expect(extractName('call Meera KC please')).toBe('Meera KC');
    expect(extractName('മീര കെസിഎ വിളിക്കൂ')).toBe('മീര കെസിഎ');
    expect(extractName('Meera KC ye vilikku')).toBe('Meera KC');
    expect(extractName('യദുവിനെ വിളിക്കൂ')).toBe('യദുവിനെ');
    expect(understand('യദുവിനെ വിളിക്കൂ')).toMatchObject({ type: 'call', name: 'യദുവിനെ' });
    expect(understand('Yadhuvine onnu vilikku')).toMatchObject({ type: 'call', name: 'Yadhuvine' });
  });
  it.each([
    ['മീര കെസിഎ', 'Meera KC'],
    ['മീര കെ സി', 'Meera KC'],
    ['meera k c', 'Meera KC'],
    ['Meera KCye', 'Meera KC'],
    ['മീര', 'Meera KC'],
    ['അർജുനെ', 'Arjun KC'],
    ['Arjunine', 'Arjun KC'],
    ['ഹരികൃഷ്ണൻ', 'Harikrishnan Test'],
    ['രാഹുൽ', 'Rahul MC'],
    ['ദേവിക', 'Devika Varma'],
    ['യദുവിനെ', 'Yadhu Krishnan'],
    ['യദു', 'Yadhu Krishnan'],
    ['Yadhuvine', 'Yadhu Krishnan'],
    ['യദുകൃഷ്ണനെ', 'Yadhu Krishnan'],
    ['ലക്ഷ്മിയെ', 'Lakshmi Varma'],
    ['ഹരികൃഷ്ണന്റെ', 'Harikrishnan Test'],
    ['സതീശനെ', 'Satheesh Kumar'],
    ['സതീശനെ', 'Satheeshan Nair'],
    ['സതീഷിനെ', 'Satheesh Kumar'],
    ['Satheeshane', 'Satheesh Kumar'],
    ['Satheeshine', 'Satheesh Kumar'],
    ['സതീശൻ', 'Satheesh Kumar'],
    ['ഹരീഷിനെ', 'Hareesh Kumar'],
    ['ഹരീഷിനെ', 'Harish'],
    ['ഹരീഷിന്റെ', 'Hareesh Kumar'],
    ['ഹരീഷിനോട്', 'Hareesh Kumar'],
    ['Hareeshine', 'Hareesh Kumar'],
    ['അനിലിനെ', 'Anil Kumar'],
    ['ഗൗതമിനെ', 'Gautham Raja'],
    ['ആനന്ദിനെ', 'Anand MC'],
    ['ലതികയെ', 'Lathika Varma'],
    ['മകളെ', 'Makal Test'],
  ])('%s ≈ %s', (spoken, name) => {
    expect(nameScore(spoken, name)).toBeGreaterThan(0.45);
  });
  it.each([
    ['Meera', 'Arjun KC'],
    ['അർജുൻ', 'Anjali MC'],
    ['Rahul', 'Kiran Raja'],
  ])('%s is not %s', (spoken, name) => {
    expect(nameScore(spoken, name)).toBe(0);
  });
  it('prefers the full match', () => {
    expect(nameScore('മീര കെസിഎ', 'Meera KC')).toBeGreaterThan(nameScore('മീര കെസിഎ', 'Meera Varma'));
    expect(nameScore('അർജുന്റെ', 'Gautham Raja')).toBe(0);
    expect(nameScore('അർജുന്റെ', 'Arjun KC')).toBeGreaterThan(0.45);
  });
});

it('shows names without endings', () => {
  const { nameWithoutEndings } = require('./text');
  expect(nameWithoutEndings('യദുവിനെ')).toBe('യദു');
  expect(nameWithoutEndings('Arjunine')).toBe('Arjun');
  expect(nameWithoutEndings('മീരയെ')).toBe('മീര');
  expect(nameWithoutEndings('സതീശനെ')).toBe('സതീശൻ');
  expect(nameWithoutEndings('അർജുനെ')).toBe('അർജുൻ');
  expect(nameWithoutEndings('ഹരീഷിനെ')).toBe('ഹരീഷ്');
  expect(nameWithoutEndings('ഹരീഷിന്റെ')).toBe('ഹരീഷ്');
  expect(nameWithoutEndings('ഹരീഷും')).toBe('ഹരീഷ്');
  expect(nameWithoutEndings('അനിലിനെ')).toBe('അനിൽ');
  expect(nameWithoutEndings('ഗൗതമിനെ')).toBe('ഗൗതം');
  expect(nameWithoutEndings('ആനന്ദിനെ')).toBe('ആനന്ദ്');
});

describe('yes / no', () => {
  it.each(['yes', 'ശരി', 'sheri', 'ok', 'വിളിക്കൂ', 'athe', 'ഉം'])('%s is yes', (t) => expect(isYes(t)).toBe(true));
  it.each(['no', 'വേണ്ട', 'venda', 'cancel', 'ഇല്ല'])('%s is no', (t) => expect(isNo(t)).toBe(true));
});

describe('phon', () => {
  it('treats spellings alike', () => {
    expect(phon('vilikku')).toBe(phon('വിളിക്കൂ'));
    expect(phon('feed')).toBe(phon('ഫീഡ്'));
    expect(phon('family tree')).toBe(phon('ഫാമിലി ട്രീ'));
    expect(phon('post')).toBe(phon('പോസ്റ്റ്'));
  });
});

describe('language', () => {
  const { detectLanguage } = require('./lexicon');
  it.each([
    ['Read all the feeds', 'en'],
    ['call Meera KC', 'en'],
    ['open family tree', 'en'],
    ['റീഡ് ഓൾ ദ ഫീഡ്സ്', 'en'],
    ['ഓപ്പൺ ഫാമിലി ട്രീ', 'en'],
    ['family tree തുറക്കൂ', 'ml'],
    ['മീര കെസിഎ വിളിക്കൂ', 'ml'],
    ['Meera KC ye vilikku', 'ml'],
    ['feed onnu vaayikku', 'ml'],
    ['എന്താ വിശേഷം', 'ml'],
    ['ഇന്ന് പരിപാടി ഉണ്ടോ', 'ml'],
    ['ammaye vilikku', 'ml'],
    ['who is my father', 'en'],
  ])('%s → %s', (text, lang) => expect(detectLanguage(text)).toBe(lang));

  it('treats Manglish questions as Malayalam', () => {
    const { detectLanguage } = require('./lexicon');
    for (const q of ['Mankada kovilakathil ethra perundu?', 'meera ethu veettile aanu', 'Hareesh number tharumo', 'meera evidunna']) expect(detectLanguage(q)).toBe('ml');
    for (const q of ['How many members are in Mankada?', 'Read all the feeds', 'Meera is from which house']) expect(detectLanguage(q)).toBe('en');
  });
  it('understands language requests', () => {
    expect(understand('reply in whichever language I use')).toMatchObject({ type: 'language', language: 'auto' });
    expect(understand('English-ൽ പറയൂ')).toMatchObject({ type: 'language', language: 'en' });
    expect(understand('മലയാളത്തിൽ പറയൂ')).toMatchObject({ type: 'language', language: 'ml' });
  });
});

describe('answered in the app, without the AI', () => {
  it.each([
    'മീര ഏത് വീട്ടിലെ ആണ്', 'ഹരീഷിനെ വിളിക്കൂ', 'ഹരീഷിനെ നമ്പർ തരുമോ', 'family tree തുറക്കൂ', 'Read all the feeds',
    'അടുത്ത പരിപാടി എന്നാണ്', 'dark mode', 'അച്ഛനെ വിളിക്കൂ',
  ])('%s', (text) => expect(answerInApp(text, false)).toBe(true));
  it.each([
    'Read all the feeds and like the one about Onam', 'avale vilikku', 'call her', 'Meera and Arjun are related how?',
    'Mankada kovilakathil ethra perundu?', 'how many members are there', 'what should I wear for the Onam sadya', 'ഓണസദ്യക്ക് എന്ത് ധരിക്കണം', 'ഈ പേജിൽ എന്താണ്', 'ഫീഡ് വായിച്ചിട്ട് ആദ്യത്തെ പോസ്റ്റ് ലൈക്ക് ചെയ്യൂ, എന്നിട്ട് മീരയെ വിളിക്കൂ',
  ])('%s goes to the AI', (text) => expect(answerInApp(text, false)).toBe(false));
});
