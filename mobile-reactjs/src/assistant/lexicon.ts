import { transliterate } from './text';

/**
 * How members actually talk to the assistant: English, Malayalam, and the everyday
 * mix of both ("Manglish") — in Malayalam script ("ഫാമിലി ട്രീ തുറക്കൂ"), in English
 * letters ("family tree onnu thurakku") or half and half ("feed open ചെയ്യൂ").
 *
 * Every word below is reduced to a rough sound-key by `phon`, so spellings that sound
 * alike match: vilikku = vilikkoo = vilik = വിളിക്കൂ, feed = ഫീഡ്, family = ഫാമിലി.
 * Add new words in whichever script people use; no need to list spelling variants
 * that differ only by doubled letters or long vowels.
 *
 * When you add a feature, add the words people would use for it here.
 */

/** Sound-key: Malayalam → English letters, then spelling differences flattened. */
export const phon = (input: string): string => {
  let s = transliterate(String(input || '').toLowerCase())
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');
  s = s
    .replace(/ph/g, 'f')
    .replace(/aa/g, 'a').replace(/ee/g, 'i').replace(/oo/g, 'u').replace(/ou/g, 'u')
    .replace(/y\b/g, 'i')
    .replace(/th/g, 't').replace(/dh/g, 'd').replace(/kh/g, 'k').replace(/gh/g, 'g').replace(/bh/g, 'b').replace(/jh/g, 'j')
    .replace(/sh/g, 's').replace(/zh/g, 'l').replace(/ck/g, 'k').replace(/q/g, 'k').replace(/w/g, 'v').replace(/z/g, 's').replace(/x/g, 'ks')
    .replace(/chh|ch/g, '\u0001').replace(/c/g, 'k').replace(/\u0001/g, 'c')
    .replace(/([a-z])\1+/g, '$1')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  return s;
};

const keys = (words: string[]) => Array.from(new Set(words.map(phon).filter(Boolean)));

/* ---------------- Verbs ---------------- */

/** Open / show / go to. Matched as word beginnings, so every ending counts. */
export const OPEN = keys([
  'open', 'opan', 'ഓപ്പൺ', 'ഓപ്പണ്', 'turak', 'turan', 'തുറക്ക്', 'തുറക്കൂ', 'തുറന്ന്', 'തുറക്കാമോ', 'തുറക്കണം', 'thurakk', 'thurann',
  'show', 'ഷോ', 'kanik', 'കാണിക്ക്', 'കാണിക്കൂ', 'കാണിച്ചു', 'kaanich', 'kanan', 'കാണണം', 'കാണട്ടെ', 'kaanatte',
  'go to', 'goto', 'take me', 'go', 'പോ', 'പോകൂ', 'പോകാം', 'pok', 'poyi', 'kondupo', 'കൊണ്ടുപോ', 'എടുക്ക്', 'എടുക്കൂ', 'edukk', 'eduk', 'edu',
  'launch', 'start', 'display', 'see', 'view', 'nokk', 'നോക്ക്', 'നോക്കട്ടെ', 'നോക്കണം', 'akk', 'ആക്ക്', 'ആക്കൂ', 'aakku', 'ചെല്ല്', 'chell',
]);

/** Read aloud / tell. */
export const READ = keys([
  'read', 'റീഡ്', 'vayik', 'vayich', 'വായിക്ക്', 'വായിക്കൂ', 'വായിച്ചു', 'വായിക്കാമോ', 'വായിച്ച്',
  'kelpik', 'കേൾപ്പിക്ക്', 'കേൾപ്പിക്കൂ', 'kelkan', 'കേൾക്കണം', 'കേൾക്കട്ടെ', 'kelkatte',
  'tell', 'ടെൽ', 'say', 'സേ', 'speak out', 'para', 'parayu', 'paranj', 'പറ', 'പറയൂ', 'പറയ്', 'പറഞ്ഞു', 'പറഞ്ഞുതരൂ', 'paranju tharu', 'parayamo',
  'what', 'whats', 'enta', 'enthu', 'എന്താ', 'എന്താണ്', 'എന്ത്', 'entha', 'enthokke', 'എന്തൊക്കെ', 'any', 'ഉണ്ടോ', 'undo',
]);

/** Phone someone. */
export const CALL = keys([
  'call', 'കോൾ', 'കാൾ', 'vilik', 'vilic', 'vili', 'വിളിക്ക്', 'വിളിക്കൂ', 'വിളിക്കുക', 'വിളിച്ചു', 'വിളിക്കാമോ', 'വിളിക്കണം', 'വിളി',
  'phone', 'ഫോൺ', 'dial', 'ഡയൽ', 'ring', 'റിങ്', 'connect', 'കണക്ട്',
]);

/** Find a person. */
export const FIND = keys([
  'find', 'ഫൈൻഡ്', 'search', 'സെർച്ച്', 'സേർച്ച്', 'look for', 'look up', 'locate', 'tiray', 'tiranj', 'തിരയ്', 'തിരയൂ', 'തിരഞ്ഞ്', 'thirayu', 'thiranj',
  'kandupid', 'കണ്ടുപിടിക്ക്', 'കണ്ടുപിടിക്കൂ', 'kandupidikk', 'evide', 'എവിടെ', 'who is', 'whos', 'where is', 'ആരാണ്', 'arane', 'aaranu', 'arokke', 'ആരൊക്കെ', 'aranu',
  'details', 'ഡീറ്റെയിൽസ്', 'ഡീറ്റെയിൽ', 'info', 'about', 'പറ്റി', 'patti', 'kurich', 'കുറിച്ച്',
]);

