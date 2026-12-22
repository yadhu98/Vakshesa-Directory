import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowUp, ArrowDown, Edit2, Trash2, Plus, X, Image as ImageIcon, EyeOff } from 'feather-icons-react';
import ImageCropper from './ImageCropper';
import Modal from './Modal';
import SthaniPortrait, { toRoman } from './SthaniPortrait';
import { Sthani, SthaniInput, sthaniService, sthaniImageUrl } from '../services/api';
import './SthaniManager.css';
import Select from './Select';

const KOVILAKAMS = ['Kadannamanna', 'Mankada', 'Ayiranazhi', 'Aripra'];
const OTHER = '__other__';

interface FormState {
  title: string;
  titleMl: string;
  name: string;
  kovilakamChoice: string;  // one of KOVILAKAMS, '' or OTHER
  kovilakamOther: string;
  since: string;
  description: string;
  isActive: boolean;
  image: string | null;     // new data URL to upload
  removeImage: boolean;
}

const emptyForm: FormState = {
  title: '', titleMl: '', name: '', kovilakamChoice: '', kovilakamOther: '',
  since: '', description: '', isActive: true, image: null, removeImage: false,
};

const formFrom = (sthani: Sthani): FormState => ({
  title: sthani.title,
  titleMl: sthani.titleMl || '',
  name: sthani.name,
  kovilakamChoice: !sthani.house ? '' : KOVILAKAMS.includes(sthani.house) ? sthani.house : OTHER,
  kovilakamOther: sthani.house && !KOVILAKAMS.includes(sthani.house) ? sthani.house : '',
  since: sthani.since ? String(sthani.since) : '',
  description: sthani.description || '',
  isActive: sthani.isActive !== false,
  image: null,
  removeImage: false,
});

const errorMessage = (error: any, fallback: string) => error?.response?.data?.message || fallback;

