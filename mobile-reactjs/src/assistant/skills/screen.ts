import { registerSkills } from '../registry';
import { screenForPath } from '../routes';
import { settle } from '../text';

/**
 * Generic skills that work on any screen, including ones added later: the assistant
 * reads what is on screen, then taps buttons or fills fields the way a member would.
 */

const REF_ATTR = 'data-sahayi-ref';
const INTERACTIVE = 'button, a[href], input:not([type=hidden]), textarea, select, [role=button], [role=tab], [role=link], [role=menuitem], [role=option], [role=switch], [role=checkbox], [role=combobox], summary';
/** Taps that change or remove things; the member confirms these first. */
const RISKY = /(delete|remove|reject|approve|sign ?out|log ?out|publish|post\b|send|submit|save|block|reset|ഇല്ലാതാക്കുക|നീക്കം|നിരസിക്കുക|അംഗീകരിക്കുക|പോസ്റ്റ്|അയയ്ക്കുക|സേവ്)/i;

let nextRef = 1;

const isVisible = (el: Element) => {
  const rect = el.getBoundingClientRect();
  if (rect.width < 2 || rect.height < 2) return false;
  const style = window.getComputedStyle(el);
  return style.visibility !== 'hidden' && style.display !== 'none' && Number(style.opacity) > 0.05;
};

const inAssistant = (el: Element) => !!el.closest('.sahayi');

/** The open dialog (not ours), or the main app. */
const scope = (): HTMLElement => {
  const dialogs = Array.from(document.querySelectorAll<HTMLElement>('[role=dialog], [aria-modal=true], .vk-modal'))
    .filter((d) => !inAssistant(d) && isVisible(d));
  return dialogs[dialogs.length - 1] || document.getElementById('root') || document.body;
};

const labelOf = (el: Element): string => {
  const h = el as HTMLElement;
  const aria = h.getAttribute('aria-label') || h.getAttribute('title');
  if (aria) return aria.trim();
  if (h instanceof HTMLInputElement || h instanceof HTMLTextAreaElement || h instanceof HTMLSelectElement) {
    const id = h.id && document.querySelector(`label[for="${CSS.escape(h.id)}"]`);
    const label = (id as HTMLElement | null)?.innerText || h.closest('label')?.innerText || (h as HTMLInputElement).placeholder || h.name;
    return (label || h.type || 'field').trim();
  }
  const labelledBy = h.getAttribute('aria-labelledby');
  if (labelledBy) {
    const text = labelledBy.split(/\s+/).map((id) => document.getElementById(id)?.innerText || '').join(' ').trim();
    if (text) return text;
  }
  const text = (h.innerText || h.textContent || '').replace(/\s+/g, ' ').trim();
  if (text) return text.slice(0, 80);
  const img = h.querySelector('img[alt]') as HTMLImageElement | null;
  return img?.alt || '';
};

const kindOf = (el: Element) => {
  const tag = el.tagName.toLowerCase();
  if (tag === 'input') return `input:${(el as HTMLInputElement).type || 'text'}`;
  if (tag === 'textarea') return 'input:text';
  if (tag === 'select') return 'select';
  if (tag === 'a') return 'link';
  return el.getAttribute('role') || tag;
};

const findRef = (ref: string): HTMLElement | null =>
  document.querySelector<HTMLElement>(`[${REF_ATTR}="${CSS.escape(String(ref))}"]`);

const highlight = (el: HTMLElement) => {
  el.classList.add('sahayi-highlight');
  window.setTimeout(() => el.classList.remove('sahayi-highlight'), 1400);
};

const screenName = () => {
  const entry = screenForPath(window.location.pathname);
  const heading = document.querySelector('#root h1, #root .vk-header__title')?.textContent?.trim();
  return entry?.title || heading || document.title;
};

/** Visible text and tappable things on the current screen. */
export const readScreen = (maxChars = 3500) => {
  const root = scope();
  const text = (root.innerText || '').replace(/[ \t]+/g, ' ').replace(/\n{2,}/g, '\n').trim();
  const viewportH = window.innerHeight;
  const elements = Array.from(root.querySelectorAll(INTERACTIVE))
    .filter((el) => !inAssistant(el) && isVisible(el) && !(el as HTMLButtonElement).disabled);
  // Things in view first, then the rest of the page.
  elements.sort((a, b) => {
    const ra = a.getBoundingClientRect();
    const rb = b.getBoundingClientRect();
    const va = ra.bottom > 0 && ra.top < viewportH ? 0 : 1;
    const vb = rb.bottom > 0 && rb.top < viewportH ? 0 : 1;
    return va - vb || ra.top - rb.top;
  });
  const actions = elements.slice(0, 70).map((el) => {
    let ref = el.getAttribute(REF_ATTR);
    if (!ref) {
      ref = `e${nextRef++}`;
      el.setAttribute(REF_ATTR, ref);
    }
    const value = el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement
      ? (el instanceof HTMLInputElement && el.type === 'password' ? '••••' : el.value)
      : undefined;
    const pressed = el.getAttribute('aria-pressed') ?? el.getAttribute('aria-selected') ?? el.getAttribute('aria-checked');
    return {
      ref,
      kind: kindOf(el),
      label: labelOf(el) || '(no label)',
      ...(value !== undefined ? { value: String(value).slice(0, 80) } : {}),
      ...(pressed != null ? { state: pressed } : {}),
    };
  });
  return {
    screen: screenName(),
    path: window.location.pathname + window.location.search,
    dialogOpen: root !== document.getElementById('root'),
    text: text.length > maxChars ? `${text.slice(0, maxChars)}…` : text,
    actions,
  };
};