export const BACK = keys(['back', 'ബാക്ക്', 'go back', 'tiric', 'തിരിച്ച്', 'തിരിച്ചു പോ', 'തിരികെ', 'thirike', 'thirich', 'pinot', 'പിന്നോട്ട്', 'previous', 'മുമ്പത്തെ', 'munpathe', 'close', 'ക്ലോസ്', 'അടയ്ക്ക്', 'adaykk', 'adakk']);
export const LIKE = keys(['like', 'ലൈക്ക്', 'ലൈക്', 'ishtam', 'ഇഷ്ടം', 'ഇഷ്ടപ്പെട്ടു']);
export const PLAY = keys(['play', 'പ്ലേ', 'kali', 'start the video', 'video kanik', 'വീഡിയോ കാണിക്ക്']);
export const VIDEO = keys(['video', 'വീഡിയോ', 'വിഡിയോ', 'clip', 'ക്ലിപ്പ്', 'youtube', 'യൂട്യൂബ്']);
export const HELP = keys(['help', 'ഹെൽപ്പ്', 'ഹെല്പ്', 'sahayam', 'സഹായം', 'sahayik', 'സഹായിക്ക്', 'what can you do', 'how to use', 'how do i', 'എങ്ങനെ ഉപയോഗിക്കാം', 'engane', 'എങ്ങനെ', 'enthokke cheyyan', 'എന്തൊക്കെ ചെയ്യാൻ പറ്റും', 'എന്ത് ചെയ്യാൻ പറ്റും', 'what all']);
export const SIGN_OUT = keys(['sign out', 'signout', 'log out', 'logout', 'ലോഗൗട്ട്', 'ലോഗ് ഔട്ട്', 'സൈൻ ഔട്ട്', 'exit app', 'പുറത്ത് കടക്ക്', 'purath kadakk']);
export const DARK = keys(['dark', 'ഡാർക്ക്', 'night mode', 'നൈറ്റ് മോഡ്', 'black mode', 'കറുപ്പ്', 'karupp', 'irutt', 'ഇരുട്ട്', 'ഇരുണ്ട']);
export const LIGHT = keys(['light mode', 'light theme', 'ലൈറ്റ് മോഡ്', 'ലൈറ്റ്', 'day mode', 'ഡേ മോഡ്', 'white mode', 'വെളുപ്പ്', 'velupp', 'velicham', 'വെളിച്ചം', 'bright']);
export const THEME = keys(['mode', 'മോഡ്', 'theme', 'തീം', 'colour', 'color', 'കളർ', 'niram', 'നിറം', 'screen']);
export const SPEAK_ML = keys(['malayalam', 'മലയാളം', 'മലയാളത്തിൽ', 'malayalathil', 'malayalatil']);
export const SPEAK_EN = keys(['english', 'ഇംഗ്ലീഷ്', 'ഇംഗ്ലീഷിൽ', 'englishil', 'inglish']);
/** "Reply in whichever language I use." */
export const SPEAK_AUTO = keys(['auto', 'automatic', 'ഓട്ടോ', 'ഓട്ടോമാറ്റിക്', 'any language', 'both languages', 'രണ്ടും', 'randum', 'whichever language', 'same language', 'ഞാൻ പറയുന്ന ഭാഷയിൽ', 'njan parayunna bhashayil']);
export const LANG_VERB = keys(['speak', 'talk', 'reply', 'answer', 'use', 'switch', 'change', 'samsarik', 'സംസാരിക്ക്', 'സംസാരിക്കൂ', 'parayu', 'പറയൂ', 'marupadi', 'മറുപടി', 'matt', 'മാറ്റ്', 'aakk', 'ആക്ക്', 'venam', 'വേണം', 'mati', 'മതി']);
export const READ_SCREEN = keys([
  'this screen', 'the screen', 'on screen', 'screen', 'സ്ക്രീൻ', 'സ്ക്രീനിൽ', 'this page', 'page', 'പേജ്', 'പേജിൽ', 'ee page', 'ഈ പേജ്', 'here', 'ivide', 'ഇവിടെ', 'ithil', 'ഇതിൽ', 'this', 'ith', 'ഇത്',
]);

/** Confirmation answers. */
export const YES = keys(['yes', 'yeah', 'yep', 'yup', 'ok', 'okay', 'okey', 'ഓക്കെ', 'ഓകെ', 'sure', 'do it', 'go ahead', 'correct', 'കറക്ട്', 'right', 'sari', 'sheri', 'ശരി', 'athe', 'അതെ', 'aa', 'ആ', 'um', 'ഉം', 'uvv', 'ഉവ്വ്', 'venam', 'വേണം', 'cheyy', 'ചെയ്യൂ', 'ചെയ്തോ', 'vilikk', 'വിളിക്കൂ', 'pinne', 'theerchayayum', 'തീർച്ചയായും', 'mathi', 'kuzhappamilla', 'കുഴപ്പമില്ല']);
export const NO = keys(['no', 'nope', 'nah', 'dont', "don't", 'cancel', 'ക്യാൻസൽ', 'stop', 'സ്റ്റോപ്പ്', 'venda', 'vendaa', 'വേണ്ട', 'വേണ്ടാ', 'illa', 'ഇല്ല', 'nirth', 'നിർത്ത്', 'നിർത്തൂ', 'radd', 'റദ്ദാക്ക്', 'pinne mathi', 'പിന്നെ മതി', 'later', 'wait', 'nil', 'നിൽക്ക്']);

/* ---------------- Things on screens ---------------- */

export interface ScreenWords { key: string; words: string[] }

