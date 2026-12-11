import React, { forwardRef, useCallback, useEffect, useImperativeHandle, useRef } from 'react';
import { Maximize, Minus, Navigation, Plus } from 'feather-icons-react';
import './PanZoomCanvas.css';

/* ------------------------------------------------------------------ *
 * A map-style canvas: drag to move, pinch (or ctrl/⌘ + wheel, or a
 * trackpad pinch) to zoom, double-tap to zoom in, and a flick keeps
 * gliding like Google Maps. Taps on buttons inside still work; a drag
 * never counts as a tap.
 * ------------------------------------------------------------------ */

type View = { x: number; y: number; s: number };
type Point = { x: number; y: number };

export interface PanZoomHandle {
  /** Centre a content point, optionally at a new scale. */
  centerOn: (point: Point, scale?: number) => void;
  /** Fit the whole content in view. */
  fit: () => void;
}

interface Props {
  contentWidth: number;
  contentHeight: number;
  /** Content point to centre on first show (defaults to the middle). */
  focus?: Point | null;
  initialScale?: number;
  minScale?: number;
  maxScale?: number;
  /** Space taken by overlays (e.g. a floating bottom nav) to keep clear when centring. */
  insets?: { top?: number; bottom?: number };
  className?: string;
  /** Label for the "back to me" control. */
  locateLabel?: string;
  showControls?: boolean;
  children: React.ReactNode;
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const midpoint = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
const TAP_SLOP = 7;

const PanZoomCanvas = forwardRef<PanZoomHandle, Props>(({
  contentWidth, contentHeight, focus, initialScale = 1, minScale = 0.2, maxScale = 3,
  insets, className = '', locateLabel = 'Back to you', showControls = true, children,
}, ref) => {
  const viewportRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const zoomChipRef = useRef<HTMLSpanElement>(null);
  const hintRef = useRef<HTMLDivElement>(null);
  const view = useRef<View>({ x: 0, y: 0, s: initialScale });
  const anim = useRef<number>(0);
  const chipTimer = useRef<number | undefined>(undefined);
  const pointers = useRef(new Map<number, Point>());
  const gesture = useRef<{
    mode: 'none' | 'pan' | 'pinch';
    start: View; startPoint: Point; startDist: number; startMid: Point;
    moved: boolean; lastPoint: Point; lastTime: number; vx: number; vy: number;
    lastTap: { t: number; p: Point } | null;
  }>({ mode: 'none', start: view.current, startPoint: { x: 0, y: 0 }, startDist: 1, startMid: { x: 0, y: 0 }, moved: false, lastPoint: { x: 0, y: 0 }, lastTime: 0, vx: 0, vy: 0, lastTap: null });
  const suppressClick = useRef(false);
  const initialised = useRef(false);

  const size = () => {
    const el = viewportRef.current;
    return { w: el?.clientWidth || 1, h: el?.clientHeight || 1 };
  };
  const visible = () => {
    const { w, h } = size();
    const top = insets?.top || 0;
    const bottom = insets?.bottom || 0;
    return { w, h, top, bottom, cx: w / 2, cy: top + (h - top - bottom) / 2 };
  };

  /** Keep part of the tree on screen: its box always crosses the viewport centre lines. */
  const constrain = useCallback((next: View): View => {
    const { w, h } = size();
    const s = clamp(next.s, minScale, maxScale);
    const cw = contentWidth * s;
    const ch = contentHeight * s;
    const marginX = Math.min(w * 0.5, cw);
    const marginY = Math.min(h * 0.5, ch);
    return {
      s,
      x: clamp(next.x, w - marginX - cw, marginX),
      y: clamp(next.y, h - marginY - ch, marginY),
    };
  }, [contentWidth, contentHeight, minScale, maxScale]);

  const showZoom = (s: number) => {
    const chip = zoomChipRef.current;
    if (!chip) return;
    chip.textContent = `${Math.round(s * 100)}%`;
    chip.classList.add('is-visible');
    window.clearTimeout(chipTimer.current);
    chipTimer.current = window.setTimeout(() => chip.classList.remove('is-visible'), 900);
  };

  const apply = useCallback((next: View, announceZoom = false) => {
    const prevScale = view.current.s;
    view.current = constrain(next);
    const el = contentRef.current;
    if (el) el.style.transform = `translate3d(${view.current.x}px, ${view.current.y}px, 0) scale(${view.current.s})`;
    if (announceZoom || Math.abs(prevScale - view.current.s) > 0.001) showZoom(view.current.s);
  }, [constrain]);

  const stopAnimation = () => { cancelAnimationFrame(anim.current); anim.current = 0; };

  const animateTo = useCallback((target: View, duration = 320) => {
    stopAnimation();
    const from = { ...view.current };
    const to = constrain(target);
    const started = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - started) / duration);
      const k = easeOut(t);
      apply({ x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k, s: from.s + (to.s - from.s) * k });
      if (t < 1) anim.current = requestAnimationFrame(step);
      else anim.current = 0;
    };
    anim.current = requestAnimationFrame(step);
  }, [apply, constrain]);

  /** Zoom by `factor`, keeping the screen point `at` fixed. */
  const zoomAt = useCallback((factor: number, at: Point, animated = false) => {
    const current = view.current;
    const s = clamp(current.s * factor, minScale, maxScale);
    const k = s / current.s;
    const target = { s, x: at.x - (at.x - current.x) * k, y: at.y - (at.y - current.y) * k };
    if (animated) animateTo(target, 260); else apply(target);
  }, [animateTo, apply, minScale, maxScale]);

  const centerOn = useCallback((point: Point, scale?: number, animated = true) => {
    const { cx, cy } = visible();
    const s = clamp(scale ?? view.current.s, minScale, maxScale);
    const target = { s, x: cx - point.x * s, y: cy - point.y * s };
    if (animated) animateTo(target, 420); else apply(target);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [animateTo, apply, minScale, maxScale, insets?.top, insets?.bottom]);

  const fitScale = useCallback(() => {
    const { w, h, top, bottom } = visible();
    return clamp(Math.min((w - 32) / contentWidth, (h - top - bottom - 32) / contentHeight), minScale, Math.max(minScale, Math.min(1.2, maxScale)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contentWidth, contentHeight, minScale, maxScale, insets?.top, insets?.bottom]);

  const fit = useCallback(() => {
    centerOn({ x: contentWidth / 2, y: contentHeight / 2 }, fitScale());
  }, [centerOn, contentWidth, contentHeight, fitScale]);

  useImperativeHandle(ref, () => ({ centerOn: (p, s) => centerOn(p, s), fit }), [centerOn, fit]);

  // First placement: centre on the focus person at a readable size.
  useEffect(() => {
    if (initialised.current || !contentWidth || !contentHeight) return;
    initialised.current = true;
    const target = focus || { x: contentWidth / 2, y: contentHeight / 2 };
    const { cx, cy } = visible();
    const s = clamp(initialScale, minScale, maxScale);
    apply({ s, x: cx - target.x * s, y: cy - target.y * s });
    const hint = hintRef.current;
    if (hint) window.setTimeout(() => hint.classList.add('is-gone'), 2600);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contentWidth, contentHeight]);

  // Re-constrain when the viewport resizes (rotation, keyboard, etc.).
  useEffect(() => {
    const el = viewportRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => apply(view.current));
    observer.observe(el);
    return () => observer.disconnect();
  }, [apply]);

  // Wheel (non-passive so it can be prevented) and Safari's own pinch gestures.
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      stopAnimation();
      const rect = el.getBoundingClientRect();
      const at = { x: event.clientX - rect.left, y: event.clientY - rect.top };
      const lineScale = event.deltaMode === 1 ? 16 : 1;
      const dx = event.deltaX * lineScale;
      const dy = event.deltaY * lineScale;
      // Trackpad pinch arrives as ctrl+wheel. A mouse wheel moves in coarse steps with no
      // sideways delta: treat that as zoom, like a map. Two-finger trackpad scrolling pans.
      const mouseWheel = event.deltaMode === 1 || (dx === 0 && Math.abs(dy) >= 50 && Number.isInteger(dy));
      if (event.ctrlKey || event.metaKey || mouseWheel) zoomAt(Math.exp(-dy * (event.ctrlKey ? 0.01 : 0.0022)), at);
      else apply({ ...view.current, x: view.current.x - dx, y: view.current.y - dy });
    };
    const block = (event: Event) => event.preventDefault();
    el.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('gesturestart', block);
    el.addEventListener('gesturechange', block);
    return () => {
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('gesturestart', block);
      el.removeEventListener('gesturechange', block);
    };
  }, [apply, zoomAt]);

  useEffect(() => () => { stopAnimation(); window.clearTimeout(chipTimer.current); }, []);

  const local = (event: React.PointerEvent): Point => {
    const rect = viewportRef.current!.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };

  const beginGesture = () => {
    const g = gesture.current;
    const pts = Array.from(pointers.current.values());
    g.start = { ...view.current };
    if (pts.length >= 2) {
      g.mode = 'pinch';
      g.startDist = Math.max(1, distance(pts[0], pts[1]));
      g.startMid = midpoint(pts[0], pts[1]);
    } else if (pts.length === 1) {
      g.mode = 'pan';
      g.startPoint = pts[0];
      g.lastPoint = pts[0];
      g.lastTime = performance.now();
      g.vx = 0;
      g.vy = 0;
    } else g.mode = 'none';
  };

  const onPointerDown = (event: React.PointerEvent) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    stopAnimation();
    pointers.current.set(event.pointerId, local(event));
    if (pointers.current.size === 1) gesture.current.moved = false;
    beginGesture();
  };

  const onPointerMove = (event: React.PointerEvent) => {
    if (!pointers.current.has(event.pointerId)) return;
    const point = local(event);
    pointers.current.set(event.pointerId, point);
    const g = gesture.current;

    if (g.mode === 'pinch') {
      const [a, b] = Array.from(pointers.current.values());
      const dist = Math.max(1, distance(a, b));
      const mid = midpoint(a, b);
      const s = clamp(g.start.s * (dist / g.startDist), minScale, maxScale);
      const k = s / g.start.s;
      // keep the content under the first midpoint under the fingers, and follow two-finger drags
      apply({ s, x: mid.x - (g.startMid.x - g.start.x) * k, y: mid.y - (g.startMid.y - g.start.y) * k });
      g.moved = true;
      return;
    }

    if (g.mode === 'pan') {
      const dx = point.x - g.startPoint.x;
      const dy = point.y - g.startPoint.y;
      if (!g.moved && Math.hypot(dx, dy) < TAP_SLOP) return;
      if (!g.moved) {
        g.moved = true;
        viewportRef.current?.classList.add('is-dragging');
        try { viewportRef.current?.setPointerCapture(event.pointerId); } catch { /* ignore */ }
      }
      const now = performance.now();
      const dt = Math.max(1, now - g.lastTime);
      g.vx = 0.8 * ((point.x - g.lastPoint.x) / dt) + 0.2 * g.vx;
      g.vy = 0.8 * ((point.y - g.lastPoint.y) / dt) + 0.2 * g.vy;
      g.lastPoint = point;
      g.lastTime = now;
      apply({ ...view.current, x: g.start.x + dx, y: g.start.y + dy });
    }
  };

  const glide = (vx: number, vy: number) => {
    let last = performance.now();
    const step = (now: number) => {
      const dt = now - last;
      last = now;
      const decay = Math.pow(0.0025, dt / 1000); // ~ friction
      vx *= decay;
      vy *= decay;
      apply({ ...view.current, x: view.current.x + vx * dt, y: view.current.y + vy * dt });
      if (Math.hypot(vx, vy) > 0.02) anim.current = requestAnimationFrame(step);
      else anim.current = 0;
    };
    anim.current = requestAnimationFrame(step);
  };

  const onPointerUp = (event: React.PointerEvent) => {
    if (!pointers.current.has(event.pointerId)) return;
    const point = local(event);
    pointers.current.delete(event.pointerId);
    const g = gesture.current;
    const wasPan = g.mode === 'pan';

    if (pointers.current.size > 0) { beginGesture(); return; } // pinch → pan with remaining finger

    viewportRef.current?.classList.remove('is-dragging');
    if (g.moved) {
      suppressClick.current = true;
      window.setTimeout(() => { suppressClick.current = false; }, 0);
      if (wasPan && performance.now() - g.lastTime < 80 && Math.hypot(g.vx, g.vy) > 0.25) glide(g.vx, g.vy);
    } else if (event.pointerType !== 'mouse' && !(event.target as HTMLElement).closest('button, a, input')) {
      // double-tap on empty space zooms in, like a map
      const last = g.lastTap;
      if (last && performance.now() - last.t < 320 && distance(last.p, point) < 30) {
        zoomAt(1.8, point, true);
        g.lastTap = null;
      } else g.lastTap = { t: performance.now(), p: point };
    }
    g.mode = 'none';
  };

  const onClickCapture = (event: React.MouseEvent) => {
    if (suppressClick.current) { event.preventDefault(); event.stopPropagation(); suppressClick.current = false; }
  };

  const onDoubleClick = (event: React.MouseEvent) => {
    if ((event.target as HTMLElement).closest('button, a, input')) return;
    const rect = viewportRef.current!.getBoundingClientRect();
    zoomAt(event.shiftKey ? 1 / 1.8 : 1.8, { x: event.clientX - rect.left, y: event.clientY - rect.top }, true);
  };

  const zoomButton = (factor: number) => {
    const { cx, cy } = visible();
    zoomAt(factor, { x: cx, y: cy }, true);
  };

  return (
    <div
      ref={viewportRef}
      className={`pz ${className}`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onClickCapture={onClickCapture}
      onDoubleClick={onDoubleClick}
    >
      <div ref={contentRef} className="pz__content" style={{ width: contentWidth, height: contentHeight }}>
        {children}
      </div>

      <span ref={zoomChipRef} className="pz__zoom" aria-hidden="true" />
      <div ref={hintRef} className="pz__hint" aria-hidden="true" style={{ bottom: (insets?.bottom || 0) + 18 }}>
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M8 13V5.5a1.5 1.5 0 0 1 3 0V12" /><path d="M11 11.5v-2a1.5 1.5 0 0 1 3 0V12" /><path d="M14 10.5a1.5 1.5 0 0 1 3 0V12" /><path d="M17 11.5a1.5 1.5 0 0 1 3 0V16a6 6 0 0 1-6 6h-2a6 6 0 0 1-5-2.7L4.3 15a1.5 1.5 0 0 1 2.4-1.8L8 15" /></svg>
        Drag to move · pinch to zoom
      </div>

      {showControls && (
        <div className="pz__controls" style={{ bottom: (insets?.bottom || 0) + 14 }} onPointerDown={event => event.stopPropagation()}>
          <div className="pz__group">
            <button type="button" className="pz__btn" onClick={() => zoomButton(1.35)} aria-label="Zoom in"><Plus size={18} /></button>
            <span className="pz__divider" />
            <button type="button" className="pz__btn" onClick={() => zoomButton(1 / 1.35)} aria-label="Zoom out"><Minus size={18} /></button>
          </div>
          <button type="button" className="pz__btn pz__btn--solo" onClick={fit} aria-label="Show the whole tree" title="Show the whole tree"><Maximize size={16} /></button>
          {focus && (
            <button type="button" className="pz__btn pz__btn--solo" onClick={() => centerOn(focus, Math.max(view.current.s, initialScale))} aria-label={locateLabel} title={locateLabel}>
              <Navigation size={16} />
            </button>
          )}
        </div>
      )}
    </div>
  );
});

PanZoomCanvas.displayName = 'PanZoomCanvas';

export default PanZoomCanvas;
