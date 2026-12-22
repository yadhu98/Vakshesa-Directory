import { authService, getCurrentUser } from '../../services/api';
import { registerSkills } from '../registry';
import { fullName, settle } from '../text';
import { setAssistantOn } from '../visibility';
import { isStandalone } from '../../install/installState';

registerSkills('settings', [
  {
    name: 'turn_off_assistant',
    description: 'Hide the assistant (you) on this phone, when the member asks to turn you off. They can turn you back on in My Profile → Settings.',
    confirm: async (_args, ctx) => (ctx.language === 'ml'
      ? 'സഹായിയെ ഓഫ് ചെയ്യട്ടെ? My Profile-ൽ നിന്ന് വീണ്ടും ഓണാക്കാം.'
      : 'Turn off the assistant? You can turn it back on in My Profile.'),
    run: async () => {
      const user = getCurrentUser();
      // Wait a moment so the member can read and hear the reply first.
      window.setTimeout(() => setAssistantOn(user?._id || user?.id, false), 3500);
      return { data: { turning_off: true, turn_back_on: 'My Profile → Settings → Sahayi assistant' } };
    },
  },
  {
    name: 'add_to_home_screen',
    description: "Help the member put the app on their phone's home screen (install it as an icon), so they can open it without typing the web address. Opens the Add to home screen box.",
    run: async () => {
      if (isStandalone()) return { data: { already: true } };
      window.dispatchEvent(new CustomEvent('vk:show-install'));
      return { data: { opened: 'Add to home screen box', next_step: 'Tap Add to home screen and follow the steps shown.' } };
    },
  },
  {
    name: 'set_theme',
    description: 'Switch the app between light mode and dark mode.',
    parameters: { type: 'object', properties: { mode: { type: 'string', enum: ['light', 'dark'] } }, required: ['mode'] },
    run: async (args) => {
      window.dispatchEvent(new CustomEvent('vk:set-theme', { detail: args.mode }));
      return { data: { mode: args.mode } };
    },
  },
  {
    name: 'set_assistant_language',
    description: 'Set the language the assistant replies in: en (always English), ml (always Malayalam), or auto (match whatever the member speaks — the default).',
    parameters: { type: 'object', properties: { language: { type: 'string', enum: ['auto', 'en', 'ml'] } }, required: ['language'] },
    run: async (args) => {
      window.dispatchEvent(new CustomEvent('sahayi:set-language', { detail: args.language }));
      return { data: { language: args.language } };
    },
  },
  {
    name: 'my_profile',
    description: "The member's own basic details: name, kovilakam, role.",
    run: async () => {
      const user = getCurrentUser();
      return { data: { name: fullName(user), house: user?.house || null, role: user?.role, occupation: user?.occupation || null } };
    },
  },
  {
    name: 'sign_out',
    description: 'Sign the member out of the app.',
    confirm: (_args, ctx) => (ctx.language === 'ml' ? 'ആപ്പിൽ നിന്ന് സൈൻ ഔട്ട് ചെയ്യട്ടെ?' : 'Sign out of the app?'),
    run: async (_args, ctx) => {
      await authService.logout();
      ctx.navigate('/login');
      await settle();
      return { data: { signedOut: true } };
    },
  },
]);
