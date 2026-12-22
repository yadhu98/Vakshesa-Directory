import { Response } from 'express';
import { AuthRequest } from '../middleware/auth';
import { db } from '../config/storage';

const COLLECTION = 'posts';
const MAX_TEXT = 5000;
const MAX_IMAGES = 10;
const MAX_VIDEOS = 1;
const MAX_IMAGE_BYTES = 2.5 * 1024 * 1024;
const MAX_TOTAL_IMAGE_BYTES = 7 * 1024 * 1024; // base64 adds ~33%; must stay under the 10 MB JSON limit
const PAGE_SIZE = 10;
const IMAGE_PATTERN = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/;
const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;

const isAdmin = (req: AuthRequest) => req.user?.role === 'admin' || !!req.user?.isSuperUser;
/** Member posting (with admin approval) is planned for a later phase. */
const memberPostsEnabled = () => process.env.FEED_MEMBER_POSTS === 'true';

/** Accepts a bare video id or any common YouTube / YouTube Studio URL. */
export const parseYoutubeId = (input: unknown): string | null => {
  const value = String(input ?? '').trim();
  if (!value) return null;
  if (VIDEO_ID.test(value)) return value;
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase().replace(/^(www|m|music)\./, '');
    let id: string | null | undefined = null;
    if (host === 'youtu.be') id = url.pathname.split('/').filter(Boolean)[0];
    else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
      id = url.searchParams.get('v') || url.pathname.match(/^\/(?:shorts|embed|live|v)\/([^/?#]+)/)?.[1];
    } else if (host === 'studio.youtube.com') id = url.pathname.match(/^\/video\/([^/?#]+)/)?.[1];
    return id && VIDEO_ID.test(id) ? id : null;
  } catch {
    return null;
  }
};

const serialize = async (post: any, viewerId: string, authorCache: Map<string, any>) => {
  if (!authorCache.has(post.authorId)) authorCache.set(post.authorId, await db.findById('users', String(post.authorId)));
  const author = authorCache.get(post.authorId);
  const likedBy: string[] = Array.isArray(post.likedBy) ? post.likedBy : [];
  return {
    _id: String(post._id),
    text: post.text || '',
    media: (post.media || []).map((item: any) => item.kind === 'youtube'
      ? { kind: 'youtube', videoId: item.videoId }
      : { kind: 'image', src: item.data, width: item.width || null, height: item.height || null }),
    status: post.status,
    author: {
      _id: String(post.authorId),
      name: author ? `${author.firstName || ''} ${author.lastName || ''}`.trim() || post.authorName : post.authorName,
      profilePicture: author?.profilePicture || null,
      house: author?.house || null,
      isAdmin: author ? author.role === 'admin' || !!author.isSuperUser : false,
    },
    likeCount: likedBy.length,
    likedByMe: likedBy.includes(viewerId),
    publishedAt: post.publishedAt || null,
    createdAt: post.createdAt,
    rejectionReason: post.status === 'rejected' ? post.rejectionReason || null : undefined,
  };
};

const sortNewest = (a: any, b: any) =>
  new Date(b.publishedAt || b.createdAt).getTime() - new Date(a.publishedAt || a.createdAt).getTime();

type Parsed = { fields: { text: string; media: any[] } } | { error: string };

const parsePost = (body: any): Parsed => {
  const text = String(body?.text ?? '').trim();
  if (text.length > MAX_TEXT) return { error: `Keep the text under ${MAX_TEXT} characters` };

  const images: unknown[] = Array.isArray(body?.images) ? body.images : [];
  const videos: unknown[] = Array.isArray(body?.youtube) ? body.youtube : body?.youtube ? [body.youtube] : [];
  if (images.length > MAX_IMAGES) return { error: `Add at most ${MAX_IMAGES} photos to a post` };
  if (videos.length > MAX_VIDEOS) return { error: 'Add one video per post' };

  const media: any[] = [];
  let total = 0;
  for (const image of images) {
    const raw = typeof image === 'string' ? image : (image as any)?.data;
    const match = typeof raw === 'string' ? raw.match(IMAGE_PATTERN) : null;
    if (!match) return { error: 'Photos must be JPG, PNG or WEBP images' };
    const bytes = Buffer.byteLength(match[2], 'base64');
    if (bytes > MAX_IMAGE_BYTES) return { error: 'Each photo must be 2.5 MB or smaller' };
    total += bytes;
    const width = Number((image as any)?.width) || undefined;
    const height = Number((image as any)?.height) || undefined;
    media.push({ kind: 'image', mimeType: match[1], data: raw, width, height });
  }
  if (total > MAX_TOTAL_IMAGE_BYTES) return { error: 'The photos in one post must add up to 7 MB or less' };

  for (const video of videos) {
    const videoId = parseYoutubeId(video);
    if (!videoId) return { error: 'Enter a valid YouTube link or video ID' };
    media.push({ kind: 'youtube', videoId });
  }

  if (!text && media.length === 0) return { error: 'Write something or add a photo or video' };
  return { fields: { text, media } };
};

const timeOf = (item: any) => new Date(item.publishedAt || item.createdAt).getTime();

/** A calendar event (an announcement with a date) shown as a card in the feed. */
const serializeEvent = async (item: any, authorCache: Map<string, any>) => {
  if (item.authorId && !authorCache.has(item.authorId)) authorCache.set(item.authorId, await db.findById('users', String(item.authorId)));
  const author = item.authorId ? authorCache.get(item.authorId) : null;
  const image = Array.isArray(item.images) && item.images[0]?.data ? item.images[0].data : null;
  return {
    _id: `event-${item._id}`,
    type: 'event' as const,
    text: '',
    media: [],
    status: 'published',
    author: {
      _id: String(item.authorId || ''),
      name: author ? `${author.firstName || ''} ${author.lastName || ''}`.trim() || item.authorName : item.authorName,
      profilePicture: author?.profilePicture || null,
      house: author?.house || null,
      isAdmin: author ? author.role === 'admin' || !!author.isSuperUser : true,
    },
    likeCount: 0,
    likedByMe: false,
    publishedAt: item.publishedAt || item.createdAt || null,
    createdAt: item.createdAt || item.publishedAt,
    event: {
      id: String(item._id),
      title: item.title || 'Family event',
      description: String(item.content || '').slice(0, 1200),
      date: item.eventDate,
      startTime: item.eventStartTime || null,
      endTime: item.eventEndTime || null,
      url: item.url || null,
      image,
    },
  };
};

/** GET /api/feed?before=<ISO date>&limit=10 — posts and calendar events, newest first. */
export const list = async (req: AuthRequest, res: Response): Promise<void> => {
  const limit = Math.min(Math.max(Number(req.query.limit) || PAGE_SIZE, 1), 30);
  const before = req.query.before ? new Date(String(req.query.before)) : null;
  const familyId = req.user?.familyId;
  const posts = (await db.find(COLLECTION, { familyId, status: 'published' })).map(post => ({ kind: 'post', item: post }));
  const events = (await db.find('announcements', { familyId, isPublished: true }))
    .filter((item: any) => !!item.eventDate)
    .map(item => ({ kind: 'event', item }));
  const merged = [...posts, ...events].sort((a, b) => timeOf(b.item) - timeOf(a.item));
  const page = (before && !Number.isNaN(before.getTime())
    ? merged.filter(entry => timeOf(entry.item) < before.getTime())
    : merged).slice(0, limit);
  const cache = new Map<string, any>();
  const items = await Promise.all(page.map(entry => entry.kind === 'event'
    ? serializeEvent(entry.item, cache)
    : serialize(entry.item, String(req.user?.id), cache).then(post => ({ ...post, type: 'post' as const }))));
  const last = page[page.length - 1];
  res.json({
    posts: items,
    nextCursor: page.length === limit && last ? new Date(timeOf(last.item)).toISOString() : null,
    canPost: isAdmin(req) || memberPostsEnabled(),
    postsNeedApproval: !isAdmin(req),
  });
};

/** POST /api/feed — admins publish directly; members (when enabled) submit for approval. */
export const create = async (req: AuthRequest, res: Response): Promise<void> => {
  const admin = isAdmin(req);
  if (!admin && !memberPostsEnabled()) {
    res.status(403).json({ message: 'Only admins can post to the feed right now' });
    return;
  }
  const parsed = parsePost(req.body);
  if ('error' in parsed) { res.status(400).json({ message: parsed.error }); return; }
  const author = await db.findById('users', String(req.user?.id));
  const now = new Date();
  const record = await db.create(COLLECTION, {
    ...parsed.fields,
    familyId: req.user?.familyId,
    authorId: String(req.user?.id),
    authorName: `${author?.firstName || ''} ${author?.lastName || ''}`.trim() || 'Member',
    status: admin ? 'published' : 'pending',
    likedBy: [],
    publishedAt: admin ? now : null,
    reviewedBy: admin ? String(req.user?.id) : null,
    reviewedAt: admin ? now : null,
    rejectionReason: null,
  });
  res.status(201).json({ post: await serialize(record, String(req.user?.id), new Map()) });
};

const findOwnFamilyPost = async (req: AuthRequest) => {
  const post = await db.findById(COLLECTION, String(req.params.id));
  return post && post.familyId === req.user?.familyId ? post : null;
};

/** DELETE /api/feed/:id — admins, or the author of the post. */
export const remove = async (req: AuthRequest, res: Response): Promise<void> => {
  const post = await findOwnFamilyPost(req);
  if (!post) { res.status(404).json({ message: 'Post not found' }); return; }
  if (!isAdmin(req) && String(post.authorId) !== String(req.user?.id)) {
    res.status(403).json({ message: 'You can only delete your own posts' });
    return;
  }
  await db.deleteOne(COLLECTION, { _id: String(post._id) });
  res.json({ message: 'Post deleted' });
};

/** POST /api/feed/:id/like — toggles the viewer's like. */
export const toggleLike = async (req: AuthRequest, res: Response): Promise<void> => {
  const post = await findOwnFamilyPost(req);
  if (!post || post.status !== 'published') { res.status(404).json({ message: 'Post not found' }); return; }
  const viewer = String(req.user?.id);
  const likedBy: string[] = Array.isArray(post.likedBy) ? post.likedBy : [];
  const liked = !likedBy.includes(viewer);
  const next = liked ? [...likedBy, viewer] : likedBy.filter(id => id !== viewer);
  await db.update(COLLECTION, String(post._id), { likedBy: next });
  res.json({ liked, likeCount: next.length });
};

/** GET /api/feed/pending — admin review queue (for member posts, later phase). */
export const listPending = async (req: AuthRequest, res: Response): Promise<void> => {
  const pending = (await db.find(COLLECTION, { familyId: req.user?.familyId, status: 'pending' }))
    .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
  const cache = new Map<string, any>();
  res.json({ posts: await Promise.all(pending.map(post => serialize(post, String(req.user?.id), cache))) });
};

/** PATCH /api/feed/:id/review — body: { action: 'approve' | 'reject', reason? }. */
export const review = async (req: AuthRequest, res: Response): Promise<void> => {
  const post = await findOwnFamilyPost(req);
  if (!post) { res.status(404).json({ message: 'Post not found' }); return; }
  if (post.status !== 'pending') { res.status(409).json({ message: 'This post has already been reviewed' }); return; }
  const action = req.body?.action;
  if (action !== 'approve' && action !== 'reject') { res.status(400).json({ message: "action must be 'approve' or 'reject'" }); return; }
  const now = new Date();
  const updated = await db.update(COLLECTION, String(post._id), action === 'approve'
    ? { status: 'published', publishedAt: now, reviewedBy: String(req.user?.id), reviewedAt: now, rejectionReason: null }
    : { status: 'rejected', reviewedBy: String(req.user?.id), reviewedAt: now, rejectionReason: String(req.body?.reason || '').trim().slice(0, 500) || null });
  res.json({ post: await serialize(updated, String(req.user?.id), new Map()) });
};
