import { Response } from 'express';
import { AuthRequest } from '../middleware/auth';
import { db } from '../config/storage';

/* ------------------------------------------------------------------ *
 * In-app notifications for the bell in the header.
 *
 * Built from what already happened in the family (feed posts, new
 * calendar events, event reminders, announcements and — for admins —
 * join requests), so nothing extra has to be stored per item. A member's
 * `notificationsSeenAt` marks what they have already seen.
 * ------------------------------------------------------------------ */

type Kind = 'post' | 'event' | 'reminder' | 'announcement' | 'request';

interface Notification {
  id: string;
  kind: Kind;
  title: string;
  body: string;
  at: string;
  link: string;
  image?: string | null;
}

const WINDOW_DAYS = 45;
const MAX_ITEMS = 40;
const DAY = 24 * 60 * 60 * 1000;

const isAdmin = (req: AuthRequest) => req.user?.role === 'admin' || !!req.user?.isSuperUser;
const fullName = (user: any) => (user ? `${user.firstName || ''} ${user.lastName || ''}`.trim() : '') || 'A family member';
const snippet = (value: unknown, max = 110) => {
  const text = String(value || '').replace(/\s+/g, ' ').trim();
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
};
const localDateKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const formatEventDate = (key: string, time?: string | null) => {
  const [y, m, d] = key.split('-').map(Number);
  const label = new Date(y, m - 1, d).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
  if (!time) return label;
  const [hh, mm] = time.split(':').map(Number);
  return `${label} · ${new Date(2000, 0, 1, hh, mm).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}`;
};

const collect = async (req: AuthRequest): Promise<Notification[]> => {
  const familyId = req.user?.familyId;
  const viewerId = String(req.user?.id);
  const since = Date.now() - WINDOW_DAYS * DAY;
  const items: Notification[] = [];
  const users = new Map<string, any>();
  const userOf = async (id: string) => {
    if (!id) return null;
    if (!users.has(id)) users.set(id, await db.findById('users', id));
    return users.get(id);
  };

  // Feed posts by other members
  const posts = await db.find('posts', { familyId, status: 'published' });
  for (const post of posts) {
    const at = new Date(post.publishedAt || post.createdAt);
    if (at.getTime() < since || String(post.authorId) === viewerId) continue;
    const media: any[] = post.media || [];
    const photos = media.filter(m => m.kind === 'image').length;
    const video = media.some(m => m.kind === 'youtube');
    const what = video ? 'a video' : photos > 1 ? `${photos} photos` : photos === 1 ? 'a photo' : 'a post';
    const author = await userOf(String(post.authorId));
    items.push({
      id: `post:${post._id}`,
      kind: 'post',
      title: `${fullName(author) || post.authorName} shared ${what}`,
      body: snippet(post.text) || 'Tap to see it in the feed',
      at: at.toISOString(),
      link: `/feed#post-${post._id}`,
    });
  }

  // Announcements, new calendar events and reminders for events today / tomorrow
  const announcements = await db.find('announcements', { familyId, isPublished: true });
  const todayKey = localDateKey(new Date());
  const tomorrowKey = localDateKey(new Date(Date.now() + DAY));
  const startOfToday = new Date(); startOfToday.setHours(0, 0, 0, 0);
  for (const item of announcements) {
    const at = new Date(item.publishedAt || item.createdAt);
    const mine = String(item.authorId) === viewerId;
    if (item.eventDate) {
      if (at.getTime() >= since && !mine) {
        items.push({
          id: `event:${item._id}`,
          kind: 'event',
          title: `New event: ${item.title || 'Family event'}`,
          body: formatEventDate(item.eventDate, item.eventStartTime),
          at: at.toISOString(),
          link: `/calendar?date=${item.eventDate}`,
        });
      }
      if (item.eventDate === todayKey || item.eventDate === tomorrowKey) {
        const isToday = item.eventDate === todayKey;
        items.push({
          id: `reminder:${item._id}:${item.eventDate}:${isToday ? 'today' : 'tomorrow'}`,
          kind: 'reminder',
          title: `${isToday ? 'Today' : 'Tomorrow'}: ${item.title || 'Family event'}`,
          body: item.eventStartTime ? `Starts at ${formatEventDate(item.eventDate, item.eventStartTime).split(' · ')[1]}` : 'All day',
          // Reminders surface at the start of the day they are about (or the day before).
          at: new Date(Math.max(startOfToday.getTime(), at.getTime())).toISOString(),
          link: `/calendar?date=${item.eventDate}`,
        });
      }
    } else if (at.getTime() >= since && !mine) {
      items.push({
        id: `announcement:${item._id}`,
        kind: 'announcement',
        title: `${item.authorName || 'Admin'} posted an announcement`,
        body: snippet(item.title || item.content),
        at: at.toISOString(),
        link: `/announcements#announcement-${item._id}`,
      });
    }
  }

  // Join requests waiting for an admin
  if (isAdmin(req)) {
    const pending = await db.find('users', { familyId, membershipStatus: 'Pending' });
    for (const user of pending) {
      const at = new Date(user.createdAt || Date.now());
      if (at.getTime() < since) continue;
      items.push({
        id: `request:${user._id}`,
        kind: 'request',
        title: `${fullName(user)} asked to join`,
        body: user.house ? `${user.house} · waiting for approval` : 'Waiting for approval',
        at: at.toISOString(),
        link: '/admin',
      });
    }
  }

  return items.sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime()).slice(0, MAX_ITEMS);
};

/** GET /api/notifications — newest first, with an unread count. */
export const list = async (req: AuthRequest, res: Response): Promise<void> => {
  const viewer = await db.findById('users', String(req.user?.id));
  const items = await collect(req);
  // First visit: treat the last week as new so the bell is not empty or overwhelming.
  const seenAt = viewer?.notificationsSeenAt ? new Date(viewer.notificationsSeenAt).getTime() : Date.now() - 7 * DAY;
  const withState = items.map(item => ({ ...item, unread: new Date(item.at).getTime() > seenAt }));
  res.json({ items: withState, unread: withState.filter(item => item.unread).length, seenAt: new Date(seenAt).toISOString() });
};

/** POST /api/notifications/seen — mark everything up to now as seen. */
export const markSeen = async (req: AuthRequest, res: Response): Promise<void> => {
  const now = new Date();
  await db.update('users', String(req.user?.id), { notificationsSeenAt: now });
  res.json({ seenAt: now.toISOString() });
};
