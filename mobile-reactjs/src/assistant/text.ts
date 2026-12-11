/** Helpers for matching names said in English or Malayalam. */

const ML_VOWELS: Record<string, string> = {
  'അ': 'a', 'ആ': 'aa', 'ഇ': 'i', 'ഈ': 'ee', 'ഉ': 'u', 'ഊ': 'oo', 'ഋ': 'ri', 'എ': 'e', 'ഏ': 'e', 'ഐ': 'ai', 'ഒ': 'o', 'ഓ': 'o', 'ഔ': 'au',
};
const ML_SIGNS: Record<string, string> = {
  'ാ': 'aa', 'ി': 'i', 'ീ': 'ee', 'ു': 'u', 'ൂ': 'oo', 'ൃ': 'ri', 'െ': 'e', 'േ': 'e', 'ൈ': 'ai', 'ൊ': 'o', 'ോ': 'o', 'ൌ': 'au', 'ൗ': 'au', 'ം': 'm', 'ഃ': 'h',
};
const ML_CONSONANTS: Record<string, string> = {
  'ക': 'k', 'ഖ': 'kh', 'ഗ': 'g', 'ഘ': 'gh', 'ങ': 'ng', 'ച': 'ch', 'ഛ': 'chh', 'ജ': 'j', 'ഝ': 'jh', 'ഞ': 'nj',
  'ട': 't', 'ഠ': 'th', 'ഡ': 'd', 'ഢ': 'dh', 'ണ': 'n', 'ത': 'th', 'ഥ': 'th', 'ദ': 'd', 'ധ': 'dh', 'ന': 'n',
  'പ': 'p', 'ഫ': 'ph', 'ബ': 'b', 'ഭ': 'bh', 'മ': 'm', 'യ': 'y', 'ര': 'r', 'ല': 'l', 'വ': 'v', 'ശ': 'sh',
  'ഷ': 'sh', 'സ': 's', 'ഹ': 'h', 'ള': 'l', 'ഴ': 'zh', 'റ': 'r',
};
const ML_CHILLU: Record<string, string> = { 'ൺ': 'n', 'ൻ': 'n', 'ർ': 'r', 'ൽ': 'l', 'ൾ': 'l', 'ൿ': 'k' };
const VIRAMA = '്';

export const hasMalayalam = (text: string) => /[ഀ-ൿ]/.test(text);

/** Rough Malayalam-to-Latin spelling, good enough to match "അർജുൻ" with "Arjun". */
export const transliterate = (text: string): string => {
  let out = '';
  // റ്റ is "tt" and ന്റ is "nt" (പോസ്റ്റ് = post, എന്റെ = ente).
  const chars = Array.from(text.replace(/റ്റ/g, 'ട്ട').replace(/ന്റ/g, 'ന്ട'));
  for (let i = 0; i < chars.length; i += 1) {
    const ch = chars[i];
    if (ML_CONSONANTS[ch]) {
      out += ML_CONSONANTS[ch];
      const next = chars[i + 1];
      if (next === VIRAMA) { i += 1; continue; }
      if (next && ML_SIGNS[next] && next !== 'ം' && next !== 'ഃ') continue;
      out += 'a';
    } else if (ML_VOWELS[ch]) out += ML_VOWELS[ch];
    else if (ML_SIGNS[ch]) out += ML_SIGNS[ch];
    else if (ML_CHILLU[ch]) out += ML_CHILLU[ch];
    else if (ch === VIRAMA || ch === '‍' || ch === '‌') continue;
    else out += ch;
  }
  return out;
};

/** Consonant skeleton used to compare spellings ("Harikrishnan" ≈ "ഹരികൃഷ്ണൻ"). */
export const skeleton = (text: string): string =>
  transliterate(text.toLowerCase())
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z]/g, '')
    .replace(/(th|dh|kh|gh|ph|bh|jh|chh)/g, (m) => m[0])
    .replace(/ch/g, 'c')
    .replace(/sh/g, 's')
    .replace(/zh/g, 'l')
    .replace(/[aeiouyh]/g, '')
    .replace(/(.)\1+/g, '$1');