/** Words for each screen, used for "open X" and for working out what a request is about. */
export const SCREEN_WORDS: ScreenWords[] = [
  { key: 'feed', words: keys(['feed', 'ഫീഡ്', 'news feed', 'ന്യൂസ് ഫീഡ്', 'timeline', 'ടൈംലൈൻ', 'wall', 'വാൾ', 'post', 'posts', 'പോസ്റ്റ്', 'പോസ്റ്റുകൾ', 'പോസ്റ്റുകള്', 'update', 'updates', 'അപ്ഡേറ്റ്', 'news', 'ന്യൂസ്', 'varta', 'വാർത്ത', 'വാർത്തകൾ', 'visesham', 'vishesham', 'വിശേഷം', 'വിശേഷങ്ങൾ', 'photo', 'photos', 'ഫോട്ടോ', 'ഫോട്ടോസ്', 'picture', 'pictures', 'pic', 'pics', 'chithram', 'ചിത്രം', 'ചിത്രങ്ങൾ', 'padam', 'പടം', 'പടങ്ങൾ', 'video', 'videos', 'വീഡിയോ', 'വീഡിയോകൾ'] ) },
  { key: 'directory', words: keys(['directory', 'ഡയറക്ടറി', 'ഡയറക്റ്ററി', 'members', 'member list', 'member', 'മെമ്പർ', 'മെമ്പർമാർ', 'മെമ്പേഴ്സ്', 'angam', 'angangal', 'അംഗം', 'അംഗങ്ങൾ', 'അംഗങ്ങളുടെ ലിസ്റ്റ്', 'contacts', 'contact', 'കോൺടാക്ട്', 'കോണ്ടാക്ട്', 'phone numbers', 'phone book', 'ഫോൺ നമ്പറുകൾ', 'people', 'aalukal', 'ആളുകൾ', 'ആൾക്കാർ', 'everyone', 'ellavarum', 'എല്ലാവരും', 'എല്ലാവരെയും', 'list', 'ലിസ്റ്റ്']) },
  { key: 'calendar', words: keys(['calendar', 'calender', 'കലണ്ടർ', 'കലെണ്ടർ', 'കലന്‍ഡര്‍', 'dates', 'date', 'തീയതി', 'thiyathi', 'ഡേറ്റ്', 'schedule', 'ഷെഡ്യൂൾ']) },
  { key: 'events', words: keys(['event', 'events', 'ഇവന്റ്', 'ഇവന്റുകൾ', 'ഈവന്റ്', 'programme', 'program', 'programs', 'പ്രോഗ്രാം', 'paripadi', 'പരിപാടി', 'പരിപാടികൾ', 'chadang', 'ചടങ്ങ്', 'ചടങ്ങുകൾ', 'function', 'functions', 'ഫംഗ്ഷൻ', 'ഫങ്ഷൻ', 'utsavam', 'ഉത്സവം', 'aghosham', 'ആഘോഷം', 'ആഘോഷങ്ങൾ', 'celebration', 'festival', 'pooja', 'puja', 'പൂജ', 'birthday', 'ബർത്ത്ഡേ', 'പിറന്നാൾ', 'pirannal', 'wedding', 'marriage', 'kalyanam', 'കല്യാണം', 'വിവാഹം', 'meeting', 'മീറ്റിംഗ്', 'മീറ്റിങ്', 'gathering', 'get together', 'koottayma', 'കൂട്ടായ്മ', 'sangamam', 'സംഗമം', 'കുടുംബ സംഗമം', 'occasion', 'visesha divasam', 'വിശേഷ ദിവസം', 'sadya', 'സദ്യ', 'onam', 'ഓണം', 'vishu', 'വിഷു', 'temple visit', 'അമ്പലം', 'ambalam']) },
  { key: 'announcements', words: keys(['announcement', 'announcements', 'അനൗൺസ്മെന്റ്', 'അനൗൺസ്‌മെന്റ്', 'ariyipp', 'അറിയിപ്പ്', 'അറിയിപ്പുകൾ', 'notice', 'notices', 'നോട്ടീസ്', 'circular', 'സർക്കുലർ', 'official', 'ഔദ്യോഗിക']) },
  { key: 'family_tree', words: keys(['family tree', 'ഫാമിലി ട്രീ', 'ഫാമിലി ട്രി', 'tree', 'ട്രീ', 'vamshavali', 'vamsavali', 'വംശാവലി', 'വംശവൃക്ഷം', 'kudumba vruksham', 'കുടുംബ വൃക്ഷം', 'parampara', 'പരമ്പര', 'കുടുംബ പരമ്പര', 'thalamura', 'തലമുറ', 'തലമുറകൾ', 'genealogy', 'lineage', 'family chart', 'family', 'ഫാമിലി', 'kudumbam', 'കുടുംബം', 'tharavad', 'തറവാട്']) },
  { key: 'my_profile', words: keys(['my profile', 'profile', 'പ്രൊഫൈൽ', 'പ്രൊഫൈല്', 'എന്റെ പ്രൊഫൈൽ', 'my details', 'my info', 'എന്റെ വിവരങ്ങൾ', 'എന്റെ ഡീറ്റെയിൽസ്', 'account', 'അക്കൗണ്ട്', 'privacy', 'പ്രൈവസി', 'settings', 'setting', 'സെറ്റിംഗ്സ്', 'സെറ്റിങ്സ്', 'edit profile', 'എഡിറ്റ്']) },
  { key: 'change_password', words: keys(['password', 'പാസ്‌വേഡ്', 'പാസ്വേഡ്', 'പാസ്സ്‌വേഡ്', 'pass word']) },
  { key: 'home', words: keys(['home', 'ഹോം', 'home page', 'main page', 'മെയിൻ പേജ്', 'first page', 'ആദ്യ പേജ്', 'start page', 'sthani', 'sthanis', 'സ്ഥാനി', 'സ്ഥാനികൾ', 'kovilakam', 'kovilakams', 'കോവിലകം', 'കോവിലകങ്ങൾ', 'landing']) },
  { key: 'admin', words: keys(['admin', 'അഡ്മിൻ', 'അഡ്മിന്', 'requests', 'request', 'റിക്വസ്റ്റ്', 'റിക്വസ്റ്റുകൾ', 'join request', 'apeksha', 'അപേക്ഷ', 'അപേക്ഷകൾ', 'approval', 'approvals', 'അപ്രൂവൽ', 'pending']) },
  { key: 'admin_assistant', words: keys(['subscription', 'subscriptions', 'സബ്സ്ക്രിപ്ഷൻ', 'plans', 'plan', 'പ്ലാൻ', 'assistant settings', 'sahayi settings', 'payment', 'പേയ്മെന്റ്', 'gemini', 'ജെമിനി', 'ജമിനി', 'gemini key', 'ജെമിനി കീ', 'api key', 'എപിഐ കീ', 'എ പി ഐ കീ', 'ai key', 'എഐ കീ', 'ai settings', 'എഐ സെറ്റിംഗ്സ്', 'api key settings', 'gemini settings', 'gemini key settings', 'ജെമിനി സെറ്റിംഗ്സ്']) },
];

