import React, { useEffect, useState } from 'react';
import { AssistantAdminAi, assistantService, getCurrentUser } from '../../services/api';
import { isAssistantOn, onAssistantVisibility, setAssistantOn } from '../../assistant/visibility';
import GeminiKeyDialog from './GeminiKeyDialog';
import './AssistantAdmin.css';

/** My Profile setting: show or hide the Sahayi assistant button. */
const AssistantToggle: React.FC = () => {
  const user = getCurrentUser();
  const userId = user?._id || user?.id;
  const [on, setOn] = useState(() => isAssistantOn(userId));
  const isAdmin = user?.role === 'admin' || !!user?.isSuperUser;
  const [askKey, setAskKey] = useState(false);
  const [ai, setAi] = useState<AssistantAdminAi | null>(null);
  useEffect(() => onAssistantVisibility(setOn), []);

  const toggle = async () => {
    const next = !on;
    setAssistantOn(userId, next);
    // Admins turning Sahayi on are asked for the Gemini key (they can keep the current one).
    if (!next || !isAdmin) return;
    try {
      setAi((await assistantService.adminOverview()).data.ai);
    } catch { setAi(null); }
    setAskKey(true);
  };

  return (
    <section className="assistant-toggle" aria-label="Assistant">
      <h3 className="assistant-toggle__title">Settings</h3>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        className="aa-switch"
        onClick={toggle}
      >
        <span className="aa-switch__text">
          <strong>Sahayi assistant · സഹായി</strong>
          <small>{on
            ? 'The assistant button is shown on every screen. Turn off to hide it.'
            : 'The assistant is hidden. Turn on to show its button again.'}</small>
        </span>
        <span className="aa-switch__track" aria-hidden="true"><span className="aa-switch__thumb" /></span>
      </button>
      {isAdmin && <GeminiKeyDialog open={askKey} current={ai} onClose={() => setAskKey(false)} onSaved={() => setAskKey(false)} />}
    </section>
  );
};

export default AssistantToggle;
