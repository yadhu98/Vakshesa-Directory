import { useEffect } from 'react';

const TAPPABLE = 'button, a[href], [role="button"], [role="tab"], [role="menuitem"], .vk-tap, summary, label[for]';

/**
 * App-wide tap feedback: draws a small ring that expands from the point
 * where any button or link is pressed. Rendered into <body> as a fixed
 * element, so it never affects layout or the pressed element's styles.
 */
const TapFeedback = (): null => {
  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return undefined;
    const onPointerDown = (event: PointerEvent) => {
      if (event.button !== 0) return;
      const target = (event.target as Element | null)?.closest?.(TAPPABLE) as HTMLElement | null;
      if (!target || (target as HTMLButtonElement).disabled || target.getAttribute('aria-disabled') === 'true') return;
      const ring = document.createElement('span');
      ring.className = 'vk-tap-ring';
      ring.style.left = `${event.clientX}px`;
      ring.style.top = `${event.clientY}px`;
      ring.addEventListener('animationend', () => ring.remove(), { once: true });
      document.body.appendChild(ring);
      window.setTimeout(() => ring.remove(), 900); // safety net
    };
    document.addEventListener('pointerdown', onPointerDown, { passive: true });
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, []);
  return null;
};

export default TapFeedback;