/** "All", "every" — read everything, not just the latest few. */
export const ALL = keys(['all', 'ഓൾ', 'every', 'everything', 'എവരി', 'ellam', 'ellaam', 'എല്ലാം', 'എല്ലാ', 'ella', 'muzhuvan', 'മുഴുവൻ', 'മുഴുവനും', 'full', 'ഫുൾ', 'whole', 'complete', 'sakalam', 'സകലം']);

export const NOTIFICATIONS = keys(['notification', 'notifications', 'നോട്ടിഫിക്കേഷൻ', 'നോട്ടിഫിക്കേഷനുകൾ', 'bell', 'ബെൽ', 'alert', 'alerts', 'അലർട്ട്', 'message', 'messages', 'മെസ്സേജ്', 'മെസേജ്', 'സന്ദേശം', 'sandesham', 'anything new for me', 'എനിക്ക് എന്തെങ്കിലും']);

/** "New", "latest" — reading rather than opening. */
export const LATEST = keys(['latest', 'ലേറ്റസ്റ്റ്', 'new', 'ന്യൂ', 'newest', 'recent', 'റീസന്റ്', 'puthiya', 'പുതിയ', 'പുതിയത്', 'പുതുതായി', 'today', 'innathe', 'ഇന്നത്തെ', 'last', 'അവസാനത്തെ', 'avasanathe']);

/* ---------------- Time ---------------- */

export const WHEN: Array<{ when: 'today' | 'tomorrow' | 'this_week' | 'this_month' | 'past'; words: string[] }> = [
  { when: 'today', words: keys(['today', 'ടുഡേ', 'innu', 'ഇന്ന്', 'ഇന്നത്തെ', 'innathe', 'tonight', 'ഇന്ന് രാത്രി']) },
  { when: 'tomorrow', words: keys(['tomorrow', 'ടുമാറോ', 'nale', 'naale', 'നാളെ', 'നാളത്തെ', 'nalathe']) },
  { when: 'this_week', words: keys(['this week', 'week', 'വീക്ക്', 'ee alcha', 'ee aazhcha', 'ഈ ആഴ്ച', 'ആഴ്ച', 'aazhcha', 'alcha']) },
  { when: 'this_month', words: keys(['this month', 'month', 'മാസം', 'ഈ മാസം', 'ee masam', 'masam', 'മന്ത്']) },
  { when: 'past', words: keys(['past', 'previous', 'last', 'old', 'kazhinja', 'കഴിഞ്ഞ', 'കഴിഞ്ഞുപോയ', 'പഴയ', 'pazhaya', 'yesterday', 'innale', 'ഇന്നലെ']) },
];

/* ---------------- Family words ---------------- */