/** English letters as spoken in Malayalam (voice typing writes "KC" as "കെസി"). */
const LETTER_NAMES: Array<[string, string]> = [
  ['ഡബ്ല്യു', 'w'], ['ഡബ്ലിയു', 'w'], ['ക്യു', 'q'], ['എക്സ്', 'x'], ['ഇസഡ്', 'z'], ['സെഡ്', 'z'], ['എച്ച്', 'h'], ['എഫ്', 'f'], ['എൽ', 'l'], ['എം', 'm'], ['എൻ', 'n'],
  ['എസ്', 's'], ['ആർ', 'r'], ['ബി', 'b'], ['സി', 'c'], ['ഡി', 'd'], ['ജി', 'g'], ['ജെ', 'j'], ['കെ', 'k'], ['പി', 'p'], ['ടി', 't'], ['വി', 'v'],
  ['വൈ', 'y'], ['യു', 'u'], ['ഐ', 'i'], ['ഒ', 'o'], ['ഓ', 'o'], ['ഇ', 'e'], ['ഈ', 'e'], ['എ', 'a'],
];

/** "കെസി" → "kc"; null if the word is not spelled-out letters. */
export const spelledLetters = (word: string): string | null => {
  let rest = word.replace(/[.‌‍]/g, '');
  let out = '';
  while (rest) {
    const hit = LETTER_NAMES.find(([ml]) => rest.startsWith(ml));
    if (!hit) return null;
    out += hit[1];
    rest = rest.slice(hit[0].length);
  }
  return out || null;
};

/** Malayalam case endings that follow a name ("രാമനെ", "രാമന്റെ", "രാമനോട്"). */
const ML_SUFFIXES = [
  // Names ending in -u: യദു → യദുവിനെ, യദുവിന്റെ, യദുവിനോട്, യദുവിന്.
  'വിനോട്', 'വിന്റെ', 'വിനെ', 'വിന്', 'വിൻ',
  'യിനോട്', 'യിന്റെ', 'യിനെ',
  'ിനെയും', 'ിനോട്', 'ിന്റെ', 'ിനും', 'യുടെ', 'യോട്', 'നോട്', 'ുടെ', 'ിനെ', 'ന്റെ', 'ക്ക്', 'ിന്', 'ോട്', 'നെ', 'യെ', 'ന്', 'നും', 'യും', 'െ', 'ും',
];
export const stripMalayalamSuffix = (word: string) => {
  for (const suffix of ML_SUFFIXES) {
    if (word.length > suffix.length + 1 && word.endsWith(suffix)) return word.slice(0, -suffix.length);
  }
  return word;
};

const isConsonant = (ch: string | undefined) => !!ch && !!ML_CONSONANTS[ch];

const CHILLU: Record<string, string> = { 'ന': 'ൻ', 'ള': 'ൾ', 'ര': 'ർ', 'ല': 'ൽ', 'ണ': 'ൺ' };
const VOWEL_SIGN = /^[\u0D3E-\u0D4C\u0D57]/;

/**
 * Base forms of a name once an ending is removed, most likely first.
 * The ending may have replaced a final ൻ/ൾ (സതീശനെ → സതീശൻ) or followed a
 * consonant that ends in ് / a chillu / ം (ഹരീഷിനെ → ഹരീഷ്, അനിലിനെ → അനിൽ, ഗൗതമിനെ → ഗൗതം).
 */
const baseForms = (stem: string, suffix: string): string[] => {
  if (/^(ന|ള|ര|ല)/.test(suffix)) return [stem + CHILLU[suffix[0]], `${stem}്`, stem];
  const last = stem.slice(-1);
  if (VOWEL_SIGN.test(suffix) && isConsonant(last)) {
    const body = stem.slice(0, -1);
    const forms = [];
    if (CHILLU[last]) forms.push(body + CHILLU[last]);
    if (last === 'മ') forms.push(`${body}ം`);
    forms.push(`${stem}്`, stem);
    return forms;
  }
  return [stem];
};

