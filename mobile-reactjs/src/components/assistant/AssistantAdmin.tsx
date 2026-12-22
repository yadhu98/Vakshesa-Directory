import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Search, X } from 'feather-icons-react';
import { useSearchParams } from 'react-router-dom';
import { AssistantAdminAi, AssistantMember, AssistantPlan, AssistantSettings, assistantService } from '../../services/api';
import Modal from '../Modal';
import GeminiKeyDialog from './GeminiKeyDialog';
import '../SthaniManager.css';
import './AssistantAdmin.css';

/** Admin tab: switch the assistant on or off, make it free, and manage members' plans. */

type Filter = 'all' | 'paid' | 'free' | 'none';

const formatDate = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '');

const planLabel = (member: AssistantMember, trialLimit: number) => {
  if (member.isAdmin) return { text: 'Admin · always on', tone: 'muted' };
  if (member.plan === 'monthly') return { text: `Monthly · until ${formatDate(member.expiresAt)}`, tone: 'solid' };
  if (member.plan === 'yearly') return { text: `Yearly · until ${formatDate(member.expiresAt)}`, tone: 'solid' };
  if (member.plan === 'free') return { text: 'Free (complimentary)', tone: 'solid' };
  if (member.expired) return { text: `Expired ${formatDate(member.expiresAt)}`, tone: 'warn' };
  return { text: `Trial · ${member.trialUsed} of ${trialLimit} used this week`, tone: 'muted' };
};

const Switch: React.FC<{ checked: boolean; onChange: (value: boolean) => void; label: string; hint: string; disabled?: boolean }> = ({ checked, onChange, label, hint, disabled }) => (
  <button type="button" role="switch" aria-checked={checked} className="aa-switch" onClick={() => onChange(!checked)} disabled={disabled}>
    <span className="aa-switch__text"><strong>{label}</strong><small>{hint}</small></span>
    <span className="aa-switch__track" aria-hidden="true"><span className="aa-switch__thumb" /></span>
  </button>
);