/** Kinship words → relation types the app stores. */
export const KIN: Array<{ types: string[]; words: string[] }> = [
  { types: ['father', 'parent'], words: keys(['father', 'dad', 'daddy', 'papa', 'appa', 'achan', 'acchan', 'അച്ഛൻ', 'അച്ചൻ', 'അപ്പൻ', 'അപ്പ', 'പപ്പ', 'ഡാഡി', 'അച്ഛാ', 'achhan']) },
  { types: ['mother', 'parent'], words: keys(['mother', 'mom', 'mum', 'mummy', 'mommy', 'amma', 'അമ്മ', 'മമ്മി', 'ഉമ്മ', 'umma', 'ammachi', 'അമ്മച്ചി']) },
  { types: ['parent'], words: keys(['parents', 'parent', 'achanum ammayum', 'അച്ഛനും അമ്മയും', 'മാതാപിതാക്കൾ']) },
  { types: ['spouse'], words: keys(['wife', 'husband', 'spouse', 'partner', 'bharya', 'ഭാര്യ', 'bharthav', 'ഭർത്താവ്', 'kettiyon', 'കെട്ടിയോൻ', 'കെട്ടിയോള്', 'kettiyol', 'ഭാര്യയെ', 'ഭർത്താവിനെ']) },
  { types: ['son', 'child'], words: keys(['son', 'makan', 'മകൻ', 'mon', 'മോൻ', 'monu', 'മോനു']) },
  { types: ['daughter', 'child'], words: keys(['daughter', 'makal', 'മകൾ', 'mol', 'മോൾ', 'molu', 'മോളു']) },
  { types: ['son', 'daughter', 'child'], words: keys(['children', 'child', 'kids', 'kid', 'makkal', 'മക്കൾ', 'kuttikal', 'കുട്ടികൾ', 'pillar', 'പിള്ളേർ']) },
  { types: ['brother', 'sibling'], words: keys(['brother', 'bro', 'chettan', 'ചേട്ടൻ', 'ettan', 'ഏട്ടൻ', 'aniyan', 'അനിയൻ', 'അനുജൻ', 'anujan', 'sahodaran', 'സഹോദരൻ', 'ജ്യേഷ്ഠൻ', 'jyeshtan', 'kunjettan', 'കുഞ്ഞേട്ടൻ', 'valiyettan', 'വല്യേട്ടൻ']) },
  { types: ['sister', 'sibling'], words: keys(['sister', 'sis', 'chechi', 'ചേച്ചി', 'ettathi', 'ഏട്ടത്തി', 'oppol', 'ഓപ്പോൾ', 'aniyathi', 'അനിയത്തി', 'അനുജത്തി', 'anujathi', 'sahodari', 'സഹോദരി', 'kunjechi']) },
  { types: ['brother', 'sister', 'sibling'], words: keys(['siblings', 'sibling', 'koodappirapp', 'കൂടപ്പിറപ്പ്', 'കൂടപ്പിറപ്പുകൾ', 'sahodarangal', 'സഹോദരങ്ങൾ']) },
  { types: ['grandparent'], words: keys(['grandfather', 'grandpa', 'grandmother', 'grandma', 'granny', 'grandparents', 'appooppan', 'appuppan', 'അപ്പൂപ്പൻ', 'appappan', 'അപ്പാപ്പൻ', 'muthachan', 'മുത്തച്ഛൻ', 'achachan', 'അച്ഛാച്ചൻ', 'അച്ചാച്ചൻ', 'ammumma', 'അമ്മൂമ്മ', 'ammamma', 'അമ്മമ്മ', 'achamma', 'അച്ഛമ്മ', 'muthassi', 'മുത്തശ്ശി', 'valiyachan', 'valyamma']) },
  { types: ['grandchild'], words: keys(['grandson', 'granddaughter', 'grandchild', 'grandchildren', 'grandkids', 'kochumakan', 'കൊച്ചുമകൻ', 'kochumakal', 'കൊച്ചുമകൾ', 'perakutty', 'പേരക്കുട്ടി', 'പേരക്കുട്ടികൾ', 'cherumakan', 'ചെറുമകൻ', 'ചെറുമകൾ']) },
  { types: ['uncle'], words: keys(['uncle', 'ammavan', 'അമ്മാവൻ', 'maman', 'മാമൻ', 'valyachan', 'വല്യച്ഛൻ', 'cheriyachan', 'ചെറിയച്ഛൻ', 'elayachan', 'ഇളയച്ഛൻ', 'kochachan', 'കൊച്ചച്ഛൻ', 'chittappan', 'ചിറ്റപ്പൻ', 'kunjachan', 'കുഞ്ഞച്ഛൻ']) },
  { types: ['aunt'], words: keys(['aunt', 'aunty', 'auntie', 'ammayi', 'അമ്മായി', 'valyamma', 'വല്യമ്മ', 'cheriyamma', 'ചെറിയമ്മ', 'elayamma', 'ഇളയമ്മ', 'kunjamma', 'കുഞ്ഞമ്മ', 'chittamma', 'ചിറ്റമ്മ', 'appachi', 'അപ്പച്ചി', 'mami', 'മാമി']) },
  { types: ['nephew'], words: keys(['nephew', 'marumakan', 'മരുമകൻ', 'anantharavan', 'അനന്തരവൻ']) },
  { types: ['niece'], words: keys(['niece', 'marumakal', 'മരുമകൾ', 'anantharaval', 'അനന്തരവൾ']) },
  { types: ['cousin'], words: keys(['cousin', 'cousins', 'കസിൻ', 'കസിൻസ്']) },
];

/** Asking about one's own family: "my relatives", "എന്റെ ബന്ധുക്കൾ ആരൊക്കെ". */
export const RELATIVES = keys(['relatives', 'relative', 'relations', 'relation', 'bandhu', 'bandhukkal', 'ബന്ധു', 'ബന്ധുക്കൾ', 'ബന്ധം', 'bandham', 'my family', 'my people', 'family members', 'kudumbakkar', 'കുടുംബക്കാർ', 'veettukar', 'വീട്ടുകാർ', 'ente alukal', 'എന്റെ ആളുകൾ']);
export const MY = keys(['my', 'mine', 'ente', 'എന്റെ', 'enik', 'എനിക്ക്', 'nammude', 'നമ്മുടെ', 'njangalude']);

/** The assistant itself, and turning it off: "സഹായി ഓഫ് ചെയ്യൂ", "turn off the assistant". */
/** Add the app to the phone's home screen (install it). */
export const HOME_SCREEN = keys(['home screen', 'homescreen', 'ഹോം സ്ക്രീൻ', 'ഹോം സ്ക്രീനിൽ', 'ഹോം സ്ക്രീനില്', 'home screenil', 'shortcut', 'short cut', 'ഷോർട്ട്കട്ട്', 'ഷോർട്ട് കട്ട്', 'install app', 'install the app', 'app install', 'ആപ്പ് ഇൻസ്റ്റാൾ', 'ഇൻസ്റ്റാൾ ചെയ്യ്', 'ഇൻസ്റ്റാൾ', 'add to home', 'app icon', 'ആപ്പ് ഐക്കൺ']);
export const ASSISTANT = keys(['sahayi', 'സഹായി', 'സഹായിയെ', 'assistant', 'അസിസ്റ്റന്റ്', 'ai', 'എഐ', 'എ ഐ', 'floating button', 'mic button']);
export const TURN_OFF = keys(['off', 'ഓഫ്', 'ഓഫാക്ക്', 'ഓഫാക്കൂ', 'offaakku', 'offakk', 'turn off', 'switch off', 'hide', 'ഹൈഡ്', 'disable', 'remove', 'venda', 'വേണ്ട', 'maattu', 'മാറ്റൂ', 'mattu', 'ഒഴിവാക്ക്', 'ozhivakk']);

/* ---------------- Questions about a member ---------------- */

