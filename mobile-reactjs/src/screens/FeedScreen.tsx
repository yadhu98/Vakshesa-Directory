import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Image as ImageIcon, Youtube, X, Trash2, MoreHorizontal, ChevronLeft, ChevronRight } from 'feather-icons-react';
import AppHeader from '../components/AppHeader';
import Modal from '../components/Modal';
import YouTubePlayer from '../components/YouTubePlayer';
import EventCard from '../components/EventCard';
import { FeedPost, feedService, getCurrentUser, isAdminUser, NewPost } from '../services/api';
import { compressImage, parseYoutubeId, relativeTime, youtubeThumbnail } from '../utils/media';
import './FeedScreen.css';

const MAX_PHOTOS = 10;
const LONG_TEXT = 280;

const initialsOf = (name: string) => name.split(' ').filter(Boolean).map(part => part[0]).join('').slice(0, 2).toUpperCase() || '·';

const Avatar: React.FC<{ name: string; src?: string | null; size?: number }> = ({ name, src, size = 42 }) => (
  src
    ? <img className="fd-avatar" src={src} alt="" style={{ width: size, height: size }} />
    : <span className="fd-avatar fd-avatar--initials" style={{ width: size, height: size, fontSize: size * 0.4 }} aria-hidden="true">{initialsOf(name)}</span>
);

const Heart: React.FC<{ filled: boolean }> = ({ filled }) => (
  <svg viewBox="0 0 24 24" width="21" height="21" aria-hidden="true">
    <path d="M12 20.3s-7.6-4.6-9.4-9.4C1.4 7.6 3.5 4.3 6.9 4.3c2 0 3.6 1.1 5.1 3 1.5-1.9 3.1-3 5.1-3 3.4 0 5.5 3.3 4.3 6.6-1.8 4.8-9.4 9.4-9.4 9.4Z"
      fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
  </svg>
);

/* ---------------- Photo grid + viewer ---------------- */

const PhotoGrid: React.FC<{ images: { src: string; width: number | null; height: number | null }[]; onOpen: (index: number) => void }> = ({ images, onOpen }) => {
  const shown = images.slice(0, 4);
  const extra = images.length - shown.length;
  const single = images.length === 1 ? images[0] : null;
  // A single photo keeps its shape, clamped between 4:5 portrait and 16:9 landscape.
  const ratio = single?.width && single?.height ? Math.min(Math.max(single.width / single.height, 0.8), 1.78) : 1.33;
  return (
    <div className={`fd-photos fd-photos--${Math.min(images.length, 4)}`} style={single ? { aspectRatio: String(ratio) } : undefined}>
      {shown.map((image, index) => (
        <button key={index} type="button" className="fd-photo" onClick={() => onOpen(index)} aria-label={`Open photo ${index + 1} of ${images.length}`}>
          <img src={image.src} alt="" loading="lazy" />
          {index === shown.length - 1 && extra > 0 && <span className="fd-photo__more">+{extra}</span>}
        </button>
      ))}
    </div>
  );
};

const Lightbox: React.FC<{ images: string[]; start: number; open: boolean; onClose: () => void }> = ({ images, start, open, onClose }) => {
  const [index, setIndex] = useState(start);
  const touchX = useRef<number | null>(null);
  useEffect(() => { if (open) setIndex(start); }, [open, start]);
  const go = useCallback((delta: number) => setIndex(current => (current + delta + images.length) % images.length), [images.length]);
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'ArrowRight') go(1);
      if (event.key === 'ArrowLeft') go(-1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, go]);

  return (
    <Modal open={open} onClose={onClose} variant="fullscreen" label="Photo viewer" zIndex={1500}>
      <div
        className="fd-viewer"
        onTouchStart={event => { touchX.current = event.touches[0].clientX; }}
        onTouchEnd={event => {
          if (touchX.current === null) return;
          const delta = event.changedTouches[0].clientX - touchX.current;
          if (Math.abs(delta) > 45) go(delta < 0 ? 1 : -1);
          touchX.current = null;
        }}
        onClick={event => { if (event.target === event.currentTarget) onClose(); }}
      >
        <img key={index} className="fd-viewer__img" src={images[index]} alt={`${index + 1} of ${images.length}`} />
        <button type="button" className="fd-viewer__close" onClick={onClose} aria-label="Close"><X size={20} /></button>
        {images.length > 1 && <>
          <button type="button" className="fd-viewer__nav fd-viewer__nav--prev" onClick={() => go(-1)} aria-label="Previous photo"><ChevronLeft size={24} /></button>
          <button type="button" className="fd-viewer__nav fd-viewer__nav--next" onClick={() => go(1)} aria-label="Next photo"><ChevronRight size={24} /></button>
          <span className="fd-viewer__count">{index + 1} / {images.length}</span>
        </>}
      </div>
    </Modal>
  );
};