const setNativeValue = (el: HTMLInputElement | HTMLTextAreaElement, value: string) => {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
  setter?.call(el, value);
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
};

const scroller = () => {
  const root = document.getElementById('root');
  return root && root.scrollHeight > root.clientHeight ? root : (document.scrollingElement as HTMLElement) || document.body;
};

registerSkills('screen', [
  {
    name: 'read_screen',
    description: 'Read what is on the current screen: its visible text and the buttons, links and fields the member can use (each with a ref). Call this before click or type_text, and to answer "what is on this screen" or to read the screen aloud.',
    run: async () => ({ data: readScreen() }),
  },
  {
    name: 'click',
    description: 'Tap a button, link, tab or option on the current screen, using a ref from read_screen.',
    parameters: { type: 'object', properties: { ref: { type: 'string', description: 'The ref from read_screen, such as e12' } }, required: ['ref'] },
    confirm: (args, ctx) => {
      const el = findRef(args.ref);
      const label = el ? labelOf(el) : '';
      if (!el || !RISKY.test(label)) return null;
      return ctx.language === 'ml' ? `"${label}" അമർത്തട്ടെ?` : `Tap "${label}"?`;
    },
    run: async (args) => {
      const el = findRef(args.ref);
      if (!el || !el.isConnected) return { data: { error: 'That item is no longer on screen. Call read_screen again.' } };
      el.scrollIntoView({ block: 'center', behavior: 'smooth' });
      highlight(el);
      await settle(250);
      el.click();
      await settle();
      return { data: { tapped: labelOf(el), screenNow: screenName(), path: window.location.pathname + window.location.search } };
    },
  },
  {
    name: 'type_text',
    description: 'Type text into a field on the current screen (ref from read_screen). Replaces what is in the field. Set submit to true to press Enter afterwards (for search boxes).',
    parameters: {
      type: 'object',
      properties: {
        ref: { type: 'string', description: 'The field ref from read_screen' },
        text: { type: 'string', description: 'The text to type' },
        submit: { type: 'boolean', description: 'Press Enter after typing' },
      },
      required: ['ref', 'text'],
    },
    run: async (args) => {
      const el = findRef(args.ref);
      if (!el) return { data: { error: 'That field is no longer on screen. Call read_screen again.' } };
      if (el instanceof HTMLSelectElement) {
        const option = Array.from(el.options).find((o) => o.text.toLowerCase() === String(args.text).toLowerCase() || o.value === args.text);
        if (!option) return { data: { error: 'No such option', options: Array.from(el.options).map((o) => o.text).slice(0, 40) } };
        el.value = option.value;
        el.dispatchEvent(new Event('change', { bubbles: true }));
        return { data: { selected: option.text } };
      }
      if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement)) return { data: { error: 'That is not a text field. Use click instead.' } };
      if (el instanceof HTMLInputElement && el.type === 'password') return { data: { error: 'For safety, the assistant does not type passwords. Ask the member to type it.' } };
      el.scrollIntoView({ block: 'center', behavior: 'smooth' });
      el.focus();
      highlight(el);
      setNativeValue(el, String(args.text ?? ''));
      if (args.submit) {
        el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true }));
        el.form?.requestSubmit?.();
      }
      await settle(300);
      return { data: { typed: true, field: labelOf(el) } };
    },
  },
  {
    name: 'scroll',
    description: 'Scroll the current screen up or down, or to the top or bottom, to see more.',
    parameters: { type: 'object', properties: { direction: { type: 'string', enum: ['up', 'down', 'top', 'bottom'] } }, required: ['direction'] },
    run: async (args) => {
      const el = scroller();
      const page = el.clientHeight * 0.8;
      const top = args.direction === 'top' ? 0
        : args.direction === 'bottom' ? el.scrollHeight
          : el.scrollTop + (args.direction === 'up' ? -page : page);
      el.scrollTo({ top, behavior: 'smooth' });
      await settle(500);
      return { data: { scrolled: args.direction, atTop: el.scrollTop <= 2, atBottom: el.scrollTop + el.clientHeight >= el.scrollHeight - 4 } };
    },
  },
  {
    name: 'go_back',
    description: 'Go back to the previous screen, or close the open window/dialog.',
    run: async (_args, ctx) => {
      const root = scope();
      if (root !== document.getElementById('root')) {
        const close = root.querySelector<HTMLElement>('[aria-label*="Close" i], [aria-label*="close" i], .vk-modal__close');
        if (close) {
          close.click();
          await settle();
          return { data: { closedDialog: true } };
        }
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        await settle();
        return { data: { closedDialog: true } };
      }
      ctx.navigate(-1);
      await settle();
      return { data: { screenNow: screenName() } };
    },
  },
]);
