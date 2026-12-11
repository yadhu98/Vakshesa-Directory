import { registerSkills } from '../registry';
import { SCREENS, screenForPath } from '../routes';
import { settle } from '../text';

registerSkills('navigation', [
  {
    name: 'open_screen',
    description: `Open a screen of the app. Screens: ${SCREENS.map((s) => `${s.key} (${s.description}${s.adminOnly ? '; admins only' : ''})`).join('; ')}.`,
    parameters: {
      type: 'object',
      properties: { screen: { type: 'string', enum: SCREENS.map((s) => s.key), description: 'Which screen to open' } },
      required: ['screen'],
    },
    run: async (args, ctx) => {
      const entry = SCREENS.find((s) => s.key === args.screen);
      if (!entry) return { data: { error: 'Unknown screen' } };
      if (entry.adminOnly && !ctx.isAdmin) return { data: { error: 'Only admins can open this screen' } };
      ctx.navigate(entry.path);
      await settle(600);
      return { data: { opened: entry.title } };
    },
  },
  {
    name: 'current_screen',
    description: 'Which screen the member is on now.',
    run: async () => {
      const entry = screenForPath(window.location.pathname);
      return { data: { screen: entry?.title || window.location.pathname, path: window.location.pathname } };
    },
  },
]);
