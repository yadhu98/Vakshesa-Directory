import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, Calendar, Clock, Layers, UserPlus, X } from 'feather-icons-react';
import Modal from './Modal';
import { AppNotification, NotificationKind, notificationService } from '../services/api';
import { relativeTime } from '../utils/media';
import './NotificationBell.css';

/* ------------------------------------------------------------------ *
 * Bell in the header: unread count, a panel of recent family activity,
 * and (if the member allows it) a phone notification when something new
 * arrives while the app is open.
 * ------------------------------------------------------------------ */

const POLL_MS = 60_000;
const SHOWN_KEY = 'vk-notified-ids';

const BullhornIcon = () => (
  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M3 10v4h3l12 5V5L6 10H3z" /><path d="M6 14l1.5 5h3L9 15" /><path d="M21 9v6" />
  </svg>
);

const ICONS: Record<NotificationKind, React.ReactNode> = {
  post: <Layers size={17} />,
  event: <Calendar size={17} />,
  reminder: <Clock size={17} />,
  announcement: <BullhornIcon />,
  request: <UserPlus size={17} />,
};

const supportsSystemAlerts = () => typeof window !== 'undefined' && 'Notification' in window;

const NotificationBell: React.FC = () => {
  const navigate = useNavigate();
  const [items, setItems] = useState<AppNotification[]>([]);
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [ring, setRing] = useState(0);
  const [permission, setPermission] = useState<NotificationPermission | 'unsupported'>(supportsSystemAlerts() ? Notification.permission : 'unsupported');
  const lastUnread = useRef(0);
  const firstLoad = useRef(true);

  const alertNewOnes = (list: AppNotification[]) => {
    if (!supportsSystemAlerts() || Notification.permission !== 'granted' || document.visibilityState === 'visible') return;
    let shown: string[] = [];
    try { shown = JSON.parse(localStorage.getItem(SHOWN_KEY) || '[]'); } catch { /* ignore */ }
    const fresh = list.filter(item => item.unread && !shown.includes(item.id)).slice(0, 3);
    fresh.forEach(item => {
      try {
        const note = new Notification(item.title, { body: item.body, icon: '/logo192.png', tag: item.id });
        note.onclick = () => { window.focus(); navigate(item.link); note.close(); };
      } catch { /* some browsers only allow this from a service worker */ }
    });
    localStorage.setItem(SHOWN_KEY, JSON.stringify([...fresh.map(item => item.id), ...shown].slice(0, 200)));
  };

  const refresh = useCallback(async () => {
    if (!localStorage.getItem('authToken')) return;
    try {
      const { data } = await notificationService.list();
      setItems(data.items);
      setUnread(data.unread);
      if (!firstLoad.current && data.unread > lastUnread.current) setRing(value => value + 1);
      if (!firstLoad.current) alertNewOnes(data.items);
      lastUnread.current = data.unread;
      firstLoad.current = false;
    } catch { /* offline or signed out: keep what we have */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => { void refresh(); }, POLL_MS);
    const onVisible = () => { if (document.visibilityState === 'visible') void refresh(); };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onVisible);
    };
  }, [refresh]);

  const openPanel = async () => {
    setOpen(true);
    setLoading(true);
    await refresh();
    setLoading(false);
    if (lastUnread.current > 0) {
      // Keep the "new" highlight while the panel is open; clear the badge straight away.
      setUnread(0);
      lastUnread.current = 0;
      notificationService.markSeen().catch(() => undefined);
    }
  };

  const closePanel = () => {
    setOpen(false);
    setItems(current => current.map(item => ({ ...item, unread: false })));
  };

  const go = (item: AppNotification) => {
    closePanel();
    navigate(item.link);
  };

  const enableAlerts = async () => {
    if (!supportsSystemAlerts()) return;
    const result = await Notification.requestPermission();
    setPermission(result);
  };

  const fresh = items.filter(item => item.unread);
  const earlier = items.filter(item => !item.unread);
  const badge = unread > 9 ? '9+' : String(unread);

  const renderItem = (item: AppNotification, index: number) => (
    <li key={item.id} style={{ animationDelay: `${Math.min(index, 8) * 35}ms` }}>
      <button type="button" className={`vk-notify__item${item.unread ? ' is-unread' : ''}`} onClick={() => go(item)}>
        <span className={`vk-notify__icon vk-notify__icon--${item.kind}`} aria-hidden="true">{ICONS[item.kind]}</span>
        <span className="vk-notify__text">
          <span className="vk-notify__title">{item.title}</span>
          {item.body && <span className="vk-notify__body">{item.body}</span>}
          <span className="vk-notify__time">{relativeTime(item.at)}</span>
        </span>
        {item.unread && <span className="vk-notify__dot" aria-label="New" />}
      </button>
    </li>
  );

  return (
    <>
      <button
        type="button"
        className={`vk-icon-btn vk-bell${unread ? ' has-unread' : ''}`}
        onClick={openPanel}
        aria-label={unread ? `Notifications, ${unread} new` : 'Notifications'}
      >
        <span key={ring} className={`vk-bell__icon${ring ? ' is-ringing' : ''}`}><Bell size={18} /></span>
        {unread > 0 && <span key={`b${unread}`} className="vk-bell__badge">{badge}</span>}
      </button>

      <Modal open={open} onClose={closePanel} label="Notifications" className="vk-notify">
        <div className="vk-notify__head">
          <div>
            <span className="vk-eyebrow">Activity</span>
            <h2 className="vk-display vk-notify__heading">Notifications</h2>
          </div>
          <button type="button" className="vk-icon-btn" onClick={closePanel} aria-label="Close"><X size={16} /></button>
        </div>

        {permission === 'default' && (
          <div className="vk-notify__alerts">
            <Bell size={16} aria-hidden="true" />
            <span>Get an alert on this device when something new is shared.</span>
            <button type="button" className="vk-btn vk-btn--sm" onClick={enableAlerts}>Turn on</button>
          </div>
        )}

        <div className="vk-notify__scroll">
          {loading && items.length === 0 ? (
            <ul className="vk-notify__list">{[0, 1, 2].map(i => <li key={i}><span className="vk-notify__skeleton" /></li>)}</ul>
          ) : items.length === 0 ? (
            <div className="vk-notify__empty">
              <span className="vk-notify__empty-icon"><Bell size={22} /></span>
              <strong>You’re all caught up</strong>
              <span>New posts, events and announcements will show up here.</span>
            </div>
          ) : (
            <>
              {fresh.length > 0 && <><p className="vk-notify__group">New</p><ul className="vk-notify__list">{fresh.map(renderItem)}</ul></>}
              {earlier.length > 0 && <><p className="vk-notify__group">Earlier</p><ul className="vk-notify__list">{earlier.map((item, i) => renderItem(item, i + fresh.length))}</ul></>}
            </>
          )}
        </div>
      </Modal>
    </>
  );
};

export default NotificationBell;