/**
 * Possible base forms of a Malayalam word with an ending: സതീശനെ → സതീശൻ, സതീശ്;
 * അർജുനെ → അർജുൻ; ലതികയെ → ലതിക; യദുവിനെ → യദു; രാധികയുടെ → രാധിക.
 */
export const malayalamStems = (word: string): string[] => {
  const out = new Set<string>([word]);
  for (const suffix of ML_SUFFIXES) {
    if (word.length <= suffix.length + 1 || !word.endsWith(suffix)) continue;
    for (const form of baseForms(word.slice(0, -suffix.length), suffix)) out.add(form);
  }
  // Names often drop a final "-an": സതീശൻ ≈ Satheesh.
  for (const form of Array.from(out)) {
    if (form.endsWith('ൻ') && form.length > 3) out.add(`${form.slice(0, -1)}്`);
  }
  return Array.from(out);
};

/** The same endings typed in English letters ("Arjunine", "Meerayude"). */
const LATIN_SUFFIXES = ['vinode', 'vinod', 'vinte', 'vine', 'vinu', 'inode', 'inod', 'inte', 'yude', 'yode', 'yine', 'anode', 'ante', 'ane', 'ine', 'nte', 'ude', 'ode', 'kku', 'inu', 'ye', 'ne', 'nu', 'ku', 'an', 'e'];

const plain = (s: string) => transliterate(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z]/g, '');

/** A rough sound-key for comparing names: "Meera" = "മീര", "Harikrishnan" = "ഹരികൃഷ്ണൻ". */
const sound = (s: string) => plain(s)
  .replace(/ph/g, 'f').replace(/aa/g, 'a').replace(/ee/g, 'i').replace(/oo/g, 'u').replace(/y$/, 'i')
  .replace(/(th|dh|kh|gh|bh|jh)/g, (m) => m[0]).replace(/sh/g, 's').replace(/zh/g, 'l').replace(/w/g, 'v').replace(/z/g, 's')
  .replace(/chh|ch/g, '\u0001').replace(/c/g, 'k').replace(/\u0001/g, 'c')
  .replace(/(.)\1+/g, '$1');

/** Spellings a spoken word might stand for (endings removed, letters spelled out). */
const variants = (token: string): string[] => {
  const out = new Set<string>();
  const add = (v: string | null | undefined) => { if (v) out.add(v); };
  const raw = token.toLowerCase();
  if (hasMalayalam(raw)) {
    const letters = spelledLetters(raw);
    if (letters) {
      add(letters);
      // "കെസിഎ" = "KC" + the ending "എ"/"ഇ" (from "KC-യെ").
      if (letters.length > 1 && /[ae]$/.test(letters)) add(letters.slice(0, -1));
    }
    for (const stem of malayalamStems(raw)) add(plain(stem));
  } else {
    add(plain(raw));
  }
  for (const v of Array.from(out)) {
    for (const suffix of LATIN_SUFFIXES) {
      if (v.length - suffix.length >= 3 && v.endsWith(suffix)) add(v.slice(0, -suffix.length));
    }
  }
  return Array.from(out);
};

/** 0..1 — how well one spoken word matches one word of a member's name. */
const tokenScore = (spoken: string, namePart: string): number => {
  const target = plain(namePart);
  if (!target) return 0;
  let best = 0;
  for (const v of variants(spoken)) {
    if (v === target) return 1;
    const a = sound(v);
    const b = sound(target);
    if (a === b) best = Math.max(best, 0.95);
    // Same consonants and the same first sound ("satish" = "satheesh"; but "arju" is not "raja").
    else if (skeleton(v).length >= 2 && skeleton(v) === skeleton(target) && a[0] === b[0]) best = Math.max(best, 0.8);
    else if (a.length >= 3 && b.startsWith(a)) best = Math.max(best, 0.65);
    else if (b.length >= 3 && a.startsWith(b) && a.length - b.length <= 3) best = Math.max(best, 0.6);
  }
  return best;
};

