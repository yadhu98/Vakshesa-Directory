import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  children: React.ReactNode;
  /** Accessible name for the dialog. */
  label?: string;
  labelledBy?: string;
  /** Extra class for the dialog panel (sizing, padding). */
  className?: string;
  /** 'center' (default) or 'fullscreen' for media viewers. */
  variant?: 'center' | 'fullscreen';
  closeOnBackdrop?: boolean;
  zIndex?: number;
}

const EXIT_MS = 220;

/**
 * Centered dialog rendered into <body> (so no ancestor with transform or
 * backdrop-filter can trap its fixed positioning). Animates in and out,
 * closes on Escape / backdrop tap, and locks the page scroll while open.
 */
const Modal: React.FC<ModalProps> = ({ open, onClose, children, label, labelledBy, className = '', variant = 'center', closeOnBackdrop = true, zIndex = 1000 }) => {
  const [mounted, setMounted] = useState(open);
  const [closing, setClosing] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (open) { setMounted(true); setClosing(false); return; }
    if (!mounted) return;
    setClosing(true);
    const timer = window.setTimeout(() => { setMounted(false); setClosing(false); }, EXIT_MS);
    return () => window.clearTimeout(timer);
  }, [open, mounted]);

  // Escape to close, scroll lock, and focus the panel for keyboard users.
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onCloseRef.current(); };
    window.addEventListener('keydown', onKey);
    const scroller = document.getElementById('root');
    const previous = scroller?.style.overflowY;
    if (scroller) scroller.style.overflowY = 'hidden';
    const previouslyFocused = document.activeElement as HTMLElement | null;
    window.requestAnimationFrame(() => panel.current?.focus({ preventScroll: true }));
    return () => {
      window.removeEventListener('keydown', onKey);
      if (scroller) scroller.style.overflowY = previous || '';
      previouslyFocused?.focus?.({ preventScroll: true });
    };
  }, [open]);

  const onBackdrop = useCallback((event: React.MouseEvent) => {
    if (closeOnBackdrop && event.target === event.currentTarget) onCloseRef.current();
  }, [closeOnBackdrop]);

  if (!mounted) return null;

  return createPortal(
    <div
      className={`vk-modal vk-modal--${variant}${closing ? ' is-closing' : ''}`}
      style={{ zIndex }}
      role="presentation"
      onMouseDown={onBackdrop}
    >
      <div
        ref={panel}
        className={`vk-modal__panel ${className}`}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        aria-labelledby={labelledBy}
        tabIndex={-1}
      >
        {children}
      </div>
    </div>,
    document.body,
  );
};

export default Modal;
