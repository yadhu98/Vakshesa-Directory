/** Shrinks a photo in the browser so uploads stay small (longest edge ≤ maxEdge). */
export const compressImage = (file: File, maxEdge = 1600, quality = 0.82): Promise<{ data: string; width: number; height: number }> =>
  new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      const scale = Math.min(1, maxEdge / Math.max(image.naturalWidth, image.naturalHeight));
      const width = Math.round(image.naturalWidth * scale);
      const height = Math.round(image.naturalHeight * scale);
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext('2d');
      if (!context) { reject(new Error('Canvas is not available')); return; }
      context.fillStyle = '#ffffff'; // flatten transparent PNGs onto white for JPEG
      context.fillRect(0, 0, width, height);
      context.drawImage(image, 0, 0, width, height);
      resolve({ data: canvas.toDataURL('image/jpeg', quality), width, height });
    };
    image.onerror = () => { URL.revokeObjectURL(url); reject(new Error('This file could not be read as an image')); };
    image.src = url;
  });

const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;

/** Mirrors the server: accepts a bare id or YouTube / youtu.be / Studio links. */
export const parseYoutubeId = (input: string): string | null => {
  const value = input.trim();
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

export const youtubeThumbnail = (videoId: string) => `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

/** "just now", "5 min", "3 h", "2 d", or a date for older posts. */
export const relativeTime = (iso: string | null | undefined): string => {
  if (!iso) return '';
  const date = new Date(iso);
  const seconds = Math.round((Date.now() - date.getTime()) / 1000);
  if (seconds < 45) return 'just now';
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days} d`;
  return date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: date.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' });
};
