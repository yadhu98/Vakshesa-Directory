import React, { useEffect, useState } from 'react';
import { getCurrentUser } from '../../services/api';
import { isAssistantOn, onAssistantVisibility, setAssistantOn } from '../../assistant/visibility';
import './AssistantAdmin.css';

/** My Profile setting: show or hide the Sahayi assistant button. */
const AssistantToggle: React.FC = () => {
  const user = getCurrentUser();
  const userId = user?._id || user?.id;
  const [on, setOn] = useState(() => isAssistantOn(userId));
  useEffect(() => onAssistantVisibility(setOn), []);

  return (
    <section className="assistant-toggle" aria-label="Assistant">
      <h3 className="assistant-toggle__title">Settings</h3>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        className="aa-switch"
        onClick={() => setAssistantOn(userId, !on)}
      >
        <span className="aa-switch__text">
          <strong>Sahayi assistant · സഹായി</strong>
          <small>{on
            ? 'The assistant button is shown on every screen. Turn off to hide it.'
            : 'The assistant is hidden. Turn on to show its button again.'}</small>
        </span>
        <span className="aa-switch__track" aria-hidden="true"><span className="aa-switch__thumb" /></span>
      </button>
    </section>
  );
};

export default AssistantToggle;