/**
 * Question words. Never part of a name: "മീര ഏത് വീട്ടിലെ ആണ്" asks which house Meera
 * is from; "മീര ഏത്" is not a name.
 */
export const QUESTION = keys([
  'ഏത്', 'ഏതു', 'ഏതാ', 'ഏതാണ്', 'ഏതിലെ', 'ഏതിൽ', 'eth', 'ethu', 'etha', 'ethanu', 'ethile', 'ethil',
  'ആര്', 'ആരാ', 'ആരാണ്', 'ആരാണോ', 'ആരുടെ', 'ആരുടെയാ', 'arude', 'aarude', 'aara', 'aaraa', 'aaranu', 'എവിടെ', 'എവിടെയാ', 'എവിടെയാണ്', 'എവിടുന്നാ', 'എവിടെനിന്ന്', 'evide', 'evideya', 'evideyanu', 'evidunna', 'evidunnu',
  'എന്ത്', 'എന്താ', 'എന്താണ്', 'entha', 'enthanu', 'എത്ര', 'എത്രയാണ്', 'എത്രയാ', 'ethra', 'ethrayanu', 'എപ്പോൾ', 'എപ്പോഴാണ്', 'eppol', 'eppozhanu', 'eppo',
  'ആകുന്നു', 'ഉള്ള', 'ഉള്ളത്', 'ഉള്ളയാൾ', 'ulla', 'ullath', 'അറിയാമോ', 'അറിയുമോ', 'ariyamo', 'ariyumo', 'പറയാമോ', 'parayamo',
  'which', 'who', 'whom', 'whose', 'where', 'what', 'whats', 'when', 'how', 'from', 'belong', 'belongs', 'does', 'do', 'did', 'are', 'was', 'in', 'at', 'tell', 'know',
]);

/**
 * Words matched exactly as written, because their sound-key collides with a name or a
 * relation: "ആണ്"/"aanu" (is) sounds like the name Anu; "ഏതാണ്" (which is) like ഏട്ടൻ.
 */
export const EXACT_QUESTION = new Set([
  'ആണ്', 'ആണോ', 'ആണു', 'ആണേ', 'aanu', 'aano', 'aane',
  'ഏതാണ്', 'ഏതാണോ', 'ഏതാ', 'ഏത്', 'ഏതു', 'ethaanu', 'ethanu', 'ethaa', 'etha',
]);

/** "How many": counting questions, which the AI answers. */
export const COUNT = keys(['ethra', 'എത്ര', 'എത്രപേർ', 'എത്ര പേർ', 'ethra per', 'how many', 'count', 'total', 'ആകെ', 'aake', 'number of']);

/** The four kovilakams: a place, never a member's name. */
export const KOVILAKAMS = keys(['kadannamanna', 'കടന്നമണ്ണ', 'mankada', 'മങ്കട', 'ayiranazhi', 'ആയിരനാഴി', 'aripra', 'അരിപ്ര']);

export type InfoField = 'house' | 'phone' | 'job' | 'birthday' | 'address';

/** What is being asked about a member: their house, number, job, birthday or address. */
export const INFO: Array<{ field: InfoField; words: string[] }> = [
  { field: 'house', words: keys([
    'house', 'houses', 'kovilakam', 'കോവിലകം', 'കോവിലകത്തെ', 'കോവിലകത്ത്', 'കോവിലകത്തിലെ', 'kovilakath', 'kovilakathe',
    'വീട്', 'വീട്ടിലെ', 'വീട്ടിൽ', 'വീട്ടിലാ', 'വീട്ടിലാണ്', 'വീട്ടുകാരൻ', 'വീട്ടുകാരി', 'വീട്ടുപേര്', 'veedu', 'veed', 'veettil', 'veettile', 'veettukaar', 'veettuper',
    'തറവാട്', 'തറവാട്ടിലെ', 'തറവാട്ടിൽ', 'tharavad', 'tharavadu', 'tharavattil', 'ഇല്ലം', 'illam', 'family house', 'which family',
  ]) },
  { field: 'phone', words: keys([
    'number', 'നമ്പർ', 'നമ്പര്', 'nambar', 'namber', 'phone number', 'mobile number', 'contact number', 'ഫോൺ നമ്പർ', 'മൊബൈൽ നമ്പർ',
  ]) },
  { field: 'job', words: keys([
    'job', 'ജോലി', 'ജോലിയെന്താ', 'joli', 'work', 'works', 'working', 'occupation', 'profession', 'ഉദ്യോഗം', 'udyogam', 'പണി', 'pani', 'what does', 'enthu cheyyunnu', 'എന്ത് ചെയ്യുന്നു',
  ]) },
  { field: 'birthday', words: keys([
    'birthday', 'birth day', 'ബർത്ത്ഡേ', 'പിറന്നാൾ', 'pirannal', 'ജന്മദിനം', 'janmadinam', 'date of birth', 'dob', 'born', 'age', 'വയസ്സ്', 'വയസ്', 'vayass', 'vayas', 'how old',
  ]) },
  { field: 'address', words: keys([
    'address', 'അഡ്രസ്', 'അഡ്രസ്സ്', 'adras', 'വിലാസം', 'vilasam', 'താമസം', 'താമസിക്കുന്നത്', 'thamasam', 'thamasikk', 'live', 'lives', 'living', 'stay', 'stays',
  ]) },
];

