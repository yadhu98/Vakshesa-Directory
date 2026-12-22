import { announcementService, notificationService } from '../../services/api';
import { registerSkills } from '../registry';
import { relativeDay } from '../text';

registerSkills('announcements', [
  {
    name: 'read_announcements',
    description: 'The latest family announcements (newest first), to read aloud.',
    parameters: { type: 'object', properties: { count: { type: 'integer', description: '1-10, default 3' } } },
    run: async (args, ctx) => {
      const count = Math.min(10, Math.max(1, Number(args.count) || 3));
      const res = await announcementService.list();
      const items: any[] = (res.data?.announcements || []).slice(0, count);
      return {
        data: { announcements: items.map((a) => ({ title: a.title || null, text: String(a.content || '').slice(0, 700), by: a.authorName, when: relativeDay(a.publishedAt, ctx.language), event_date: a.eventDate || null })) },
        display: { kind: 'list', items: items.map((a) => ({ title: a.title || String(a.content || '').slice(0, 60), subtitle: a.authorName, link: `/announcements#announcement-${a._id}` })) },
      };
    },
  },
  {
    name: 'read_notifications',
    description: "The member's notifications (the bell): new posts, events, reminders and, for admins, join requests.",
    run: async () => {
      const res = await notificationService.list();
      return {
        data: { unread: res.data.unread, items: res.data.items.slice(0, 10).map((n) => ({ kind: n.kind, title: n.title, text: n.body, new: n.unread })) },
        display: { kind: 'list', items: res.data.items.slice(0, 10).map((n) => ({ title: n.title, subtitle: n.body, link: n.link })) },
      };
    },
  },
]);