/* ---------------- Post card ---------------- */

interface PostCardProps {
  post: FeedPost;
  canDelete: boolean;
  onDelete: (post: FeedPost) => void;
  onLike: (post: FeedPost) => void;
  fresh?: boolean;
}

const PostCard: React.FC<PostCardProps> = ({ post, canDelete, onDelete, onLike, fresh }) => {
  const [expanded, setExpanded] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [viewer, setViewer] = useState<{ open: boolean; index: number }>({ open: false, index: 0 });
  const [burst, setBurst] = useState(0);
  const images = post.media.filter((item): item is Extract<FeedPost['media'][number], { kind: 'image' }> => item.kind === 'image');
  const videos = post.media.filter((item): item is Extract<FeedPost['media'][number], { kind: 'youtube' }> => item.kind === 'youtube');
  const long = post.text.length > LONG_TEXT;

  const like = () => {
    if (!post.likedByMe) setBurst(value => value + 1);
    onLike(post);
  };

  return (
    <article id={`post-${post._id}`} className={`fd-post${fresh ? ' fd-post--fresh' : ''}`}>
      <header className="fd-post__head">
        <Avatar name={post.author.name} src={post.author.profilePicture} />
        <div className="fd-post__who">
          <span className="fd-post__name">
            {post.author.name}
            {post.author.isAdmin && <span className="fd-badge">Admin</span>}
          </span>
          <span className="fd-post__meta">
            {post.author.house && <>{post.author.house}<span className="fd-dot" aria-hidden="true" /></>}
            <time dateTime={post.publishedAt || post.createdAt}>{relativeTime(post.publishedAt || post.createdAt)}</time>
          </span>
        </div>
        {canDelete && (
          <div className="fd-menu">
            <button type="button" className="fd-icon" onClick={() => setMenuOpen(value => !value)} aria-label="Post options" aria-expanded={menuOpen}>
              <MoreHorizontal size={18} />
            </button>
            {menuOpen && <>
              <button type="button" className="fd-menu__scrim" aria-label="Close menu" onClick={() => setMenuOpen(false)} />
              <div className="fd-menu__list" role="menu">
                <button type="button" role="menuitem" className="fd-menu__item fd-menu__item--danger" onClick={() => { setMenuOpen(false); onDelete(post); }}>
                  <Trash2 size={15} /> Delete post
                </button>
              </div>
            </>}
          </div>
        )}
      </header>

      {post.text && (
        <div className="fd-post__text">
          <p className={long && !expanded ? 'is-clamped' : undefined}>{post.text}</p>
          {long && <button type="button" className="fd-more" onClick={() => setExpanded(value => !value)}>{expanded ? 'Show less' : 'See more'}</button>}
        </div>
      )}

      {videos.map(video => <div key={video.videoId} className="fd-post__media"><YouTubePlayer videoId={video.videoId} /></div>)}
      {images.length > 0 && (
        <div className="fd-post__media">
          <PhotoGrid images={images} onOpen={index => setViewer({ open: true, index })} />
        </div>
      )}

      <footer className="fd-post__foot">
        <button type="button" className={`fd-like${post.likedByMe ? ' is-liked' : ''}`} onClick={like} aria-pressed={post.likedByMe} aria-label={post.likedByMe ? 'Unlike' : 'Like'}>
          <span className="fd-like__icon">
            <Heart filled={post.likedByMe} />
            {burst > 0 && <span key={burst} className="fd-like__burst" aria-hidden="true" />}
          </span>
          <span>{post.likedByMe ? 'Liked' : 'Like'}</span>
        </button>
        {post.likeCount > 0 && (
          <span className="fd-likes" key={post.likeCount}>
            {post.likeCount} {post.likeCount === 1 ? 'like' : 'likes'}
          </span>
        )}
      </footer>

      {images.length > 0 && (
        <Lightbox images={images.map(image => image.src)} start={viewer.index} open={viewer.open} onClose={() => setViewer(current => ({ ...current, open: false }))} />
      )}
    </article>
  );
};