/** Words that are never part of a person's name in a request. */
export const FILLER = keys([
  'please', 'പ്ലീസ്', 'pls', 'plz', 'kindly', 'ദ', 'ദി', 'മീ', 'ടു', 'ഫോർ', 'ye', 'ne', 'ine', 'yude', 'nte', 'inte', 'ode', 'yode', 'യെ', 'നെ', 'ഇനെ', 'യുടെ', 'ന്റെ', 'dayavayi', 'ദയവായി', 'onn', 'onnu', 'ഒന്ന്', 'ഒന്നു', 'ippo', 'ippol', 'ഇപ്പോൾ', 'ഇപ്പൊ', 'now', 'quickly', 'vegam', 'വേഗം',
  'the', 'to', 'a', 'an', 'for', 'me', 'my', 'of', 'and', 'can', 'you', 'could', 'would', 'will', 'i', 'want', 'need', 'is', 'on', 'with', 'up',
  'number', 'നമ്പർ', 'nambar', 'phone', 'ഫോൺ', 'mobile', 'മൊബൈൽ', 'cheyy', 'cheyu', 'ചെയ്യ്', 'ചെയ്യൂ', 'ചെയ്യുക', 'ചെയ്യാമോ', 'ചെയ്യണം', 'kodukk', 'കൊടുക്ക്', 'കൊടുക്കൂ', 'aakk', 'ആക്ക്',
  'ente', 'എന്റെ', 'aa', 'ആ', 'ee', 'ഈ', 'avane', 'avale', 'അവനെ', 'അവളെ', 'sir', 'madam', 'mr', 'mrs', 'ms', 'dr', 'chettane', 'chechiye',
  'person', 'member', 'aal', 'ആൾ', 'ആളെ', 'peru', 'പേര്', 'name', 'called', 'enna', 'എന്ന', 'ennu', 'എന്ന്',
  'tharu', 'tharum', 'tharumo', 'തരൂ', 'തരുമോ', 'തരാമോ', 'തരണം', 'tharamo', 'tharanam', 'give', 'send', 'share', 'his', 'her', 'their', 'avante', 'avalude', 'അവന്റെ', 'അവളുടെ',
]);

/* ---------------- Matching ---------------- */

/** Malayalam case endings and plurals after a word, as sound-keys ("അച്ഛനെ", "amma-yude", "postukal"). */
const ENDINGS = new Set(['', 'e', 'ne', 'ine', 'ye', 'nte', 'inte', 'ude', 'yude', 'te', 'ku', 'ik', 'iku', 'inu', 'nu', 'od', 'ode', 'odu', 'yod', 'yode', 'il', 'yil', 'ile', 'ilek', 'lek', 'um', 'yum', 'o', 'a', 'ano', 'ale', 'mar', 'kal', 'ukal', 'kalude', 'ukalude', 'kale', 'ukale', 'kalil', 'ukalil', 'umar', 's', 'es', 'il', 'ilum', 'ok', 'oke', 'okke', 'i', 'u']);

/** The request's sound-key, padded with spaces so matches can be found at word starts. */
export const prepare = (text: string) => ` ${phon(text)} `;

const wordAt = (prepared: string, key: string) => {
  let from = 0;
  for (;;) {
    const at = prepared.indexOf(` ${key}`, from);
    if (at < 0) return false;
    const rest = prepared.slice(at + key.length + 1);
    const space = rest.indexOf(' ');
    if (ENDINGS.has(space < 0 ? rest : rest.slice(0, space))) return true;
    from = at + 1;
  }
};

/**
 * Does the request contain any of these? Longer keys (5+ letters, such as "turak" or
 * "vilik") match the start of a word, so every verb ending counts. Short keys ("ama",
 * "fid", "mon") must be the whole word, allowing only case endings, so "ama" (mother)
 * matches "amaye" but not "amavan" (uncle).
 */
export const has = (prepared: string, list: string[]) =>
  list.some((key) => (key.length >= 5 ? prepared.includes(` ${key}`) : wordAt(prepared, key)));

/** The longest matching key, to choose between screens ("family tree" beats "family"). */
export const bestMatch = (prepared: string, list: string[]) =>
  list.reduce((best, key) => (key.length > best && has(prepared, [key]) ? key.length : best), 0);

/** True when the key matches this single word. */
export const wordIs = (word: string, list: string[]) => has(` ${phon(word)} `, list);

/**
 * Like wordIs, but very short keys ("an", "is") must be the whole word, so a name such as
 * "Anil" or "Anu" is not mistaken for "an" + an ending.
 */
export const wordIsStrictly = (word: string, list: string[]) => {
  const key = phon(word);
  return list.some((k) => (k.length <= 2 ? key === k : has(` ${key} `, [k])));
};

/* ---------------- Which language was used ---------------- */

/** Manglish words typed or heard in English letters: their presence means Malayalam. */
export const MANGLISH = keys([
  'vilikku', 'vilik', 'thurakku', 'thurakk', 'kaanikku', 'kanikk', 'vaayikku', 'vayikk', 'vayich', 'kelpikku', 'parayu', 'paranju', 'paray',
  'onnu', 'ente', 'enik', 'enikku', 'ninte', 'nammude', 'undo', 'unde', 'aano', 'ano', 'alle', 'aanu', 'venam', 'venda', 'vendaa', 'illa', 'evide',
  'aaranu', 'arokke', 'entha', 'enthu', 'enthokke', 'enthenkilum', 'innu', 'naale', 'innale', 'ippo', 'ippol', 'cheyyu', 'cheyy', 'cheythu', 'tharu', 'tharumo',
  'kodukku', 'pokam', 'poyi', 'varu', 'vannu', 'nokku', 'nokkatte', 'sheri', 'sari', 'aakku', 'aakki', 'kollam', 'mathi', 'ingane', 'angane', 'engane', 'ithu', 'athu',
  'achan', 'amma', 'ammaye', 'achane', 'chettan', 'chechi', 'makan', 'makal', 'mon', 'mol', 'ammavan', 'muthassi', 'ammumma', 'appooppan', 'vishesham', 'paripadi',
  'malayalathil', 'samsarikku', 'samsarik', 'ye', 'ine', 'yude', 'inte',
  'ethra', 'ethrayanu', 'perundu', 'perund', 'undu', 'und', 'ethu', 'etha', 'ethanu', 'aara', 'aaranu', 'evidunna', 'evideya', 'eppol', 'eppozha',
  'kovilakathil', 'kovilakathe', 'veettil', 'veettile', 'veedu', 'tharavattil', 'tharumo', 'tharamo', 'thannal', 'vende', 'kittumo', 'kittum', 'kodukkamo',
  'paranjal', 'ariyamo', 'ariyumo', 'pirannal', 'joli', 'vayassu', 'thamasam', 'nambar', 'avide', 'ivide', 'njan', 'ningal', 'nammal', 'avan', 'aval', 'avar',
]);

