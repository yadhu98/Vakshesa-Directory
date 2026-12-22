import React, { useCallback, useEffect, useRef, useState } from 'react';
import { youtubeThumbnail } from '../utils/media';

/* ------------------------------------------------------------------ *
 * In-app YouTube player.
 *
 * YouTube's own mobile player uses the first tap only to reveal its
 * controls, so pausing takes two taps. We load the official IFrame API
 * with YouTube's controls hidden and draw our own layer on top:
 *  - one tap plays / pauses,
 *  - a slim bar with seek, time, mute and full screen,
 *  - starting one video pauses any other video in the feed,
 *  - scrolling a playing video out of view pauses it.
 * The layer also covers YouTube's title and logo links, so the video
 * cannot be opened on youtube.com from inside the app.
 * ------------------------------------------------------------------ */

type YTPlayer = {
  playVideo(): void;
  pauseVideo(): void;
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  mute(): void;
  unMute(): void;
  isMuted(): boolean;
  getCurrentTime(): number;
  getDuration(): number;
  getPlayerState(): number;
  destroy(): void;
};

declare global {
  interface Window {
    YT?: any;
    onYouTubeIframeAPIReady?: () => void;
  }
}

const STATE = { ENDED: 0, PLAYING: 1, PAUSED: 2, BUFFERING: 3 } as const;

let apiPromise: Promise<any> | null = null;
const loadYouTubeApi = (): Promise<any> => {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (apiPromise) return apiPromise;
  apiPromise = new Promise((resolve, reject) => {
    const previous = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => { previous?.(); resolve(window.YT); };
    const script = document.createElement('script');
    script.src = 'https://www.youtube.com/iframe_api';
    script.async = true;
    script.onerror = () => { apiPromise = null; reject(new Error('Could not load the video player. Check your connection.')); };
    document.head.appendChild(script);
  });
  return apiPromise;
};

/** Every mounted player, so starting one can pause the rest. */
const activePlayers = new Set<{ pause: () => void }>();

const formatTime = (seconds: number) => {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const s = Math.floor(seconds % 60);
  const m = Math.floor(seconds / 60) % 60;
  const h = Math.floor(seconds / 3600);
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
};

