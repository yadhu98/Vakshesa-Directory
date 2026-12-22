import React, { useEffect, useState } from 'react';
import { PlusSquare, Share } from 'feather-icons-react';
import Modal from './Modal';
import { canPromptInstall, dontAskAgain, isStandalone, onInstallChange, platform, promptInstall, shouldAsk } from '../install/installState';
import './InstallPrompt.css';

/** Wait a moment after opening, so the browser's install prompt has arrived. */
const SHOW_AFTER_MS = 1200;

/**
 * Asks phone and tablet users, each time they open the app in the browser, to add it
 * to their home screen, until it is added or they tick "Don't show this again".
 */
const InstallPrompt: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [dontShow, setDontShow] = useState(false);
  const [showSteps, setShowSteps] = useState(false);
  const [canPrompt, setCanPrompt] = useState(canPromptInstall());
  const os = platform();

  useEffect(() => onInstallChange(() => setCanPrompt(canPromptInstall())), []);

  // Asked for (for example through Sahayi): open even if "Don't show again" was ticked.
  useEffect(() => {
    const show = () => { if (!isStandalone()) { setShowSteps(false); setOpen(true); } };
    window.addEventListener('vk:show-install', show);
    return () => window.removeEventListener('vk:show-install', show);
  }, []);

  useEffect(() => {
    let timer = 0;
    let cancelled = false;
    shouldAsk().then((ask) => {
      if (ask && !cancelled) timer = window.setTimeout(() => setOpen(true), SHOW_AFTER_MS);
    });
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, []);

  const close = () => {
    if (dontShow) dontAskAgain();
    setOpen(false);
  };

  const add = async () => {
    if (canPrompt) {
      const outcome = await promptInstall();
      if (outcome === 'accepted') { setOpen(false); return; }
      if (outcome === 'dismissed') { close(); return; }
    }
    // iPhone/iPad, or a browser without an install prompt: show the steps.
    setShowSteps(true);
  };

  return (
    <Modal open={open} onClose={close} label="Add Vakshesa to your home screen" className="vk-install" zIndex={2000}>
      <img className="vk-install__icon" src={`${process.env.PUBLIC_URL}/logo192.png`} alt="" width={64} height={64} />
      <h3 className="vk-install__title">Add Vakshesa to your home screen</h3>
      <p className="vk-install__ml" lang="ml">ഹോം സ്ക്രീനിൽ ചേർക്കൂ</p>
      <p className="vk-install__text">Open the app straight from an icon on your phone, without typing the web address.</p>

      {showSteps && (os === 'ios' ? (
        <ol className="vk-install__steps">
          <li>Tap <Share size={16} aria-label="Share" className="vk-install__glyph" /> <strong>Share</strong> in the browser bar.</li>
          <li>Scroll down and tap <PlusSquare size={16} aria-hidden="true" className="vk-install__glyph" /> <strong>Add to Home Screen</strong>.</li>
          <li>Tap <strong>Add</strong>.</li>
        </ol>
      ) : (
        <ol className="vk-install__steps">
          <li>Open the browser menu <strong>⋮</strong> (top right, or bottom on some phones).</li>
          <li>Tap <strong>Add to Home screen</strong> or <strong>Install app</strong>.</li>
          <li>Tap <strong>Add</strong> or <strong>Install</strong>.</li>
        </ol>
      ))}

      <div className="vk-install__actions">
        {!showSteps && <button type="button" className="vk-btn" onClick={add}><PlusSquare size={18} aria-hidden="true" />Add to home screen</button>}
        <button type="button" className="vk-btn vk-btn--ghost" onClick={close}>{showSteps ? 'Done' : 'Not now'}</button>
      </div>

      <label className="vk-install__check">
        <input type="checkbox" checked={dontShow} onChange={(event) => setDontShow(event.target.checked)} />
        <span>Don’t show this again</span>
      </label>
    </Modal>
  );
};

export default InstallPrompt;