/** English words as Malayalam voice typing writes them ("റീഡ് ഓൾ ദ ഫീഡ്സ്" is English speech). */
export const ENGLISH_IN_ML = keys([
  'റീഡ്', 'ഓൾ', 'ദ', 'ദി', 'ഫീഡ്', 'ഫീഡ്സ്', 'പോസ്റ്റ്', 'പോസ്റ്റ്സ്', 'ഓപ്പൺ', 'കോൾ', 'കാൾ', 'ഷോ', 'മീ', 'മൈ', 'ഫാമിലി', 'ട്രീ', 'ഇവന്റ്', 'ഇവന്റ്സ്',
  'ടുഡേ', 'ടുമാറോ', 'വാട്ട്', 'വാട്ട്സ്', 'ഈസ്', 'ഇസ്', 'ഓൺ', 'ദിസ്', 'സ്ക്രീൻ', 'പ്ലീസ്', 'ലേറ്റസ്റ്റ്', 'ന്യൂ', 'കലണ്ടർ', 'ഡയറക്ടറി', 'പ്രൊഫൈൽ', 'ഗോ', 'ബാക്ക്',
  'ടു', 'ഫോർ', 'ആൻഡ്', 'പ്ലേ', 'വീഡിയോ', 'ലൈക്ക്', 'ഹെൽപ്പ്', 'ഫൈൻഡ്', 'സെർച്ച്', 'ഡാർക്ക്', 'ലൈറ്റ്', 'മോഡ്', 'അപ്കമിംഗ്', 'എനി', 'ആർ', 'ദേർ', 'കാൻ',
  'യു', 'ഐ', 'വാണ്ട്', 'ടെൽ', 'അബൗട്ട്', 'നോട്ടിഫിക്കേഷൻസ്', 'അനൗൺസ്മെന്റ്സ്', 'മെമ്പേഴ്സ്', 'റിലേറ്റീവ്സ്', 'ഫാദർ', 'മദർ', 'വൈഫ്', 'ഹസ്ബൻഡ്', 'സൺ', 'ഡോട്ടർ',
  'ബ്രദർ', 'സിസ്റ്റർ', 'അങ്കിൾ', 'ആന്റി', 'വേർ', 'ഹൂ', 'ഹൗ', 'വെൻ', 'ദാറ്റ്', 'ഇറ്റ്', 'ഇൻ', 'ഓഫ്', 'വിത്ത്', 'നൗ', 'ഹോം', 'പേജ്', 'സ്റ്റാർട്ട്', 'സ്റ്റോപ്പ്',
  'യെസ്', 'നോ', 'ഓക്കെ', 'താങ്ക്യൂ', 'തേങ്ക്സ്', 'ഗുഡ്', 'മോർണിംഗ്', 'ഈവനിംഗ്', 'നൈറ്റ്', 'ലാസ്റ്റ്', 'നെക്സ്റ്റ്', 'വീക്ക്', 'മന്ത്', 'ഫോട്ടോസ്', 'പിക്ചേഴ്സ്',
]);

/** Malayalam grammar at the end of a word: verb forms, case endings, question markers. */
const ML_GRAMMAR = /(ക്കൂ|ക്ക്|ക്കുക|ക്കാമോ|ക്കണം|ണം|ണ്ടോ|ണ്ട്|ാണ്|ാമോ|ുക|ിൽ|ിലെ|ന്റെ|ുടെ|യെ|നെ|ട്ടെ|ും|ത്തെ|ച്ചു|ന്നു|ന്ന|ാം|ല്ല|ില്ല|ോ|ൂ|േ)$/;
const ML_WORDS = new Set(['എന്ത്', 'എന്താ', 'എന്താണ്', 'ഒന്ന്', 'ഒന്നു', 'എന്റെ', 'എനിക്ക്', 'ഉണ്ടോ', 'ഇല്ല', 'വേണം', 'വേണ്ട', 'ആര്', 'ആരാണ്', 'എവിടെ', 'ഇന്ന്', 'നാളെ', 'ഈ', 'ആ', 'ഇത്', 'അത്', 'ശരി', 'അതെ']);

/**
 * The language a member used: Malayalam (including Manglish in English letters) or
 * English (including English that voice typing wrote in Malayalam letters).
 */
export const detectLanguage = (text: string): 'en' | 'ml' => {
  const words = text.split(/[\s,.!?;:'"()]+/).filter(Boolean);
  if (!words.length) return 'en';
  const malayalamScript = words.filter((w) => /[ഀ-ൿ]/.test(w));
  if (malayalamScript.length) {
    const grammar = malayalamScript.some((w) => ML_WORDS.has(w) || ML_GRAMMAR.test(w));
    const englishSounding = malayalamScript.filter((w) => has(` ${phon(w)} `, ENGLISH_IN_ML)).length;
    // "റീഡ് ഓൾ ദ ഫീഡ്സ്": Malayalam letters, but English words and no Malayalam grammar.
    if (!grammar && englishSounding >= Math.max(1, Math.ceil(malayalamScript.length / 2))) return 'en';
    return 'ml';
  }
  return words.some((w) => has(` ${phon(w)} `, MANGLISH)) ? 'ml' : 'en';
};