/** Joins runs of single letters: "k c" → "kc", "കെ സി" → "kc". */
const joinInitials = (tokens: string[]) => {
  const out: string[] = [];
  for (const token of tokens) {
    const letters = /^[a-z]$/i.test(token) ? token.toLowerCase() : hasMalayalam(token) ? spelledLetters(token) : null;
    const single = letters && letters.length === 1 ? letters : null;
    const prev = out[out.length - 1];
    if (single && prev && /^[a-z]{1,3}$/.test(prev)) out[out.length - 1] = prev + single;
    else out.push(single || token);
  }
  return out;
};

/** 0..1 — how well a spoken name ("മീര കെസിഎ", "meera", "Arjunine") matches a member's full name. */
export const nameScore = (query: string, fullNameText: string): number => {
  const q = query.trim().toLowerCase();
  const name = fullNameText.trim().toLowerCase();
  if (!q || !name) return 0;
  if (name === q) return 1;
  if (name.startsWith(q) && q.length >= 2) return 0.9;

  const spoken = joinInitials(q.split(/[\s.,]+/).filter(Boolean));
  const parts = name.split(/\s+/).filter(Boolean);
  if (!spoken.length) return 0;
  let total = 0;
  let matched = 0;
  for (const word of spoken) {
    const best = Math.max(...parts.map((part) => tokenScore(word, part)));
    total += best;
    if (best >= 0.6) matched += 1;
  }
  // Said as one word: "യദുകൃഷ്ണനെ" for "Yadhu Krishnan".
  if (spoken.length === 1 && parts.length > 1) {
    const joined = tokenScore(spoken[0], parts.join(''));
    if (joined >= 0.6) return Math.min(0.85, joined);
  }
  if (!matched) return 0;
  // Every spoken word should belong to the name; extra words lower the score.
  const score = (total / spoken.length) * (matched === spoken.length ? 1 : 0.6);
  return score >= 0.45 ? Math.min(0.89, score) : 0;
};

/** The name as said, without Malayalam endings: "യദുവിനെ" → "യദു", "Arjunine" → "Arjun". */
export const nameWithoutEndings = (spoken: string) => spoken
  .split(/\s+/)
  .map((word) => {
    if (hasMalayalam(word)) {
      // The first (longest) ending that fits; put back the ൻ/ൾ it replaced (സതീശനെ → സതീശൻ).
      const suffix = ML_SUFFIXES.find((x) => word.length > x.length + 1 && word.endsWith(x));
      return suffix ? baseForms(word.slice(0, -suffix.length), suffix)[0] : word;
    }
    const lower = word.toLowerCase();
    const suffix = ['vinode', 'vinod', 'vinte', 'vine', 'inode', 'inte', 'yude', 'yode', 'ane', 'ine', 'nte', 'ye'].find((x) => lower.endsWith(x) && lower.length - x.length >= 3);
    return suffix ? word.slice(0, -suffix.length) : word;
  })
  .join(' ');

export const fullName = (user: any) => `${user?.firstName || ''} ${user?.lastName || ''}`.trim() || user?.name || 'Member';

/** Waits for the screen to finish changing after navigation or a tap. */
export const settle = async (ms = 450) => {
  await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  await new Promise((resolve) => setTimeout(resolve, ms));
};

export const relativeDay = (iso: string | null | undefined, language: 'en' | 'ml') => {
  if (!iso) return '';
  const date = new Date(iso);
  const days = Math.floor((new Date().setHours(0, 0, 0, 0) - new Date(date).setHours(0, 0, 0, 0)) / 86400000);
  if (language === 'ml') {
    if (days === 0) return 'ഇന്ന്';
    if (days === 1) return 'ഇന്നലെ';
    if (days > 1 && days < 7) return `${days} ദിവസം മുമ്പ്`;
  } else {
    if (days === 0) return 'today';
    if (days === 1) return 'yesterday';
    if (days > 1 && days < 7) return `${days} days ago`;
  }
  return date.toLocaleDateString(language === 'ml' ? 'ml-IN' : 'en-IN', { day: 'numeric', month: 'long' });
};