const PlayIcon = ({ size = 26 }: { size?: number }) => <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z" fill="currentColor" /></svg>;
const PauseIcon = ({ size = 26 }: { size?: number }) => <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true"><path d="M7 5h3.6v14H7zM13.4 5H17v14h-3.6z" fill="currentColor" /></svg>;
const ReplayIcon = () => <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7" /><path d="M3 4v5h5" /></svg>;
const VolumeIcon = ({ muted }: { muted: boolean }) => <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4z" fill="currentColor" />{muted ? <path d="m22 9-6 6M16 9l6 6" /> : <path d="M15.5 8.5a5 5 0 0 1 0 7M18.6 5.4a9.5 9.5 0 0 1 0 13.2" />}</svg>;
const FullscreenIcon = ({ active }: { active: boolean }) => <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{active ? <path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" /> : <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />}</svg>;

interface Props {
  videoId: string;
  title?: string;
}

const YouTubePlayer: React.FC<Props> = ({ videoId, title = 'Family video' }) => {
  const rootRef = useRef<HTMLDivElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<YTPlayer | null>(null);
  const hideTimer = useRef<number | undefined>(undefined);
  const flashTimer = useRef<number | undefined>(undefined);

  const [started, setStarted] = useState(false);     // poster tapped
  const [engaged, setEngaged] = useState(false);     // video has actually played once
  const [state, setState] = useState<number>(-1);
  const [error, setError] = useState('');
  const [posterFailed, setPosterFailed] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [flash, setFlash] = useState<{ kind: 'play' | 'pause'; id: number } | null>(null);
  const [current, setCurrent] = useState(0);
  const [duration, setDuration] = useState(0);
  const [scrub, setScrub] = useState<number | null>(null);
  const [muted, setMuted] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);

  const playing = state === STATE.PLAYING || state === STATE.BUFFERING;
  const ended = state === STATE.ENDED;
  const doc = document as any;
  const canFullscreen = !!(doc.fullscreenEnabled || doc.webkitFullscreenEnabled);

  const scheduleHide = useCallback(() => {
    window.clearTimeout(hideTimer.current);
    hideTimer.current = window.setTimeout(() => setControlsVisible(false), 2600);
  }, []);

  const revealControls = useCallback(() => {
    setControlsVisible(true);
    if (playerRef.current?.getPlayerState() === STATE.PLAYING) scheduleHide();
  }, [scheduleHide]);

  // Create the player once the poster is tapped.
  useEffect(() => {
    if (!started) return;
    let cancelled = false;
    const handle = { pause: () => { try { playerRef.current?.pauseVideo(); } catch { /* not ready */ } } };
    loadYouTubeApi().then(YT => {
      if (cancelled || !hostRef.current) return;
      playerRef.current = new YT.Player(hostRef.current, {
        host: 'https://www.youtube-nocookie.com',
        videoId,
        width: '100%',
        height: '100%',
        playerVars: {
          autoplay: 1, controls: 0, disablekb: 1, fs: 0, rel: 0, playsinline: 1,
          modestbranding: 1, iv_load_policy: 3, cc_load_policy: 0, origin: window.location.origin,
        },
        events: {
          onReady: (event: any) => {
            setDuration(event.target.getDuration() || 0);
            setMuted(event.target.isMuted());
            event.target.playVideo();
          },
          onStateChange: (event: any) => {
            setState(event.data);
            if (event.data === STATE.PLAYING) {
              setEngaged(true);
              setDuration(event.target.getDuration() || 0);
              activePlayers.forEach(other => { if (other !== handle) other.pause(); });
            }
          },
          onError: () => setError('This video can’t be played right now.'),
        },
      });
      activePlayers.add(handle);
    }).catch(err => { if (!cancelled) setError(err.message); });

    return () => {
      cancelled = true;
      activePlayers.delete(handle);
      try { playerRef.current?.destroy(); } catch { /* already gone */ }
      playerRef.current = null;
    };
  }, [started, videoId]);

  // Progress while playing; controls fade out while playing and stay up when paused.
  useEffect(() => {
    if (!playing) {
      window.clearTimeout(hideTimer.current);
      setControlsVisible(true);
      return;
    }
    scheduleHide();
    const tick = window.setInterval(() => {
      const player = playerRef.current;
      if (player) setCurrent(player.getCurrentTime() || 0);
    }, 250);
    return () => window.clearInterval(tick);
  }, [playing, scheduleHide]);

  // Pause when the video scrolls mostly out of view.
  useEffect(() => {
    const root = rootRef.current;
    if (!root || !started || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting && playerRef.current?.getPlayerState() === STATE.PLAYING) playerRef.current.pauseVideo();
    }, { threshold: 0.3 });
    observer.observe(root);
    return () => observer.disconnect();
  }, [started]);

  useEffect(() => {
    const onChange = () => setFullscreen(!!rootRef.current && (document.fullscreenElement || (document as any).webkitFullscreenElement) === rootRef.current);
    document.addEventListener('fullscreenchange', onChange);
    document.addEventListener('webkitfullscreenchange', onChange);
    return () => {
      document.removeEventListener('fullscreenchange', onChange);
      document.removeEventListener('webkitfullscreenchange', onChange);
      window.clearTimeout(hideTimer.current);
      window.clearTimeout(flashTimer.current);
    };
  }, []);

  const showFlash = (kind: 'play' | 'pause') => {
    setFlash({ kind, id: Date.now() });
    window.clearTimeout(flashTimer.current);
    flashTimer.current = window.setTimeout(() => setFlash(null), 650);
  };

  const togglePlay = () => {
    const player = playerRef.current;
    if (!player) return;
    if (ended) { player.seekTo(0, true); player.playVideo(); showFlash('play'); return; }
    if (player.getPlayerState() === STATE.PLAYING) { player.pauseVideo(); showFlash('pause'); }
    else { player.playVideo(); showFlash('play'); }
    revealControls();
  };

  const toggleMute = () => {
    const player = playerRef.current;
    if (!player) return;
    if (player.isMuted()) { player.unMute(); setMuted(false); } else { player.mute(); setMuted(true); }
    revealControls();
  };

  const toggleFullscreen = () => {
    const root = rootRef.current as any;
    if (!root) return;
    if (doc.fullscreenElement || doc.webkitFullscreenElement) (doc.exitFullscreen || doc.webkitExitFullscreen)?.call(doc);
    else (root.requestFullscreen || root.webkitRequestFullscreen)?.call(root);
    revealControls();
  };

  const commitSeek = (value: number) => {
    playerRef.current?.seekTo(value, true);
    setCurrent(value);
    setScrub(null);
    revealControls();
  };

  if (!started) {
    return (
      <button type="button" className="yt yt--poster" onClick={() => setStarted(true)} aria-label={`Play ${title}`}>
        {!posterFailed && <img src={youtubeThumbnail(videoId)} alt="" loading="lazy" onError={() => setPosterFailed(true)} />}
        <span className="yt__play" aria-hidden="true"><PlayIcon /></span>
        <span className="yt__badge">Video</span>
      </button>
    );
  }

  const shown = scrub ?? current;
  const progress = duration ? Math.min(100, (shown / duration) * 100) : 0;
  const controlsUp = controlsVisible || !playing;

  return (
    <div ref={rootRef} className={`yt yt--live${controlsUp ? ' is-controls' : ''}${fullscreen ? ' is-fullscreen' : ''}`}>
      <div className="yt__host"><div ref={hostRef} /></div>

      {!engaged && !error && <span className="yt__spinner" aria-label="Loading video" />}

      {/* Until the video has started once, taps go to YouTube's own play button:
          some phones refuse to start playback from outside the video frame. */}
      {engaged && (
        <>
          {/* While paused or finished, cover YouTube's own pause screen (title, "more videos")
              with our poster so it looks calm and nothing links out to YouTube. */}
          {(!playing || ended) && (
            <span className="yt__cover" aria-hidden="true">
              {!posterFailed && <img src={youtubeThumbnail(videoId)} alt="" />}
            </span>
          )}
          <button type="button" className="yt__surface" onClick={togglePlay} aria-label={ended ? 'Replay video' : playing ? 'Pause video' : 'Play video'} />

          {flash && <span key={flash.id} className="yt__flash" aria-hidden="true">{flash.kind === 'play' ? <PlayIcon size={30} /> : <PauseIcon size={30} />}</span>}

          {(!playing || ended) && !flash && (
            <button type="button" className="yt__play yt__play--live" onClick={togglePlay} aria-label={ended ? 'Replay video' : 'Play video'}>
              {ended ? <ReplayIcon /> : <PlayIcon />}
            </button>
          )}

          <div className="yt__bar" onClick={revealControls}>
            <button type="button" className="yt__btn" onClick={togglePlay} aria-label={playing ? 'Pause' : 'Play'}>
              {playing ? <PauseIcon size={18} /> : <PlayIcon size={18} />}
            </button>
            <span className="yt__time">{formatTime(shown)}</span>
            <input
              className="yt__seek"
              type="range"
              min={0}
              max={duration || 0}
              step={0.1}
              value={shown}
              style={{ '--yt-progress': `${progress}%` } as React.CSSProperties}
              aria-label="Seek"
              onChange={event => { setScrub(Number(event.target.value)); revealControls(); }}
              onPointerUp={event => commitSeek(Number((event.target as HTMLInputElement).value))}
              onKeyUp={event => commitSeek(Number((event.target as HTMLInputElement).value))}
            />
            <span className="yt__time">{formatTime(duration)}</span>
            <button type="button" className="yt__btn" onClick={toggleMute} aria-label={muted ? 'Unmute' : 'Mute'}><VolumeIcon muted={muted} /></button>
            {canFullscreen && <button type="button" className="yt__btn" onClick={toggleFullscreen} aria-label={fullscreen ? 'Exit full screen' : 'Full screen'}><FullscreenIcon active={fullscreen} /></button>}
          </div>
        </>
      )}

      {error && <div className="yt__error" role="alert">{error}</div>}
    </div>
  );
};

export default YouTubePlayer;