const AssistantAdmin: React.FC = () => {
  const [settings, setSettings] = useState<AssistantSettings | null>(null);
  const [draft, setDraft] = useState<AssistantSettings | null>(null);
  const [ai, setAi] = useState<AssistantAdminAi | null>(null);
  const [keyOpen, setKeyOpen] = useState(false);
  const [confirmKeyRemove, setConfirmKeyRemove] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();
  const [members, setMembers] = useState<AssistantMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [savedNote, setSavedNote] = useState('');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [busyId, setBusyId] = useState('');
  const [confirmRemove, setConfirmRemove] = useState<AssistantMember | null>(null);

  const load = useCallback(async () => {
    setError('');
    try {
      const res = await assistantService.adminOverview();
      setSettings(res.data.settings);
      setDraft(res.data.settings);
      setAi(res.data.ai);
      setMembers(res.data.members);
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Could not load assistant settings');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  // Sahayi's "connect Gemini" opens this tab with ?gemini=connect.
  useEffect(() => {
    if (searchParams.get('gemini') !== 'connect') return;
    setKeyOpen(true);
    const next = new URLSearchParams(searchParams);
    next.delete('gemini');
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams]);

  const removeKey = async () => {
    setConfirmKeyRemove(false);
    setError('');
    try {
      const res = await assistantService.removeGeminiKey();
      setAi(res.data.ai);
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Could not remove the key');
    }
  };

  useEffect(() => {
    const onChanged = () => load();
    window.addEventListener('sahayi:plans-changed', onChanged);
    return () => window.removeEventListener('sahayi:plans-changed', onChanged);
  }, [load]);

  const saveSettings = async (patch: Partial<AssistantSettings>) => {
    if (!draft) return;
    const next = { ...draft, ...patch };
    setDraft(next);
    setSaving(true);
    setSavedNote('');
    try {
      const res = await assistantService.saveSettings(next);
      setSettings(res.data.settings);
      setDraft(res.data.settings);
      setSavedNote('Saved');
      window.setTimeout(() => setSavedNote(''), 2000);
      // Turning the assistant on: ask for the Gemini key (keep the current one, paste a
      // new one, or carry on offline when there is none).
      if (patch.enabled === true) setKeyOpen(true);
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Could not save');
      setDraft(settings);
    } finally {
      setSaving(false);
    }
  };

  const setPlan = async (member: AssistantMember, plan: AssistantPlan) => {
    setBusyId(member._id);
    setError('');
    try {
      const res = await assistantService.setPlan(member._id, plan);
      setMembers((list) => list.map((m) => (m._id === member._id
        ? { ...m, plan: res.data.member.plan, storedPlan: res.data.member.plan, expiresAt: res.data.member.expiresAt, expired: false }
        : m)));
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Could not change the plan');
    } finally {
      setBusyId('');
    }
  };

  const counts = useMemo(() => ({
    paid: members.filter((m) => m.plan === 'monthly' || m.plan === 'yearly').length,
    free: members.filter((m) => m.plan === 'free').length,
  }), [members]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return members.filter((m) => {
      if (q && !`${m.name} ${m.house || ''} ${m.phone || ''}`.toLowerCase().includes(q)) return false;
      if (filter === 'paid') return m.plan === 'monthly' || m.plan === 'yearly';
      if (filter === 'free') return m.plan === 'free';
      if (filter === 'none') return m.plan === 'none' && !m.isAdmin;
      return true;
    });
  }, [members, query, filter]);

  if (loading) return <div className="sm-state"><p>Loading…</p></div>;
  if (!draft) return <div className="sm-state sm-state--error"><p>{error || 'Could not load'}</p></div>;

  const numberField = (key: 'trialPerWeek' | 'priceMonthly' | 'priceYearly', label: string, prefix?: string) => (
    <label className="aa-number">
      <span>{label}</span>
      <span className="aa-number__box">
        {prefix && <em>{prefix}</em>}
        <input
          type="number"
          inputMode="numeric"
          min={0}
          value={draft[key]}
          onChange={(event) => setDraft({ ...draft, [key]: Number(event.target.value) })}
          onBlur={() => { if (settings && draft[key] !== settings[key]) saveSettings({}); }}
        />
      </span>
    </label>
  );

  return (
    <div className="aa">
      <div className="sm-intro">
        <h2 className="sm-intro__title">Sahayi assistant</h2>
        <p className="sm-intro__text">The voice assistant for members. Members get {draft.trialPerWeek} free sessions a week; turn it on for subscribers here.</p>
      </div>

      <div className={`aa-ai${ai?.available ? ' is-on' : ''}`} role="status">
        <span className="aa-ai__dot" aria-hidden="true" />
        <div className="aa-ai__body">
          {ai?.available
            ? <span>AI connected · {ai.model} · key …{ai.keyHint} ({ai.keySource === 'app' ? 'saved in the app' : 'from the server settings'})</span>
            : <span>AI not set up. The assistant runs in offline mode (simple commands only). Add a free Gemini key for full understanding, mixed Malayalam–English listening, and the Malayalam voice on phones without one.</span>}
          <div className="aa-ai__actions">
            <button type="button" className="vk-btn vk-btn--sm" onClick={() => setKeyOpen(true)}>{ai?.available ? 'Change key' : 'Add Gemini key'}</button>
            {ai?.keySource === 'app' && <button type="button" className="vk-btn vk-btn--sm vk-btn--ghost" onClick={() => setConfirmKeyRemove(true)}>Remove key</button>}
          </div>
        </div>
      </div>

      <section className="aa-card" aria-label="Assistant settings">
        <Switch checked={draft.enabled} onChange={(value) => saveSettings({ enabled: value })} disabled={saving} label="Assistant on" hint="Off hides the assistant for members. Admins keep it." />
        <Switch checked={draft.freeForAll} onChange={(value) => saveSettings({ freeForAll: value })} disabled={saving} label="Free for everyone" hint="Every member can use it without a plan or trial limit." />
        <div className="aa-numbers">
          {numberField('trialPerWeek', 'Free sessions / week')}
          {numberField('priceMonthly', 'Monthly price', '₹')}
          {numberField('priceYearly', 'Yearly price', '₹')}
        </div>
        <p className="aa-saved" aria-live="polite">{saving ? 'Saving…' : savedNote}</p>
      </section>

      <div className="aa-members-head">
        <h3>Members</h3>
        <span>{counts.paid} paid · {counts.free} free</span>
      </div>

      <div className="aa-search">
        <Search size={18} aria-hidden="true" />
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search name, kovilakam or phone" aria-label="Search members" />
        {query && <button type="button" aria-label="Clear search" onClick={() => setQuery('')}><X size={16} /></button>}
      </div>

      <div className="aa-filters" role="tablist" aria-label="Filter members">
        {([['all', 'All'], ['paid', 'Paid'], ['free', 'Free'], ['none', 'No plan']] as const).map(([key, label]) => (
          <button key={key} type="button" role="tab" aria-selected={filter === key} className={filter === key ? 'is-active' : ''} onClick={() => setFilter(key)}>{label}</button>
        ))}
      </div>

      {error && <p className="aa-error" role="alert">{error}</p>}

      <ul className="aa-list">
        {visible.map((member) => {
          const label = planLabel(member, draft.trialPerWeek);
          const busy = busyId === member._id;
          return (
            <li key={member._id} className="aa-member">
              <div className="aa-member__top">
                <span className="aa-member__who">
                  <strong>{member.name}</strong>
                  <small>{member.house || 'No kovilakam'}</small>
                </span>
                <span className={`aa-badge aa-badge--${label.tone}`}>{label.text}</span>
              </div>
              {!member.isAdmin && (
                <div className="aa-member__actions">
                  <button type="button" disabled={busy} onClick={() => setPlan(member, 'monthly')}>{member.plan === 'monthly' ? '+1 month' : 'Monthly'}</button>
                  <button type="button" disabled={busy} onClick={() => setPlan(member, 'yearly')}>{member.plan === 'yearly' ? '+1 year' : 'Yearly'}</button>
                  <button type="button" disabled={busy || member.plan === 'free'} onClick={() => setPlan(member, 'free')}>Free</button>
                  {member.storedPlan !== 'none' && <button type="button" className="aa-remove" disabled={busy} onClick={() => setConfirmRemove(member)}>Remove</button>}
                </div>
              )}
            </li>
          );
        })}
        {!visible.length && <li className="aa-empty">No members match.</li>}
      </ul>

      <Modal open={!!confirmRemove} onClose={() => setConfirmRemove(null)} label="Remove plan?" className="aa-confirm">
        <h3 className="vk-display" style={{ margin: '0 0 8px', fontSize: 24 }}>Remove plan?</h3>
        <p style={{ margin: '0 0 18px', color: 'var(--muted)' }}>{confirmRemove?.name} will go back to the free trial ({draft.trialPerWeek} sessions a week).</p>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          <button type="button" className="vk-btn vk-btn--ghost" onClick={() => setConfirmRemove(null)}>Cancel</button>
          <button type="button" className="vk-btn" onClick={() => { if (confirmRemove) setPlan(confirmRemove, 'none'); setConfirmRemove(null); }}>Remove</button>
        </div>
      </Modal>

      <GeminiKeyDialog open={keyOpen} current={ai} onClose={() => setKeyOpen(false)} onSaved={(next) => { setAi(next); setKeyOpen(false); }} />

      <Modal open={confirmKeyRemove} onClose={() => setConfirmKeyRemove(false)} label="Remove Gemini key?" className="aa-confirm">
        <h3 className="vk-display" style={{ margin: '0 0 8px', fontSize: 24 }}>Remove Gemini key?</h3>
        <p style={{ margin: '0 0 18px', color: 'var(--muted)' }}>Sahayi will use the server's GEMINI_API_KEY if one is set, or offline mode (simple commands only).</p>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          <button type="button" className="vk-btn vk-btn--ghost" onClick={() => setConfirmKeyRemove(false)}>Cancel</button>
          <button type="button" className="vk-btn" onClick={removeKey}>Remove</button>
        </div>
      </Modal>
    </div>
  );
};

export default AssistantAdmin;
