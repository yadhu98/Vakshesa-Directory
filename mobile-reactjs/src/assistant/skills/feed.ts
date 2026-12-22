import { feedService, FeedPage, FeedPost } from '../../services/api';
import { registerSkills } from '../registry';
import { relativeDay, settle } from '../text';

const describe = (post: FeedPost, language: 'en' | 'ml') => {
  if (post.type === 'event' && post.event) {
    return {
      post_id: post._id,
      kind: 'event',
      title: post.event.title,
      date: post.event.date,
      time: post.event.startTime || 'all day',
      details: post.event.description.slice(0, 500),
    };
  }
  const photos = post.media.filter((m) => m.kind === 'image').length;
  const videos = post.media.filter((m) => m.kind === 'youtube').length;
  return {
    post_id: post._id,
    kind: 'post',
    by: post.author.name,
    when: relativeDay(post.publishedAt || post.createdAt, language),
    text: post.text.slice(0, 700),
    photos,
    videos,
    likes: post.likeCount,
    liked_by_member: post.likedByMe,
  };
};

const loadPosts = async (count: number) => {
  const posts: FeedPost[] = [];
  let cursor: string | null = null;
  do {
    const res: { data: FeedPage } = await feedService.list(cursor);
    posts.push(...res.data.posts);
    cursor = res.data.nextCursor;
  } while (cursor && posts.length < count);
  return posts.slice(0, count);
};

const openPost = async (id: string, navigate: (to: string) => void) => {
  navigate(`/feed#post-${id}`);
  await settle(900);
};

registerSkills('feed', [
  {
    name: 'read_feed',
    description: 'Get the latest feed posts (newest first) to read them aloud: who posted, when, the text, and whether there are photos or videos. Events in the feed are included.',
    parameters: { type: 'object', properties: { count: { type: 'integer', description: 'How many posts, 1-10 (default 3)' } } },
    run: async (args, ctx) => {
      const count = Math.min(10, Math.max(1, Number(args.count) || 3));
      const posts = await loadPosts(count);
      return {
        data: { posts: posts.map((p) => describe(p, ctx.language)) },
        display: { kind: 'list', items: posts.map((p) => ({ title: p.type === 'event' ? p.event?.title || 'Event' : p.author.name, subtitle: (p.type === 'event' ? p.event?.date : p.text.slice(0, 90)) || '', link: `/feed#post-${p._id}` })) },
      };
    },
  },
  {
    name: 'open_post',
    description: 'Show one feed post on screen (scrolls to it in the feed).',
    parameters: { type: 'object', properties: { post_id: { type: 'string' } }, required: ['post_id'] },
    run: async (args, ctx) => {
      await openPost(String(args.post_id), ctx.navigate);
      return { data: { opened: true } };
    },
  },
  {
    name: 'like_post',
    description: 'Like a feed post for the member (or remove their like when unlike is true).',
    parameters: { type: 'object', properties: { post_id: { type: 'string' }, unlike: { type: 'boolean' } }, required: ['post_id'] },
    run: async (args) => {
      const posts = await loadPosts(30);
      const post = posts.find((p) => p._id === args.post_id);
      if (!post || post.type === 'event') return { data: { error: 'Post not found' } };
      const wantLiked = !args.unlike;
      if (post.likedByMe === wantLiked) return { data: { liked: wantLiked, already: true } };
      const res = await feedService.toggleLike(post._id);
      window.dispatchEvent(new CustomEvent('vk:feed-changed'));
      return { data: { liked: res.data.liked, likes: res.data.likeCount } };
    },
  },
  {
    name: 'play_video',
    description: 'Open a feed post that has a video and start playing it.',
    parameters: { type: 'object', properties: { post_id: { type: 'string' } }, required: ['post_id'] },
    run: async (args, ctx) => {
      await openPost(String(args.post_id), ctx.navigate);
      const play = document.querySelector<HTMLElement>(`#post-${CSS.escape(String(args.post_id))} .yt__play, #post-${CSS.escape(String(args.post_id))} .yt__surface`);
      if (!play) return { data: { error: 'This post has no video' } };
      play.click();
      return { data: { playing: true, note: 'If it does not start, the member can tap the video.' } };
    },
  },
  {
    name: 'create_feed_post',
    description: 'Publish a text post to the family feed, optionally with a YouTube link. Only for members allowed to post (admins).',
    adminOnly: true,
    parameters: {
      type: 'object',
      properties: { text: { type: 'string', description: 'The post text, as the member said it' }, youtube_url: { type: 'string', description: 'Optional YouTube link' } },
      required: ['text'],
    },
    confirm: (args, ctx) => ctx.language === 'ml'
      ? `ഈ പോസ്റ്റ് പ്രസിദ്ധീകരിക്കട്ടെ?\n"${String(args.text).slice(0, 200)}"`
      : `Publish this post?\n"${String(args.text).slice(0, 200)}"`,
    run: async (args) => {
      const res = await feedService.create({ text: String(args.text || ''), images: [], ...(args.youtube_url ? { youtube: String(args.youtube_url) } : {}) });
      window.dispatchEvent(new CustomEvent('vk:feed-changed'));
      return { data: { posted: true, post_id: res.data.post._id, status: res.data.post.status } };
    },
  },
]);
