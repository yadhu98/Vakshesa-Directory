import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { LogOut, X, ArrowLeft } from 'feather-icons-react';
import ThemeToggle from './ThemeToggle';
import NotificationBell from './NotificationBell';
import Modal from './Modal';
import { authService } from '../services/api';
import './AppHeader.css';

interface User {
  _id: string;
  firstName?: string;
  lastName?: string;
  name?: string;
  email: string;
  phone?: string;
  house?: string;
  profession?: string;
  role: string;
  familyName?: string;
  profilePicture?: string;
}

interface AppHeaderProps {
  title: string;
  showBack?: boolean;
  onBack?: () => void;
  showBackButton?: boolean;
  onInvite?: () => void;
  showInviteButton?: boolean;
}

const InviteIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
    <circle cx="9" cy="7" r="4" />
    <path d="M19 8v6M22 11h-6" />
  </svg>
);

const getInitials = (userData?: User | null) => {
  if (!userData) return 'U';
  if (userData.firstName && userData.lastName) {
    return (userData.firstName[0] + userData.lastName[0]).toUpperCase();
  }
  const parts = (userData.name || '').trim().split(' ').filter(Boolean);
  return parts.length ? parts.map(n => n[0]).join('').toUpperCase().slice(0, 2) : 'U';
};

const AppHeader: React.FC<AppHeaderProps> = ({ title, showBack = false, showBackButton = false, onBack, onInvite, showInviteButton = false }) => {
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    const loadUserData = () => {
      const userStr = localStorage.getItem('userData');
      if (userStr) setUser(JSON.parse(userStr));
    };
    loadUserData();
    window.addEventListener('profileUpdated', loadUserData);
    return () => window.removeEventListener('profileUpdated', loadUserData);
  }, []);

  const handleLogout = async () => {
    await authService.logout();
    setShowProfileModal(false);
    navigate('/', { replace: true });
  };

  const displayName = user ? (user.name || `${user.firstName || ''} ${user.lastName || ''}`.trim() || 'Member') : 'Member';
  const role = user?.role ? user.role.charAt(0).toUpperCase() + user.role.slice(1) : 'Member';

  return (
    <header className="vk-header">
      <div className="vk-header__inner">
        {(showBack || showBackButton) ? (
          <button type="button" className="vk-icon-btn vk-header__back" onClick={onBack} aria-label="Go back"><ArrowLeft size={18} /></button>
        ) : (
          <Link to="/" className="vk-header__crest" aria-label="Vakshesa home">
            <img src="/vakshesa-mark.png" alt="" />
          </Link>
        )}

        <div className="vk-header__titles">
          <span className="vk-header__kicker">Vakshesa</span>
          <h1 className="vk-header__title">{title}</h1>
        </div>

        <div className="vk-header__actions">
          {showInviteButton && onInvite && (
            <button type="button" className="vk-btn vk-btn--sm vk-header__invite" onClick={onInvite} aria-label="Generate invite">
              <InviteIcon />
              <span className="vk-header__invite-label">Invite</span>
            </button>
          )}
          <NotificationBell />
          <ThemeToggle />
          <button type="button" className="vk-header__avatar" onClick={() => setShowProfileModal(true)} aria-label="Account">
            {user?.profilePicture ? <img src={user.profilePicture} alt="" /> : <span>{getInitials(user)}</span>}
          </button>
        </div>
      </div>

      <Modal open={showProfileModal} onClose={() => setShowProfileModal(false)} label="Account" className="vk-sheet">
        <button type="button" className="vk-icon-btn vk-sheet__close" onClick={() => setShowProfileModal(false)} aria-label="Close">
          <X size={16} />
        </button>
        <div className="vk-sheet__identity">
          <div className="vk-sheet__avatar">
            {user?.profilePicture ? <img src={user.profilePicture} alt="" /> : <span>{getInitials(user)}</span>}
          </div>
          <div className="vk-display vk-sheet__name">{displayName}</div>
          {user?.email && <div className="vk-sheet__email">{user.email}</div>}
          <span className="vk-sheet__role">{role}</span>
        </div>
        {(user?.phone || user?.house || user?.profession) && (
          <dl className="vk-sheet__facts">
            {user?.phone && <><dt>Phone</dt><dd>{user.phone}</dd></>}
            {user?.house && <><dt>House</dt><dd>{user.house}</dd></>}
            {user?.profession && <><dt>Profession</dt><dd>{user.profession}</dd></>}
          </dl>
        )}
        <div className="vk-sheet__actions">
          <button type="button" className="vk-btn vk-btn--ghost" onClick={() => { setShowProfileModal(false); navigate('/edit-profile'); }}>My profile</button>
          <button type="button" className="vk-btn" onClick={handleLogout}><LogOut size={16} />Sign out</button>
        </div>
      </Modal>
    </header>
  );
};

export default AppHeader;
