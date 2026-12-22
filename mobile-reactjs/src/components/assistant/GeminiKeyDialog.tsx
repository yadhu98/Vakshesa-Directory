import React, { useEffect, useRef, useState } from 'react';
import { AssistantAdminAi, assistantService } from '../../services/api';
import Modal from '../Modal';
import './AssistantAdmin.css';

const KEY_PAGE = 'https://aistudio.google.com/apikey';

interface Props {
  open: boolean;
  /** Closed without saving: the assistant keeps working in offline mode. */
  onClose: () => void;
  onSaved: (ai: AssistantAdminAi) => void;
  /** The key in use now, when replacing it. */
  current?: AssistantAdminAi | null;
}

/**
 * Admins: connect Sahayi to Google Gemini by pasting a free API key. The server
 * checks the key with Google, stores it encrypted and never sends it back.
 */
const GeminiKeyDialog: React.FC<Props> = ({ open, onClose, onSaved, current }) => {
  const [key, setKey] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setKey('');
    setError('');
    window.setTimeout(() => inputRef.current?.focus(), 250);
  }, [open]);

  const replacing = !!current?.available;

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    const value = key.trim();
    if (!value) { setError('Paste your Gemini API key first.'); return; }
    setSaving(true);
    setError('');
    try {
      const res = await assistantService.saveGeminiKey(value);
      setKey('');
      onSaved(res.data.ai);
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Could not save the key. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={open} onClose={saving ? () => undefined : onClose} label="Connect Gemini" className="aa-key" closeOnBackdrop={!saving}>
      <form onSubmit={save}>
        <h3 className="vk-display aa-key__title">{replacing ? 'Gemini API key' : 'Connect Gemini (free)'}</h3>
        <p className="aa-key__text">
          {replacing
            ? `Sahayi is connected with the key ending in …${current?.keyHint}. Keep it, or paste a new key to replace it.`
            : 'Without a key Sahayi still works in offline mode, for simple commands only. With a free Gemini key it understands everything members say, hears Malayalam and English mixed together, and speaks Malayalam on phones that have no Malayalam voice.'}
        </p>
        <ol className="aa-key__steps">
          <li>Open <a href={KEY_PAGE} target="_blank" rel="noopener noreferrer">Google AI Studio</a> and sign in.</li>
          <li>Tap <strong>Create API key</strong> and copy it.</li>
          <li>Paste it below.</li>
        </ol>
        <label className="vk-label" htmlFor="gemini-key">Gemini API key</label>
        <input
          id="gemini-key"
          ref={inputRef}
          className="vk-field"
          type="password"
          value={key}
          onChange={(event) => setKey(event.target.value)}
          placeholder="Paste the key here"
          autoComplete="off"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          disabled={saving}
          aria-describedby="gemini-key-note"
        />
        <p id="gemini-key-note" className="aa-key__note">Only admins can change it. It is stored encrypted on the server and is never shown again.</p>
        {error && <p className="aa-error" role="alert">{error}</p>}
        <div className="aa-key__actions">
          <button type="button" className="vk-btn vk-btn--ghost" onClick={onClose} disabled={saving}>{replacing ? 'Keep current key' : 'Use offline mode'}</button>
          <button type="submit" className="vk-btn" disabled={saving || !key.trim()}>{saving ? 'Checking…' : 'Save key'}</button>
        </div>
      </form>
    </Modal>
  );
};

export default GeminiKeyDialog;