/** Admin tool to add, edit, reorder and remove the sthanis shown on the landing page. */
const SthaniManager: React.FC = () => {
  const [items, setItems] = useState<Sthani[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<Sthani | 'new' | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [formError, setFormError] = useState('');
  const [cropSource, setCropSource] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await sthaniService.listAll();
      setItems(response.data.sthanis || []);
    } catch (err) {
      setError(errorMessage(err, 'Could not load the sthanis'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const openNew = () => { setForm(emptyForm); setFormError(''); setEditing('new'); setFormOpen(true); };
  const openEdit = (sthani: Sthani) => { setForm(formFrom(sthani)); setFormError(''); setEditing(sthani); setFormOpen(true); };
  const closeForm = () => { if (!busy && !cropSource) setFormOpen(false); };

  const update = <K extends keyof FormState>(key: K, value: FormState[K]) => setForm(current => ({ ...current, [key]: value }));

  const onPickFile = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setFormError('Choose a JPG, PNG or WEBP image.');
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      setFormError('That image is too large. Choose one under 15 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setCropSource(String(reader.result));
    reader.readAsDataURL(file);
  };

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    const kovilakam = form.kovilakamChoice === OTHER ? form.kovilakamOther.trim() : form.kovilakamChoice;
    if (!form.title.trim()) { setFormError('Enter the position (title).'); return; }
    if (!form.name.trim()) { setFormError('Enter the name of the position holder.'); return; }
    if (form.kovilakamChoice === OTHER && !kovilakam) { setFormError('Enter the kovilakam name.'); return; }
    if (form.since && !/^\d{4}$/.test(form.since.trim())) { setFormError('Enter the year as four digits, e.g. 2015.'); return; }

    const payload: SthaniInput = {
      title: form.title.trim(),
      titleMl: form.titleMl.trim(),
      name: form.name.trim(),
      house: kovilakam,
      since: form.since.trim(),
      description: form.description.trim(),
      isActive: form.isActive,
      ...(form.image ? { image: form.image } : form.removeImage ? { removeImage: true } : {}),
    };

    setBusy(true);
    setFormError('');
    try {
      if (editing === 'new') await sthaniService.create(payload);
      else if (editing) await sthaniService.update(editing._id, payload);
      setFormOpen(false);
      await load();
    } catch (err) {
      setFormError(errorMessage(err, 'Could not save. Please try again.'));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (sthani: Sthani) => {
    if (!window.confirm(`Remove ${sthani.name} (${sthani.title})? This also deletes their portrait.`)) return;
    setBusy(true);
    try {
      await sthaniService.remove(sthani._id);
      await load();
    } catch (err) {
      alert(errorMessage(err, 'Could not remove this sthani'));
    } finally {
      setBusy(false);
    }
  };

  const move = async (index: number, delta: number) => {
    const target = index + delta;
    if (target < 0 || target >= items.length) return;
    const reordered = [...items];
    [reordered[index], reordered[target]] = [reordered[target], reordered[index]];
    setItems(reordered);
    setBusy(true);
    try {
      const response = await sthaniService.reorder(reordered.map(item => item._id));
      setItems(response.data.sthanis);
    } catch (err) {
      alert(errorMessage(err, 'Could not change the order'));
      await load();
    } finally {
      setBusy(false);
    }
  };

  const existingImage = editing && editing !== 'new' ? sthaniImageUrl(editing) : null;
  const previewSrc = form.image || (form.removeImage ? null : existingImage);
  let visibleRank = 0;

  return (
    <div className="sm">
      <div className="sm-intro">
        <div>
          <h2 className="vk-display sm-intro__title">Sthanis</h2>
          <p className="sm-intro__text">Position holders shown on the home page, in this order.</p>
        </div>
        <button type="button" className="vk-btn vk-btn--sm" onClick={openNew} disabled={busy}><Plus size={16} />Add</button>
      </div>

      {loading ? (
        <p className="sm-state">Loading…</p>
      ) : error ? (
        <div className="sm-state sm-state--error">
          <p>{error}</p>
          <button type="button" className="vk-btn vk-btn--ghost vk-btn--sm" onClick={() => void load()}>Try again</button>
        </div>
      ) : items.length === 0 ? (
        <div className="sm-empty">
          <p className="vk-display">No sthanis yet</p>
          <p>Add the first position holder with their portrait, position and kovilakam.</p>
          <button type="button" className="vk-btn vk-btn--sm" onClick={openNew}><Plus size={16} />Add a sthani</button>
        </div>
      ) : (
        <ol className="sm-list">
          {items.map((sthani, index) => {
            const hidden = sthani.isActive === false;
            if (!hidden) visibleRank += 1;
            return (
              <li key={sthani._id} className={`sm-item vk-card${hidden ? ' is-hidden' : ''}`}>
                <SthaniPortrait sthani={sthani} className="sm-item__portrait" />
                <div className="sm-item__body">
                  <span className="sm-item__rank">{hidden ? <><EyeOff size={12} /> Hidden</> : `No. ${toRoman(visibleRank)}`}</span>
                  <span className="sm-item__title">{sthani.title}{sthani.titleMl && <span className="vk-ml"> · {sthani.titleMl}</span>}</span>
                  <span className="vk-display sm-item__name">{sthani.name}</span>
                  {sthani.house && <span className="sm-item__meta">{sthani.house}{sthani.since ? ` · since ${sthani.since}` : ''}</span>}
                </div>
                <div className="sm-item__actions">
                  <button type="button" className="sm-mini" onClick={() => void move(index, -1)} disabled={busy || index === 0} aria-label={`Move ${sthani.name} up`}><ArrowUp size={15} /></button>
                  <button type="button" className="sm-mini" onClick={() => void move(index, 1)} disabled={busy || index === items.length - 1} aria-label={`Move ${sthani.name} down`}><ArrowDown size={15} /></button>
                  <button type="button" className="sm-mini" onClick={() => openEdit(sthani)} disabled={busy} aria-label={`Edit ${sthani.name}`}><Edit2 size={15} /></button>
                  <button type="button" className="sm-mini sm-mini--danger" onClick={() => void remove(sthani)} disabled={busy} aria-label={`Remove ${sthani.name}`}><Trash2 size={15} /></button>
                </div>
              </li>
            );
          })}
        </ol>
      )}

      {editing && (
        <Modal open={formOpen} onClose={closeForm} labelledBy="sthani-form-title" className="sm-form-panel" closeOnBackdrop={!busy}>
          <form className="sm-form" onSubmit={save} noValidate>
            <div className="sm-form__head">
              <h3 id="sthani-form-title" className="vk-display">{editing === 'new' ? 'Add a sthani' : 'Edit sthani'}</h3>
              <button type="button" className="vk-icon-btn" onClick={closeForm} aria-label="Close"><X size={16} /></button>
            </div>

            <div className="sm-photo">
              <SthaniPortrait sthani={{ name: form.name || 'New sthani', imagePath: null }} src={previewSrc} colour className="sm-photo__portrait" />
              <div className="sm-photo__actions">
                <span className="vk-label">Portrait</span>
                <button type="button" className="vk-btn vk-btn--ghost vk-btn--sm" onClick={() => fileInput.current?.click()}>
                  <ImageIcon size={15} />{previewSrc ? 'Change photo' : 'Upload photo'}
                </button>
                {previewSrc && (
                  <button type="button" className="sm-link" onClick={() => setForm(current => ({ ...current, image: null, removeImage: !!existingImage }))}>
                    Remove photo
                  </button>
                )}
                <p className="sm-hint">A portrait photo works best. You can crop it after choosing.</p>
                <input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={onPickFile} />
              </div>
            </div>

            <label className="vk-label" htmlFor="sthani-title">Position *</label>
            <input id="sthani-title" className="vk-field" value={form.title} onChange={e => update('title', e.target.value)} placeholder="e.g. Valiya Thampuran" maxLength={120} />

            <label className="vk-label sm-gap" htmlFor="sthani-title-ml">Position in Malayalam</label>
            <input id="sthani-title-ml" className="vk-field vk-ml" lang="ml" value={form.titleMl} onChange={e => update('titleMl', e.target.value)} placeholder="ഉദാ. വലിയ തമ്പുരാൻ" maxLength={120} />

            <label className="vk-label sm-gap" htmlFor="sthani-name">Name *</label>
            <input id="sthani-name" className="vk-field" value={form.name} onChange={e => update('name', e.target.value)} placeholder="Full name of the position holder" maxLength={160} />

            <label className="vk-label sm-gap" htmlFor="sthani-kovilakam">Kovilakam (ancestral house)</label>
            <Select
              id="sthani-kovilakam"
              className="vk-field"
              aria-label="Kovilakam"
              value={form.kovilakamChoice}
              onChange={value => update('kovilakamChoice', value)}
              options={[{ value: '', label: 'Not specified' }, ...KOVILAKAMS.map(name => ({ value: name, label: name })), { value: OTHER, label: 'Other…' }]}
            />
            {form.kovilakamChoice === OTHER && (
              <input className="vk-field sm-gap-sm" value={form.kovilakamOther} onChange={e => update('kovilakamOther', e.target.value)} placeholder="Kovilakam name" maxLength={80} aria-label="Kovilakam name" />
            )}

            <label className="vk-label sm-gap" htmlFor="sthani-since">Holding the position since</label>
            <input id="sthani-since" className="vk-field" inputMode="numeric" value={form.since} onChange={e => update('since', e.target.value.replace(/[^\d]/g, '').slice(0, 4))} placeholder="Year, e.g. 2015" />

            <label className="vk-label sm-gap" htmlFor="sthani-description">About</label>
            <textarea id="sthani-description" className="vk-field" rows={4} value={form.description} onChange={e => update('description', e.target.value)} placeholder="A short note shown when someone opens this sthani on the home page" maxLength={2000} />

            <label className="sm-switch">
              <input type="checkbox" checked={form.isActive} onChange={e => update('isActive', e.target.checked)} />
              <span className="sm-switch__track" aria-hidden="true" />
              <span>Show on the home page</span>
            </label>

            {formError && <p className="sm-form__error" role="alert">{formError}</p>}

            <div className="sm-form__actions">
              <button type="button" className="vk-btn vk-btn--ghost" onClick={closeForm} disabled={busy}>Cancel</button>
              <button type="submit" className="vk-btn" disabled={busy}>{busy ? 'Saving…' : editing === 'new' ? 'Add sthani' : 'Save changes'}</button>
            </div>
          </form>
        </Modal>
      )}

      {cropSource && (
        <ImageCropper
          imageSrc={cropSource}
          aspect={4 / 5}
          cropShape="rect"
          maxSize={900}
          quality={0.82}
          onCancel={() => setCropSource(null)}
          onCropComplete={image => { setForm(current => ({ ...current, image, removeImage: false })); setCropSource(null); }}
        />
      )}
    </div>
  );
};

export default SthaniManager;
