import React, { ChangeEvent, FormEvent, useCallback, useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Plus, X, Edit2, Trash2, Link as LinkIcon, Calendar } from 'feather-icons-react';
import AppHeader from '../components/AppHeader';
import { announcementService, isAdminUser, userService } from '../services/api';
import './AnnouncementsScreen.css';
import MemberFacts from '../components/MemberFacts';

type TaggedUser = { _id: string; firstName: string; lastName: string; [key: string]: any };
type Announcement = { _id: string; title?: string; content: string; url?: string; eventDate?: string; eventStartTime?: string; eventEndTime?: string; linkPreview?: { title: string; description: string; thumbnailUrl?: string }; images: { name: string; mimeType: string; data: string }[]; taggedUsers?: TaggedUser[]; taggedUserIds?: string[]; authorName: string; publishedAt: string; updatedAt: string };
const panel: React.CSSProperties = { background: 'var(--paper)', border: '1px solid var(--line)', borderRadius: 14, padding: 16, marginBottom: 14 };
const button: React.CSSProperties = { border: 0, borderRadius: 8, padding: '10px 14px', fontWeight: 600, cursor: 'pointer' };

const AnnouncementsScreen: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const admin = isAdminUser();
  const [items, setItems] = useState<Announcement[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState<Announcement | null>(null);
  const [formVisible, setFormVisible] = useState(false);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [url, setUrl] = useState('');
  const [eventDate, setEventDate] = useState('');
  const [eventStartTime, setEventStartTime] = useState('');
  const [eventEndTime, setEventEndTime] = useState('');
  const [images, setImages] = useState<File[]>([]);
  const [keptImages, setKeptImages] = useState<Announcement['images']>([]);
  const [tagged, setTagged] = useState<TaggedUser[]>([]);
  const [search, setSearch] = useState('');
  const [matches, setMatches] = useState<TaggedUser[]>([]);
  const [saving, setSaving] = useState(false);
  const [lightbox, setLightbox] = useState('');
  const [profileMember, setProfileMember] = useState<TaggedUser | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState('');
  const [expandedIds, setExpandedIds] = useState<string[]>([]);

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try { const response = await announcementService.list(); setItems(response.data?.announcements || []); }
    catch (err: any) { setError(err?.response?.data?.message || 'Could not load announcements'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const targetId = decodeURIComponent(location.hash.slice(1));
    if (!targetId || loading) return;
    const timeout = window.setTimeout(() => document.getElementById(targetId)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
    return () => window.clearTimeout(timeout);
  }, [items, loading, location.hash]);
  useEffect(() => {
    if (!admin || search.trim().length < 2) { setMatches([]); return; }
    let live = true;
    userService.searchUsers(search, 30).then(res => { if (live) setMatches((res.data?.results || []).map((u: any) => ({ _id: u._id || u.id, firstName: u.firstName, lastName: u.lastName })).filter((u: TaggedUser) => u._id)); }).catch(() => { if (live) setMatches([]); });
    return () => { live = false; };
  }, [admin, search]);

  const openCreate = useCallback(() => { setEditing(null); setTitle(''); setContent(''); setUrl(''); setEventDate(''); setEventStartTime(''); setEventEndTime(''); setImages([]); setKeptImages([]); setTagged([]); setError(''); setFormVisible(true); }, []);
  const openEdit = (item: Announcement) => { setEditing(item); setTitle(item.title || ''); setContent(item.content || ''); setUrl(item.url || ''); setEventDate(item.eventDate || ''); setEventStartTime(item.eventStartTime || ''); setEventEndTime(item.eventEndTime || ''); setImages([]); setKeptImages(item.images || []); setTagged(item.taggedUsers || []); setError(''); setFormVisible(true); };
  const chooseImages = (event: ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(event.target.files || []);
    if (selected.some(file => !['image/jpeg', 'image/png', 'image/webp'].includes(file.type))) { setError('Choose JPG, PNG, or WEBP images'); event.target.value = ''; return; }
    if (selected.some(file => file.size > 5 * 1024 * 1024)) { setError('Each image must be 5 MB or smaller'); event.target.value = ''; return; }
    if (selected.length + keptImages.length + images.length > 8) { setError('You can attach up to 8 images'); event.target.value = ''; return; }
    setImages(previous => [...previous, ...selected]); event.target.value = '';
  };
  const submit = async (event: FormEvent) => {
    event.preventDefault(); setSaving(true); setError('');
    const form = new FormData(); form.append('title', title); form.append('content', content); form.append('url', url); form.append('eventDate', eventDate); form.append('eventStartTime', eventStartTime); form.append('eventEndTime', eventEndTime);
    form.append('taggedUserIds', JSON.stringify(tagged.map(user => user._id)));
    form.append('existingImageIndexes', JSON.stringify(keptImages.map(image => editing?.images.findIndex(original => original.data === image.data)).filter((index): index is number => index !== undefined && index >= 0)));
    images.forEach(file => form.append('images', file));
    try {
      await announcementService.save(form, editing?._id);
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
      setEditing(null); setFormVisible(false); await load();
      document.getElementById('root')?.scrollTo({ top: 0, behavior: 'smooth' });
    }
    catch (err: any) { setError(err?.response?.data?.message || 'Could not save announcement'); }
    finally { setSaving(false); }
  };
  const remove = async (item: Announcement) => {
    if (!window.confirm('Delete this announcement? This cannot be undone.')) return;
    try { await announcementService.remove(item._id); setItems(current => current.filter(entry => entry._id !== item._id)); }
    catch (err: any) { setError(err?.response?.data?.message || 'Could not delete announcement'); }
  };
  const openTaggedProfile = async (user: TaggedUser) => {
    setProfileMember(user); setProfileLoading(true); setProfileError('');
    try {
      const response = await userService.getUserProfile(user._id);
      setProfileMember(response.data?.user || response.data);
    } catch (err: any) {
      setProfileError(err?.response?.data?.message || 'Could not load this profile');
    } finally { setProfileLoading(false); }
  };
  const toggleExpanded = (id: string) => {
    setExpandedIds(current => current.includes(id) ? current.filter(itemId => itemId !== id) : [...current, id]);
  };
  useEffect(() => {
    if ((location.state as any)?.openCreateAnnouncement) {
      openCreate();
      navigate(location.pathname, { replace: true, state: null });
    }
  }, [location.key, location.pathname, location.state, navigate, openCreate]);

  return <div style={{ minHeight: '100dvh', background: 'var(--canvas)', paddingBottom: 76 }}>
    <AppHeader title="Announcements" />
    <main style={{ maxWidth: 650, margin: '0 auto', padding: 16 }}>
      {admin && !editing && <button style={{ ...button, width: '100%', background: 'var(--ink)', color: 'var(--paper)', marginBottom: 16 }} onClick={openCreate}><Plus size={17} style={{ verticalAlign: 'middle', marginRight: 6 }} />Create Announcement</button>}
      {error && <div role="alert" style={{ ...panel, color: 'var(--danger)' }}>{error}</div>}
      {admin && formVisible && <form onSubmit={submit} style={panel}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}><h2 style={{ fontSize: 18, margin: 0 }}>{editing ? 'Edit announcement' : 'Create announcement'}</h2><button type="button" aria-label="Close" onClick={() => { setFormVisible(false); setEditing(null); }} style={{ ...button, background: 'transparent' }}><X size={20} /></button></div>
        <label style={{ display: 'block', marginTop: 14, fontSize: 13 }}>Title (optional)<input value={title} onChange={e => setTitle(e.target.value)} maxLength={160} style={inputStyle} /></label>
        <label style={{ display: 'block', marginTop: 12, fontSize: 13 }}>Announcement text<textarea value={content} onChange={e => setContent(e.target.value)} rows={5} maxLength={10000} placeholder="Write in English, മലയാളം, or both" style={{ ...inputStyle, resize: 'vertical' }} /></label>
        <fieldset style={{ border: '1px solid var(--line)', borderRadius: 9, padding: 10, margin: '12px 0 0' }}><legend style={{ fontSize: 13, padding: '0 4px' }}>Optional calendar event</legend>
          <label style={{ display: 'block', fontSize: 13 }}>Event date<input type="date" value={eventDate} onChange={e => setEventDate(e.target.value)} style={inputStyle} /></label>
          {eventDate && <div style={{ display: 'flex', gap: 10, marginTop: 8 }}><label style={{ flex: 1, fontSize: 13 }}>Start time<input type="time" value={eventStartTime} onChange={e => setEventStartTime(e.target.value)} style={inputStyle} /></label><label style={{ flex: 1, fontSize: 13 }}>End time (optional)<input type="time" value={eventEndTime} onChange={e => setEventEndTime(e.target.value)} style={inputStyle} /></label></div>}
          {!eventDate && <span style={{ display: 'block', marginTop: 5, color: 'var(--muted)', fontSize: 12 }}>Add a date to show this announcement on the family calendar.</span>}
        </fieldset>
        <label style={{ display: 'block', marginTop: 12, fontSize: 13 }}>Link<input value={url} onChange={e => setUrl(e.target.value)} type="url" placeholder="https://example.com" style={inputStyle} /></label>
        <label style={{ display: 'block', marginTop: 12, fontSize: 13 }}>Images (JPG, PNG, WEBP; up to 5 MB each)<input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={chooseImages} style={{ display: 'block', marginTop: 7 }} /></label>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>{keptImages.map((image, index) => <div key={image.data} style={{ position: 'relative' }}><img src={image.data} alt={image.name} style={thumbStyle} /><button type="button" onClick={() => setKeptImages(current => current.filter((_, i) => i !== index))} style={removePill} aria-label="Remove attached image"><X size={15} /></button></div>)}{images.map((image, index) => <div key={`${image.name}-${index}`} style={{ position: 'relative' }}><span style={{ ...thumbStyle, display: 'grid', placeItems: 'center', background: 'var(--line-soft)', fontSize: 11 }}>{image.name}</span><button type="button" onClick={() => setImages(current => current.filter((_, i) => i !== index))} style={removePill} aria-label="Remove selected image"><X size={15} /></button></div>)}</div>
        <label style={{ display: 'block', marginTop: 12, fontSize: 13 }}>Tag family members<input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search by name" style={inputStyle} /></label>
        {matches.length > 0 && <div style={{ border: '1px solid var(--line)', borderRadius: 8, maxHeight: 130, overflow: 'auto' }}>{matches.filter(match => !tagged.some(user => user._id === match._id)).map(user => <button type="button" key={user._id} onClick={() => { setTagged(old => [...old, user]); setSearch(''); setMatches([]); }} style={{ ...button, display: 'block', width: '100%', textAlign: 'left', background: 'var(--paper)', borderRadius: 0 }}>{user.firstName} {user.lastName}</button>)}</div>}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>{tagged.map(user => <span key={user._id} style={{ background: 'var(--line-soft)', borderRadius: 18, padding: '5px 9px', fontSize: 12 }}>{user.firstName} {user.lastName} <button type="button" aria-label={`Remove ${user.firstName}`} onClick={() => setTagged(old => old.filter(entry => entry._id !== user._id))} style={{ display: 'inline-grid', placeItems: 'center', marginLeft: 2, padding: 2, border: 0, background: 'transparent', color: 'inherit', cursor: 'pointer', verticalAlign: 'middle' }}><X size={12} /></button></span>)}</div>
        <button disabled={saving} type="submit" style={{ ...button, marginTop: 16, background: 'var(--ink)', color: 'var(--paper)', width: '100%', opacity: saving ? .6 : 1 }}>{saving ? 'Saving…' : editing ? 'Save / Update' : 'Publish announcement'}</button>
      </form>}
      {loading ? <div style={{ ...panel, textAlign: 'center', color: 'var(--muted)' }}>Loading announcements…</div> : items.length === 0 ? <div style={{ ...panel, textAlign: 'center', color: 'var(--muted)' }}>No announcements yet.</div> : items.map(item => {
        const isExpanded = expandedIds.includes(item._id);
        const canCollapse = item.content.length > 190;
        return <article id={`announcement-${item._id}`} key={item._id} className="announcement-card">
        <div className="announcement-card-header">
          <h2 className="announcement-card-title">{item.title || 'Announcement'}</h2>
          {admin && <div style={{ display: 'flex', flex: '0 0 auto', gap: 5 }}><button aria-label="Edit announcement" onClick={() => openEdit(item)} style={{ ...button, background: 'var(--subtle)', padding: 7 }}><Edit2 size={15} /></button><button aria-label="Delete announcement" onClick={() => remove(item)} style={{ ...button, background: 'var(--danger-bg)', color: 'var(--danger)', padding: 7 }}><Trash2 size={15} /></button></div>}
        </div>
        <div className="announcement-card-meta">Posted by {item.authorName} · {new Date(item.publishedAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}</div>
        {item.eventDate && <div className="announcement-event-date"><Calendar size={15} aria-hidden="true" /> {new Date(`${item.eventDate}T00:00:00`).toLocaleDateString(undefined, { dateStyle: 'long' })}{item.eventStartTime ? ` · ${formatEventTime(item.eventStartTime)}` : ' · All day'}{item.eventEndTime ? `–${formatEventTime(item.eventEndTime)}` : ''}</div>}
        {item.content && <>
          <p className={`announcement-card-content${canCollapse && !isExpanded ? ' announcement-card-content-collapsed' : ''}`}>{item.content}</p>
          {canCollapse && <button type="button" className="announcement-read-more" onClick={() => toggleExpanded(item._id)}>{isExpanded ? 'Show less' : 'Read more'}</button>}
        </>}
        {!!item.images?.length && <div className="announcement-image-strip">{item.images.map((image, index) => <button className="announcement-image-thumb" key={`${index}-${image.name}`} onClick={() => setLightbox(image.data)} aria-label={`Open image ${index + 1}: ${image.name || 'announcement attachment'}`}><img src={image.data} alt={image.name || 'Announcement attachment'} /></button>)}</div>}
        {item.url && <a className="announcement-link-preview" href={item.url} target="_blank" rel="noopener noreferrer">
          {item.linkPreview?.thumbnailUrl && <img className="announcement-link-thumbnail" src={item.linkPreview.thumbnailUrl} alt="" />}
          <span className="announcement-link-copy"><span className="announcement-link-title">{item.linkPreview?.title || <><LinkIcon size={14} style={{ verticalAlign: 'middle', marginRight: 5 }} />{new URL(item.url).hostname}</>}</span>{item.linkPreview?.description && <span className="announcement-link-description">{item.linkPreview.description}</span>}<span className="announcement-link-url">{item.url}</span></span>
        </a>}
        {!!item.taggedUsers?.length && <div className="announcement-tags"><span style={{ flex: '0 0 auto', color: 'var(--muted)', fontSize: 11 }}>Tagged:</span>{item.taggedUsers.map(user => <button className="announcement-tag-chip" key={user._id} type="button" onClick={() => openTaggedProfile(user)}>{user.firstName} {user.lastName}</button>)}</div>}
      </article>;
      })}
    </main>
    {lightbox && <button className="vk-overlay" aria-label="Close image" onClick={() => setLightbox('')} style={{ position: 'fixed', inset: 0, zIndex: 500, background: 'rgba(0,0,0,.88)', border: 0, display: 'grid', placeItems: 'center', cursor: 'zoom-out' }}><img src={lightbox} alt="Expanded announcement" style={{ maxWidth: '95vw', maxHeight: '92vh', objectFit: 'contain' }} /></button>}
    {profileMember && <div className="vk-overlay" role="presentation" onClick={() => { setProfileMember(null); setProfileError(''); }} style={{ position: 'fixed', inset: 0, zIndex: 600, background: 'rgba(0,0,0,.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
      <section role="dialog" aria-modal="true" aria-label={`${profileMember.firstName} ${profileMember.lastName} profile`} onClick={event => event.stopPropagation()} style={{ background: 'var(--paper)', borderRadius: 16, width: '100%', maxWidth: 380, maxHeight: '85vh', overflowY: 'auto', boxShadow: '0 4px 24px rgba(0,0,0,.2)', padding: 24, position: 'relative' }}>
        <button type="button" aria-label="Close profile" onClick={() => { setProfileMember(null); setProfileError(''); }} style={{ position: 'absolute', right: 12, top: 12, border: 0, borderRadius: 18, width: 34, height: 34, background: 'var(--subtle)', color: 'var(--ink)', cursor: 'pointer', display: 'grid', placeItems: 'center' }}><X size={18} /></button>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '10px 0 18px', textAlign: 'center' }}>
          {profileMember.profilePicture ? <img src={profileMember.profilePicture} alt="" style={{ width: 80, height: 80, borderRadius: '50%', objectFit: 'cover', marginBottom: 12 }} /> : <div style={{ width: 80, height: 80, borderRadius: '50%', background: 'var(--ink)', color: 'var(--paper)', display: 'grid', placeItems: 'center', fontSize: 28, fontWeight: 700, marginBottom: 12 }}>{profileMember.firstName?.[0]}{profileMember.lastName?.[0]}</div>}
          <strong style={{ fontSize: 20, color: 'var(--ink)' }}>{profileMember.firstName} {profileMember.lastName}</strong>
          {profileMember.email && <span style={{ fontSize: 14, color: 'var(--muted)', marginTop: 4 }}>{profileMember.email}</span>}
          <span style={{ fontSize: 13, color: 'var(--gray-400)', marginTop: 6 }}>{profileMember.role ? `${profileMember.role[0].toUpperCase()}${profileMember.role.slice(1)}` : 'Member'}</span>
        </div>
        {profileLoading ? <p style={{ textAlign: 'center', color: 'var(--muted)' }}>Loading profile…</p> : profileError ? <p role="alert" style={{ color: 'var(--danger)', textAlign: 'center' }}>{profileError}</p> : <>
          <MemberFacts member={profileMember as any} />
          {(profileMember.linkedin || profileMember.instagram || profileMember.facebook) && <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginTop: 14, paddingTop: 12, borderTop: '1px solid var(--line-soft)' }}>{profileMember.linkedin && <a href={profileMember.linkedin} target="_blank" rel="noopener noreferrer">LinkedIn</a>}{profileMember.instagram && <a href={profileMember.instagram} target="_blank" rel="noopener noreferrer">Instagram</a>}{profileMember.facebook && <a href={profileMember.facebook} target="_blank" rel="noopener noreferrer">Facebook</a>}</div>}
        </>}
      </section>
    </div>}
  </div>;
};

const inputStyle: React.CSSProperties = { display: 'block', boxSizing: 'border-box', width: '100%', marginTop: 6, padding: '10px 11px', border: '1px solid var(--line-strong)', borderRadius: 8, font: 'inherit', fontSize: 16 };
const thumbStyle: React.CSSProperties = { width: 76, height: 66, objectFit: 'cover', borderRadius: 6 };
const removePill: React.CSSProperties = { position: 'absolute', top: -6, right: -6, border: 0, background: 'var(--text)', color: 'var(--paper)', borderRadius: 12, width: 22, height: 22, display: 'grid', placeItems: 'center', cursor: 'pointer' };
const formatEventTime = (value: string) => { const [hour, minute] = value.split(':').map(Number); return new Date(2000, 0, 1, hour, minute).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }); };

export default AnnouncementsScreen;
