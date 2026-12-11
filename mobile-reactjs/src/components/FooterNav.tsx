
import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Book, User, Shield, Calendar, MoreHorizontal, Layers } from 'feather-icons-react';
import { adminService, isAdminUser } from '../services/api';
import './FooterNav.css';

const BullhornIcon = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M3 10v4h3l12 5V5L6 10H3z" />
    <path d="M6 14l1.5 5h3L9 15" />
    <path d="M21 9v6" />
  </svg>
);

const baseItems = [
  { label: 'Directory', path: '/directory', icon: <Book size={21} /> },
  { label: 'Feed', path: '/feed', icon: <Layers size={21} /> },
  { label: 'Calendar', path: '/calendar', icon: <Calendar size={21} /> },
  { label: 'Announcements', path: '/announcements', icon: <BullhornIcon /> },
  { label: 'My Profile', path: '/edit-profile', icon: <User size={21} /> },
];

const adminMenuItems = [
  { label: 'Admin', path: '/admin', icon: <Shield size={19} /> },
  { label: 'My Profile', path: '/edit-profile', icon: <User size={19} /> },
];

const FooterNav: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const [isAdmin, setIsAdmin] = useState<boolean>(isAdminUser());
  const [pendingCount, setPendingCount] = useState<number>(0);
  const [showMore, setShowMore] = useState(false);

  useEffect(() => { setShowMore(false); }, [location.pathname]);

  useEffect(() => {
    const admin = isAdminUser();
    setIsAdmin(admin);
    if (!admin) {
      setPendingCount(0);
      return;
    }
    let ignore = false;
    const loadCount = () => {
      adminService.getRegistrationRequests('Pending')
        .then(res => { if (!ignore) setPendingCount((res.data?.requests || []).length); })
        .catch(() => { if (!ignore) setPendingCount(0); });
    };
    loadCount();
    window.addEventListener('adminRequestsUpdated', loadCount);
    return () => {
      ignore = true;
      window.removeEventListener('adminRequestsUpdated', loadCount);
    };
  }, [location.pathname]);

  const navItems = isAdmin ? [...baseItems.slice(0, 4), { label: 'More', path: '/more', icon: <MoreHorizontal size={21} /> }] : baseItems;

  return createPortal((
    <>
    {isAdmin && showMore && <>
      <button type="button" aria-label="Close menu" className="vk-nav-scrim" onClick={() => setShowMore(false)} />
      <div role="menu" aria-label="More navigation" className="vk-nav-menu">
        {adminMenuItems.map(item => {
          const active = location.pathname === item.path;
          return <Link key={item.path} role="menuitem" to={item.path} className={`vk-nav-menu__item${active ? ' is-active' : ''}`}>
            <span className="vk-nav__icon">{item.icon}{item.path === '/admin' && pendingCount > 0 && <span className="vk-nav__count">{pendingCount > 99 ? '99+' : pendingCount}</span>}</span>
            {item.label}
          </Link>;
        })}
      </div>
    </>}
    <nav className="vk-nav" aria-label="Main">
      {navItems.map(item => {
        const isMoreItem = item.path === '/more';
        const active = isMoreItem ? showMore || ['/admin', '/edit-profile'].includes(location.pathname) : location.pathname === item.path;
        return (
          <button
            key={item.path}
            type="button"
            className={`vk-nav__item${active ? ' is-active' : ''}`}
            onClick={() => isMoreItem ? setShowMore(value => !value) : navigate(item.path)}
            aria-label={isMoreItem ? `More navigation options${pendingCount ? `, ${pendingCount} pending request${pendingCount === 1 ? '' : 's'}` : ''}` : item.label}
            aria-current={!isMoreItem && active ? 'page' : undefined}
            aria-expanded={isMoreItem ? showMore : undefined}
          >
            <span className="vk-nav__icon">
              {item.icon}
              {isMoreItem && pendingCount > 0 && <span aria-hidden="true" className="vk-nav__dot" />}
            </span>
            <span className="vk-nav__label">{item.label}</span>
          </button>
        );
      })}
    </nav>
    </>
  ), document.body);
};

export default FooterNav;
