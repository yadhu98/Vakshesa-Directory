/**
 * Screens the assistant can open. Add an entry here when you add a route in App.tsx;
 * in development the console warns about routes that are missing.
 */
export interface ScreenEntry {
  key: string;
  path: string;
  title: string;
  titleMl: string;
  description: string;
  /** Words members may say for this screen (English and Malayalam). */
  keywords: string[];
  adminOnly?: boolean;
}

export const SCREENS: ScreenEntry[] = [
  { key: 'feed', path: '/feed', title: 'Feed', titleMl: 'ഫീഡ്', description: 'Posts, photos and videos shared with the family, and upcoming events', keywords: ['feed', 'posts', 'post', 'news', 'videos', 'photos', 'ഫീഡ്', 'പോസ്റ്റ്', 'വാർത്ത', 'വീഡിയോ', 'ഫോട്ടോ'] },
  { key: 'directory', path: '/directory', title: 'Directory', titleMl: 'ഡയറക്ടറി', description: 'All family members, searchable by name and kovilakam', keywords: ['directory', 'members', 'member list', 'people', 'contacts', 'അംഗങ്ങൾ', 'ഡയറക്ടറി', 'ആളുകൾ', 'അംഗ'] },
  { key: 'calendar', path: '/calendar', title: 'Calendar', titleMl: 'കലണ്ടർ', description: 'Family events by date', keywords: ['calendar', 'events', 'event', 'dates', 'കലണ്ടർ', 'പരിപാടി', 'ചടങ്ങ്'] },
  { key: 'announcements', path: '/announcements', title: 'Announcements', titleMl: 'അറിയിപ്പുകൾ', description: 'Official announcements from the family', keywords: ['announcements', 'announcement', 'notice', 'notices', 'അറിയിപ്പ്', 'അറിയിപ്പുകൾ'] },
  { key: 'family_tree', path: '/family-tree', title: 'Family tree', titleMl: 'ഫാമിലി ട്രീ', description: "The member's family tree", keywords: ['family tree', 'tree', 'family', 'relatives', 'കുടുംബ വൃക്ഷം', 'കുടുംബം', 'ബന്ധുക്കൾ', 'വൃക്ഷം'] },
  { key: 'my_profile', path: '/edit-profile', title: 'My profile', titleMl: 'എന്റെ പ്രൊഫൈൽ', description: "The member's own profile and privacy settings", keywords: ['my profile', 'profile', 'my details', 'privacy', 'എന്റെ പ്രൊഫൈൽ', 'പ്രൊഫൈൽ', 'എന്റെ വിവരങ്ങൾ'] },
  { key: 'change_password', path: '/change-password', title: 'Change password', titleMl: 'പാസ്‌വേഡ് മാറ്റാനുള്ള പേജ്', description: 'Change the account password', keywords: ['password', 'change password', 'പാസ്‌വേഡ്', 'പാസ്വേഡ്'] },
  { key: 'home', path: '/', title: 'Home page', titleMl: 'ഹോം പേജ്', description: 'The landing page with the sthanis and kovilakams', keywords: ['home', 'sthanis', 'kovilakams', 'landing', 'ഹോം', 'സ്ഥാനി', 'കോവിലകം'] },
  { key: 'admin', path: '/admin', title: 'Admin', titleMl: 'അഡ്മിൻ', description: 'Join requests, sthanis, kovilakams and assistant plans', keywords: ['admin', 'requests', 'join requests', 'approvals', 'അഡ്മിൻ', 'അപേക്ഷ'], adminOnly: true },
  { key: 'admin_sthanis', path: '/admin?tab=sthanis', title: 'Admin · Sthanis', titleMl: 'സ്ഥാനികൾ (അഡ്മിൻ)', description: 'Add, edit or reorder sthanis', keywords: ['manage sthanis', 'add sthani'], adminOnly: true },
  { key: 'admin_kovilakams', path: '/admin?tab=kovilakams', title: 'Admin · Kovilakams', titleMl: 'കോവിലകങ്ങൾ (അഡ്മിൻ)', description: 'Kovilakam photos', keywords: ['kovilakam photos'], adminOnly: true },
  { key: 'admin_assistant', path: '/admin?tab=assistant', title: 'Admin · Assistant', titleMl: 'സഹായി സെറ്റിംഗ്സ് (അഡ്മിൻ)', description: 'Assistant plans and settings, and the Gemini API key', keywords: ['assistant plans', 'subscriptions', 'gemini key', 'api key', 'ജെമിനി കീ'], adminOnly: true },
];

/** Pages that need no entry: sign-in pages and per-member pages. */
const EXEMPT = [/^\/login/, /^\/register/, /^\/profile\//];

export const screenForPath = (pathname: string) =>
  SCREENS.find((screen) => screen.path.split('?')[0] === pathname) || null;

const warned = new Set<string>();

/**
 * Development check, run on every navigation: warns when a screen is not in this
 * list, so a new feature is never left out of the assistant.
 */
export const warnIfUnknownScreen = (pathname: string) => {
  if (process.env.NODE_ENV === 'production' || warned.has(pathname)) return;
  if (screenForPath(pathname) || EXEMPT.some((pattern) => pattern.test(pathname))) return;
  warned.add(pathname);
  console.warn(`[assistant] "${pathname}" is not in src/assistant/routes.ts, so the assistant cannot open it by name. Add it there (and a skills file for the feature).`);
};
