import { announcementService } from '../../services/api';
import { registerSkills } from '../registry';
import { settle } from '../text';

const ymd = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

registerSkills('calendar', [
  {
    name: 'list_events',
    description: 'Family events from the calendar. when: upcoming (default), today, tomorrow, this_week, this_month, past.',
    parameters: { type: 'object', properties: { when: { type: 'string', enum: ['upcoming', 'today', 'tomorrow', 'this_week', 'this_month', 'past'] } } },
    run: async (args) => {
      const res = await announcementService.list();
      const items: any[] = (res.data?.announcements || []).filter((a: any) => a.eventDate);
      const today = new Date();
      const t = ymd(today);
      const tomorrow = ymd(new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1));
      const weekEnd = ymd(new Date(today.getFullYear(), today.getMonth(), today.getDate() + 7));
      const month = t.slice(0, 7);
      const when = args.when || 'upcoming';
      const picked = items.filter((a) => {
        const d = a.eventDate as string;
        if (when === 'today') return d === t;
        if (when === 'tomorrow') return d === tomorrow;
        if (when === 'this_week') return d >= t && d <= weekEnd;
        if (when === 'this_month') return d.startsWith(month);
        if (when === 'past') return d < t;
        return d >= t;
      }).sort((a, b) => (when === 'past' ? b.eventDate.localeCompare(a.eventDate) : a.eventDate.localeCompare(b.eventDate))).slice(0, 10);
      return {
        data: { today: t, events: picked.map((a) => ({ title: a.title || a.content.slice(0, 60), date: a.eventDate, start: a.eventStartTime || 'all day', end: a.eventEndTime || null, details: String(a.content || '').slice(0, 400) })) },
        display: { kind: 'list', items: picked.map((a) => ({ title: a.title || 'Event', subtitle: `${a.eventDate}${a.eventStartTime ? ` · ${a.eventStartTime}` : ''}`, link: `/calendar?date=${a.eventDate}` })) },
      };
    },
  },
  {
    name: 'open_calendar_date',
    description: 'Open the calendar on a date (YYYY-MM-DD).',
    parameters: { type: 'object', properties: { date: { type: 'string', description: 'YYYY-MM-DD' } }, required: ['date'] },
    run: async (args, ctx) => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(args.date))) return { data: { error: 'Use YYYY-MM-DD' } };
      ctx.navigate(`/calendar?date=${args.date}`);
      await settle(600);
      return { data: { opened: args.date } };
    },
  },
]);