/* ---------------- Composer ---------------- */

const Composer: React.FC<{ open: boolean; onClose: () => void; onPosted: (post: FeedPost) => void; startWith?: 'photo' | 'video' | null }> = ({ open, onClose, onPosted, startWith }) => {
  const me = getCurrentUser();
  const myName = `${me?.firstName || ''} ${me?.lastName || ''}`.trim() || 'You';
  const [text, setText] = useState('');
  const [photos, setPhotos] = useState<NewPost['images']>([]);
  const [videoInput, setVideoInput] = useState('');
  const [showVideo, setShowVideo] = useState(false);
  const [busy, setBusy] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [error, setError] = useState('');
  const fileInput = useRef<HTMLInputElement>(null);
  const videoId = parseYoutubeId(videoInput);

  useEffect(() => {
    if (!open) return;
    setText(''); setPhotos([]); setVideoInput(''); setError(''); setShowVideo(startWith === 'video');
    if (startWith === 'photo') window.setTimeout(() => fileInput.current?.click(), 250);
  }, [open, startWith]);

  const addPhotos = async (files: FileList | null) => {
    if (!files?.length) return;
    const room = MAX_PHOTOS - photos.length;
    const chosen = Array.from(files).filter(file => file.type.startsWith('image/')).slice(0, room);
    if (files.length > room) setError(`You can add up to ${MAX_PHOTOS} photos to one post.`);
    setPreparing(true);
    try {
      const compressed = await Promise.all(chosen.map(file => compressImage(file)));
      setPhotos(current => [...current, ...compressed].slice(0, MAX_PHOTOS));
    } catch (err: any) {
      setError(err?.message || 'One of the photos could not be added.');
    } finally {
      setPreparing(false);
    }
  };

  const submit = async () => {
    setError('');
    if (videoInput.trim() && !videoId) { setError('That doesn’t look like a YouTube link. Paste the video link or its 11-character ID.'); return; }
    if (!text.trim() && !photos.length && !videoId) { setError('Write something or add a photo or video.'); return; }
    setBusy(true);
    try {
      const response = await feedService.create({ text: text.trim(), images: photos, ...(videoId ? { youtube: videoId } : {}) });
      onPosted(response.data.post);
      onClose();
    } catch (err: any) {
      setError(err?.response?.status === 413 ? 'These photos are too large together. Remove a few and try again.' : err?.response?.data?.message || 'Could not post. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const canSubmit = !busy && !preparing && (!!text.trim() || photos.length > 0 || !!videoId);

  return (
    <Modal open={open} onClose={() => { if (!busy) onClose(); }} labelledBy="composer-title" className="fd-composer" closeOnBackdrop={!busy}>
      <div className="fd-composer__head">
        <h2 id="composer-title" className="vk-display">Create post</h2>
        <button type="button" className="vk-icon-btn" onClick={onClose} disabled={busy} aria-label="Close"><X size={16} /></button>
      </div>
      <div className="fd-composer__author">
        <Avatar name={myName} src={me?.profilePicture} size={38} />
        <div>
          <strong>{myName}</strong>
          <span>Visible to all family members</span>
        </div>
      </div>

      <textarea
        className="fd-composer__text"
        value={text}
        onChange={event => setText(event.target.value)}
        placeholder="Share news, a memory, or an update with the family…"
        rows={4}
        maxLength={5000}
        autoFocus
      />

      {photos.length > 0 && (
        <ul className="fd-composer__thumbs">
          {photos.map((photo, index) => (
            <li key={index} className="fd-thumb">
              <img src={photo.data} alt="" />
              <button type="button" className="fd-thumb__remove" onClick={() => setPhotos(current => current.filter((_, i) => i !== index))} aria-label={`Remove photo ${index + 1}`}><X size={13} /></button>
            </li>
          ))}
          {photos.length < MAX_PHOTOS && (
            <li><button type="button" className="fd-thumb fd-thumb--add" onClick={() => fileInput.current?.click()} aria-label="Add more photos">+</button></li>
          )}
        </ul>
      )}
      {preparing && <p className="fd-composer__hint">Preparing photos…</p>}

      {showVideo && (
        <div className="fd-composer__video">
          <label className="vk-label" htmlFor="composer-video">YouTube video link</label>
          <div className="fd-composer__video-row">
            <input id="composer-video" className="vk-field" value={videoInput} onChange={event => setVideoInput(event.target.value)} placeholder="https://youtu.be/… or Studio link" inputMode="url" />
            <button type="button" className="vk-icon-btn" onClick={() => { setVideoInput(''); setShowVideo(false); }} aria-label="Remove video"><X size={15} /></button>
          </div>
          {videoId && (
            <div className="fd-composer__video-preview">
              <img src={youtubeThumbnail(videoId)} alt="" />
              <span>Video ready · it will play inside the app</span>
            </div>
          )}
          {videoInput.trim() && !videoId && <p className="fd-composer__hint fd-composer__hint--warn">Paste a YouTube link (youtu.be, youtube.com or studio.youtube.com) or the video ID.</p>}
        </div>
      )}

      <div className="fd-composer__tools">
        <span>Add to your post</span>
        <button type="button" className="fd-tool" onClick={() => fileInput.current?.click()} disabled={photos.length >= MAX_PHOTOS || busy} aria-label="Add photos"><ImageIcon size={19} /></button>
        <button type="button" className={`fd-tool${showVideo ? ' is-on' : ''}`} onClick={() => setShowVideo(true)} disabled={busy} aria-label="Add a YouTube video"><Youtube size={19} /></button>
      </div>
      <input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={event => { void addPhotos(event.target.files); event.target.value = ''; }} />

      {error && <p className="fd-composer__error" role="alert">{error}</p>}

      <button type="button" className="vk-btn fd-composer__submit" onClick={submit} disabled={!canSubmit}>
        {busy ? 'Posting…' : 'Post'}
      </button>
    </Modal>
  );
};

/* ---------------- Screen ---------------- */

const SkeletonPost = () => (
  <div className="fd-post fd-post--skeleton" aria-hidden="true">
    <div className="fd-post__head"><span className="fd-skel fd-skel--avatar" /><div className="fd-post__who"><span className="fd-skel" style={{ width: '42%' }} /><span className="fd-skel" style={{ width: '26%' }} /></div></div>
    <span className="fd-skel" style={{ width: '88%', margin: '4px 16px' }} />
    <span className="fd-skel fd-skel--media" />
  </div>
);

const FeedScreen: React.FC = () => {
  const me = getCurrentUser();
  const myId = String(me?._id || me?.id || '');
  const admin = isAdminUser();
  const [posts, setPosts] = useState<FeedPost[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [canPost, setCanPost] = useState(admin);
  const [composer, setComposer] = useState<{ open: boolean; startWith: 'photo' | 'video' | null }>({ open: false, startWith: null });
  const [freshId, setFreshId] = useState('');
  const sentinel = useRef<HTMLDivElement>(null);
  const location = useLocation();

  const loadFirst = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await feedService.list();
      setPosts(response.data.posts);
      setCursor(response.data.nextCursor);
      setCanPost(response.data.canPost);
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Could not load the feed.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void loadFirst(); }, [loadFirst]);

  // The assistant liked or posted something: show it.
  useEffect(() => {
    const onChanged = () => { void loadFirst(); };
    window.addEventListener('vk:feed-changed', onChanged);
    return () => window.removeEventListener('vk:feed-changed', onChanged);
  }, [loadFirst]);

  // Opening /feed#post-<id> (e.g. from a notification) scrolls to that post and highlights it.
  useEffect(() => {
    if (loading) return;
    const hash = location.hash.slice(1);
    if (!hash) return;
    const target = document.getElementById(hash);
    if (!target) return;
    target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    target.classList.add('fd-post--focus');
    const timer = window.setTimeout(() => target.classList.remove('fd-post--focus'), 2200);
    return () => window.clearTimeout(timer);
  }, [loading, posts.length, location.hash]);

  const loadMore = useCallback(async () => {
    if (!cursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const response = await feedService.list(cursor);
      setPosts(current => [...current, ...response.data.posts.filter(post => !current.some(existing => existing._id === post._id))]);
      setCursor(response.data.nextCursor);
    } catch {
      /* keep the button so the person can retry */
    } finally {
      setLoadingMore(false);
    }
  }, [cursor, loadingMore]);

  // Load the next page automatically when the end of the list scrolls into view.
  useEffect(() => {
    const node = sentinel.current;
    if (!node || !cursor) return;
    const observer = new IntersectionObserver(entries => { if (entries[0].isIntersecting) void loadMore(); }, { root: document.getElementById('root'), rootMargin: '400px' });
    observer.observe(node);
    return () => observer.disconnect();
  }, [cursor, loadMore]);

  const onLike = async (post: FeedPost) => {
    // Optimistic update, then reconcile with the server.
    setPosts(current => current.map(item => item._id === post._id
      ? { ...item, likedByMe: !item.likedByMe, likeCount: item.likeCount + (item.likedByMe ? -1 : 1) } : item));
    try {
      const response = await feedService.toggleLike(post._id);
      setPosts(current => current.map(item => item._id === post._id ? { ...item, likedByMe: response.data.liked, likeCount: response.data.likeCount } : item));
    } catch {
      setPosts(current => current.map(item => item._id === post._id ? { ...item, likedByMe: post.likedByMe, likeCount: post.likeCount } : item));
    }
  };

  const onDelete = async (post: FeedPost) => {
    if (!window.confirm('Delete this post? This cannot be undone.')) return;
    try {
      await feedService.remove(post._id);
      setPosts(current => current.filter(item => item._id !== post._id));
    } catch (err: any) {
      alert(err?.response?.data?.message || 'Could not delete this post.');
    }
  };

  const onPosted = (post: FeedPost) => {
    if (post.status === 'published') {
      setPosts(current => [post, ...current]);
      setFreshId(post._id);
    } else {
      alert('Thanks! Your post will appear after an admin approves it.');
    }
  };

  const openComposer = (startWith: 'photo' | 'video' | null = null) => setComposer({ open: true, startWith });
  const myName = `${me?.firstName || ''} ${me?.lastName || ''}`.trim() || 'You';

  return (
    <div className="vk-page fd">
      <AppHeader title="Feed" />
      <div className="fd-column">
        {canPost && (
          <section className="fd-compose-card" aria-label="Create a post">
            <div className="fd-compose-card__row">
              <Avatar name={myName} src={me?.profilePicture} size={40} />
              <button type="button" className="fd-compose-card__prompt" onClick={() => openComposer()}>Share something with the family…</button>
            </div>
            <div className="fd-compose-card__actions">
              <button type="button" onClick={() => openComposer('photo')}><ImageIcon size={17} /> Photo</button>
              <button type="button" onClick={() => openComposer('video')}><Youtube size={17} /> Video</button>
            </div>
          </section>
        )}

        {loading ? (
          <><SkeletonPost /><SkeletonPost /></>
        ) : error ? (
          <div className="fd-empty">
            <p>{error}</p>
            <button type="button" className="vk-btn vk-btn--ghost vk-btn--sm" onClick={() => void loadFirst()}>Try again</button>
          </div>
        ) : posts.length === 0 ? (
          <div className="fd-empty">
            <p className="vk-display">Nothing here yet</p>
            <span>{canPost ? 'Share the first photo or video with the family.' : 'Photos and videos shared by the admins will appear here.'}</span>
          </div>
        ) : (
          <>
            {posts.map(post => post.type === 'event' && post.event ? (
              <EventCard key={post._id} event={post.event} postedBy={post.author.name} />
            ) : (
              <PostCard
                key={post._id}
                post={post}
                fresh={post._id === freshId}
                canDelete={admin || post.author._id === myId}
                onDelete={onDelete}
                onLike={onLike}
              />
            ))}
            <div ref={sentinel} />
            {cursor ? (
              <button type="button" className="vk-btn vk-btn--ghost fd-load-more" onClick={() => void loadMore()} disabled={loadingMore}>
                {loadingMore ? 'Loading…' : 'Load more'}
              </button>
            ) : (
              <p className="fd-end"><span className="vk-ornament">◆</span></p>
            )}
          </>
        )}
      </div>

      <Composer open={composer.open} startWith={composer.startWith} onClose={() => setComposer(current => ({ ...current, open: false }))} onPosted={onPosted} />
    </div>
  );
};

export default FeedScreen;
