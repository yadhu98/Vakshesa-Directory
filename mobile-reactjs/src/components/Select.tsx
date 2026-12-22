import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import './Select.css';

/* ------------------------------------------------------------------ *
 * Dropdown that always opens directly under (or above) its field.
 * Replaces the browser's native <select> menu, which on some phones and
 * in device emulators pops up away from the field.
 * ------------------------------------------------------------------ */

export interface SelectOption {
  value: string;
  label: React.ReactNode;
  /** Plain text used for type-to-jump; defaults to the label when it is a string. */
  text?: string;
  disabled?: boolean;
}

interface Props {
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
  id?: string;
  name?: string;
  placeholder?: string;
  disabled?: boolean;
  required?: boolean;
  className?: string;
  /** Applied to the field itself, e.g. to match neighbouring inputs. */
  style?: React.CSSProperties;
  'aria-label'?: string;
  'aria-labelledby'?: string;
  /** What the closed field shows for the chosen option (defaults to its label). */
  displayValue?: (option: SelectOption) => React.ReactNode;
}

type Placement = { top?: number; bottom?: number; left: number; width: number; maxHeight: number; above: boolean };

const GAP = 6;
const MAX_LIST = 300;

const ChevronDown = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
);
const Check = () => (
  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5" /></svg>
);

const optionText = (option: SelectOption) => option.text ?? (typeof option.label === 'string' ? option.label : option.value);

const Select: React.FC<Props> = ({
  value, options, onChange, id, name, placeholder = 'Select…', disabled, required, className = '', style,
  'aria-label': ariaLabel, 'aria-labelledby': ariaLabelledBy, displayValue,
}) => {
  const autoId = useId().replace(/:/g, '');
  const listId = `vk-select-${autoId}`;
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [placement, setPlacement] = useState<Placement | null>(null);

  const selectedIndex = options.findIndex(option => option.value === value);
  const selected = selectedIndex >= 0 ? options[selectedIndex] : null;

  const place = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const viewportH = window.innerHeight;
    const below = viewportH - rect.bottom - GAP - 12;
    const aboveSpace = rect.top - GAP - 12;
    const wanted = Math.min(MAX_LIST, options.length * 46 + 12);
    const above = below < Math.min(wanted, 180) && aboveSpace > below;
    const width = Math.max(rect.width, 160);
    const left = Math.min(Math.max(8, rect.left), window.innerWidth - width - 8);
    setPlacement(above
      ? { bottom: viewportH - rect.top + GAP, left, width, maxHeight: Math.min(MAX_LIST, aboveSpace), above }
      : { top: rect.bottom + GAP, left, width, maxHeight: Math.min(MAX_LIST, Math.max(120, below)), above });
  }, [options.length]);

  const firstEnabled = (from: number, step: 1 | -1) => {
    for (let i = from; i >= 0 && i < options.length; i += step) if (!options[i].disabled) return i;
    return -1;
  };

  const openList = () => {
    if (disabled) return;
    place();
    setActive(selectedIndex >= 0 && !options[selectedIndex].disabled ? selectedIndex : firstEnabled(0, 1));
    setOpen(true);
  };

  const close = (focusTrigger = true) => {
    setOpen(false);
    if (focusTrigger) triggerRef.current?.focus();
  };

  const choose = (index: number) => {
    const option = options[index];
    if (!option || option.disabled) return;
    if (option.value !== value) onChange(option.value);
    close();
  };

  useLayoutEffect(() => { if (open) place(); }, [open, place]);

  // Keep it attached while anything scrolls or the window resizes; close on outside taps.
  useEffect(() => {
    if (!open) return;
    const onScroll = (event: Event) => {
      if (listRef.current && event.target instanceof Node && listRef.current.contains(event.target)) return;
      place();
    };
    const onDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (triggerRef.current?.contains(target) || listRef.current?.contains(target)) return;
      close(false);
    };
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', place);
    document.addEventListener('pointerdown', onDown, true);
    return () => {
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', place);
      document.removeEventListener('pointerdown', onDown, true);
    };
  }, [open, place]);

  // Keep the highlighted option in view.
  useEffect(() => {
    if (!open || active < 0) return;
    const item = listRef.current?.children[active] as HTMLElement | undefined;
    item?.scrollIntoView({ block: 'nearest' });
  }, [open, active]);

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (disabled) return;
    const key = event.key;
    if (!open) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(key)) { event.preventDefault(); openList(); }
      return;
    }
    if (key === 'Escape') { event.preventDefault(); close(); return; }
    if (key === 'Tab') { close(false); return; }
    if (key === 'ArrowDown') { event.preventDefault(); setActive(current => { const next = firstEnabled(current + 1, 1); return next >= 0 ? next : current; }); return; }
    if (key === 'ArrowUp') { event.preventDefault(); setActive(current => { const next = firstEnabled(current - 1, -1); return next >= 0 ? next : current; }); return; }
    if (key === 'Home') { event.preventDefault(); setActive(firstEnabled(0, 1)); return; }
    if (key === 'End') { event.preventDefault(); setActive(firstEnabled(options.length - 1, -1)); return; }
    if (key === 'Enter' || key === ' ') { event.preventDefault(); choose(active); return; }
    if (key.length === 1 && /\S/.test(key)) {
      const letter = key.toLowerCase();
      const start = active + 1;
      for (let n = 0; n < options.length; n += 1) {
        const i = (start + n) % options.length;
        if (!options[i].disabled && optionText(options[i]).trim().toLowerCase().startsWith(letter)) { setActive(i); break; }
      }
    }
  };

  return (
    <>
      <button
        ref={triggerRef}
        id={id}
        name={name}
        type="button"
        className={`vk-select${open ? ' is-open' : ''}${selected ? '' : ' is-empty'} ${className}`}
        style={style}
        disabled={disabled}
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-required={required || undefined}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        aria-activedescendant={open && active >= 0 ? `${listId}-${active}` : undefined}
        onClick={() => (open ? close() : openList())}
        onKeyDown={onKeyDown}
      >
        <span className="vk-select__value">{selected ? (displayValue ? displayValue(selected) : selected.label) : placeholder}</span>
        <span className="vk-select__chevron"><ChevronDown /></span>
      </button>

      {open && placement && createPortal(
        <ul
          ref={listRef}
          id={listId}
          role="listbox"
          className={`vk-select__list${placement.above ? ' is-above' : ''}`}
          style={{ top: placement.top, bottom: placement.bottom, left: placement.left, width: placement.width, maxHeight: placement.maxHeight }}
          onKeyDown={onKeyDown}
        >
          {options.map((option, index) => {
            const isSelected = option.value === value;
            return (
              <li
                key={option.value || `empty-${index}`}
                id={`${listId}-${index}`}
                role="option"
                aria-selected={isSelected}
                aria-disabled={option.disabled || undefined}
                className={`vk-select__option${isSelected ? ' is-selected' : ''}${index === active ? ' is-active' : ''}${option.disabled ? ' is-disabled' : ''}`}
                onPointerEnter={() => !option.disabled && setActive(index)}
                onClick={() => choose(index)}
              >
                <span className="vk-select__label">{option.label}</span>
                {isSelected && <span className="vk-select__check"><Check /></span>}
              </li>
            );
          })}
        </ul>,
        document.body,
      )}
    </>
  );
};

export default Select;
