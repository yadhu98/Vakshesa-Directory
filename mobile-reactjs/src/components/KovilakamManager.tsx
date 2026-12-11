import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowUp, ArrowDown, Edit2, Trash2, Plus, X, Image as ImageIcon, EyeOff } from 'feather-icons-react';
import ImageCropper from './ImageCropper';
import Modal from './Modal';
import { toRoman } from './SthaniPortrait';
import { Kovilakam, kovilakamImageUrl, KovilakamInput, kovilakamService } from '../services/api';
import './SthaniManager.css';

interface FormState {
  name: string;
  nameMl: string;
  description: string;
  isActive: boolean;
  image: string | null;
  removeImage: boolean;
}

const emptyForm: FormState = { name: '', nameMl: '', description: '', isActive: true, image: null, removeImage: false };

const errorMessage = (error: any, fallback: string) => error?.response?.data?.message || fallback;

/** Landscape photo tile used in the admin list and form preview. */
const HousePhoto: React.FC<{ src: string | null; name: string; className?: string }> = ({ src, name, className = '' }) => (
  <div className={`km-photo ${className}`}>
    {src ? <img src={src} alt={`${name} Kovilakam`} /> : <span className="km-photo__empty"><ImageIcon size={18} /></span>}
  </div>
);

/** Admin tool for the kovilakams (ancestral houses) shown on the home page. */
const KovilakamManager: React.FC = () => {
  const [items, setItems] = useState<Kovilakam[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<Kovilakam | 'new' | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [formError, setFormError] = useState('');
  const [cropSource, setCropSource] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setItems((await kovilakamService.listAll()).data.kovilakams || []);
    } catch (err) {
      setError(errorMessage(err, 'Could not load the kovilakams'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const openNew = () => { setForm(emptyForm); setFormError(''); setEditing('new'); setFormOpen(true); };
  const openEdit = (item: Kovilakam) => {
    setForm({ name: item.name, nameMl: item.nameMl, description: item.description, isActive: item.isActive !== false, image: null, removeImage: false });
    setFormError('');
    setEditing(item);
    setFormOpen(true);
  };
  const closeForm = () => { if (!busy && !cropSource) setFormOpen(false); };
  const update = <K extends keyof FormState>(key: K, value: FormState[K]) => setForm(current => ({ ...current, [key]: value }));

  const onPickFile = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) { setFormError('Choose a JPG, PNG or WEBP image.'); return; }
    const reader = new FileReader();
    reader.onload = () => setCropSource(String(reader.result));
    reader.readAsDataURL(file);
  };

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!form.name.trim()) { setFormError('Enter the kovilakam name.'); return; }
    const payload: KovilakamInput = {
      name: form.name.trim(),
      nameMl: form.nameMl.trim(),
      description: form.description.trim(),
      isActive: form.isActive,
      ...(form.image ? { image: form.image } : form.removeImage ? { removeImage: true } : {}),
    };
    setBusy(true);
    setFormError('');
    try {
      if (editing === 'new') await kovilakamService.create(payload);
      else if (editing) await kovilakamService.update(editing._id, payload);
      setFormOpen(false);
      await load();
    } catch (err) {
      setFormError(errorMessage(err, 'Could not save. Please try again.'));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (item: Kovilakam) => {
    if (!window.confirm(`Remove ${item.name} from the home page? Members' saved house is not changed.`)) return;
    setBusy(true);
    try { await kovilakamService.remove(item._id); await load(); }
    catch (err) { alert(errorMessage(err, 'Could not remove this kovilakam')); }
    finally { setBusy(false); }
  };

  const move = async (index: number, delta: number) => {
    const target = index + delta;
    if (target < 0 || target >= items.length) return;
    const reordered = [...items];
    [reordered[index], reordered[target]] = [reordered[target], reordered[index]];
    setItems(reordered);
    setBusy(true);
    try { setItems((await kovilakamService.reorder(reordered.map(item => item._id))).data.kovilakams); }
    catch (err) { alert(errorMessage(err, 'Could not change the order')); await load(); }
    finally { setBusy(false); }
  };

  const existingImage = editing && editing !== 'new' ? kovilakamImageUrl(editing) : null;
  const previewSrc = form.image || (form.removeImage ? null : existingImage);
  let rank = 0;

  return (
    <div className="sm">
      <div className="sm-intro">
        <div>
          <h2 className="vk-display sm-intro__title">Kovilakams</h2>
          <p className="sm-intro__text">The ancestral houses on the home page. Tap edit to add a photo.</p>
        </div>
        <button type="button" className="vk-btn vk-btn--sm" onClick={openNew} disabled={busy}><Plus size={16} />Add</button>
      </div>

      {loading ? <p className="sm-state">Loading…</p> : error ? (
        <div className="sm-state sm-state--error"><p>{error}</p><button type="button" className="vk-btn vk-btn--ghost vk-btn--sm" onClick={() => void load()}>Try again</button></div>
      ) : (
        <ol className="sm-list">
          {items.map((item, index) => {
            const hidden = item.isActive === false;
            if (!hidden) rank += 1;
            return (
              <li key={item._id} className={`sm-item vk-card${hidden ? ' is-hidden' : ''}`}>
                <HousePhoto src={kovilakamImageUrl(item)} name={item.name} className="km-photo--thumb" />
                <div className="sm-item__body">
                  <span className="sm-item__rank">{hidden ? <><EyeOff size={12} /> Hidden</> : `No. ${toRoman(rank)}`}</span>
                  <span className="vk-display sm-item__name">{item.name}</span>
                  <span className="sm-item__meta">{item.nameMl ? <span className="vk-ml">{item.nameMl}</span> : item.imagePath ? 'Photo added' : 'No photo yet'}</span>
                </div>
                <div className="sm-item__actions">
                  <button type="button" className="sm-mini" onClick={() => void move(index, -1)} disabled={busy || index === 0} aria-label={`Move ${item.name} up`}><ArrowUp size={15} /></button>
                  <button type="button" className="sm-mini" onClick={() => void move(index, 1)} disabled={busy || index === items.length - 1} aria-label={`Move ${item.name} down`}><ArrowDown size={15} /></button>
                  <button type="button" className="sm-mini" onClick={() => openEdit(item)} disabled={busy} aria-label={`Edit ${item.name}`}><Edit2 size={15} /></button>
                  <button type="button" className="sm-mini sm-mini--danger" onClick={() => void remove(item)} disabled={busy} aria-label={`Remove ${item.name}`}><Trash2 size={15} /></button>
                </div>
              </li>
            );
          })}
        </ol>
      )}

      {editing && (
        <Modal open={formOpen} onClose={closeForm} labelledBy="kovilakam-form-title" className="sm-form-panel" closeOnBackdrop={!busy}>
          <form className="sm-form" onSubmit={save} noValidate>
            <div className="sm-form__head">
              <h3 id="kovilakam-form-title" className="vk-display">{editing === 'new' ? 'Add a kovilakam' : `Edit ${editing.name}`}</h3>
              <button type="button" className="vk-icon-btn" onClick={closeForm} aria-label="Close"><X size={16} /></button>
            </div>

            <HousePhoto src={previewSrc} name={form.name || 'Kovilakam'} className="km-photo--preview" />
            <div className="km-photo-actions">
              <button type="button" className="vk-btn vk-btn--ghost vk-btn--sm" onClick={() => fileInput.current?.click()}>
                <ImageIcon size={15} />{previewSrc ? 'Change photo' : 'Upload photo'}
              </button>
              {previewSrc && <button type="button" className="sm-link" onClick={() => setForm(current => ({ ...current, image: null, removeImage: !!existingImage }))}>Remove photo</button>}
              <input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={onPickFile} />
            </div>

            <label className="vk-label sm-gap" htmlFor="kovilakam-name">Name *</label>
            <input id="kovilakam-name" className="vk-field" value={form.name} onChange={e => update('name', e.target.value)} placeholder="e.g. Kadannamanna" maxLength={80} />

            <label className="vk-label sm-gap" htmlFor="kovilakam-name-ml">Name in Malayalam</label>
            <input id="kovilakam-name-ml" className="vk-field vk-ml" lang="ml" value={form.nameMl} onChange={e => update('nameMl', e.target.value)} placeholder="ഉദാ. കടന്നമണ്ണ കോവിലകം" maxLength={120} />

            <label className="vk-label sm-gap" htmlFor="kovilakam-description">About</label>
            <textarea id="kovilakam-description" className="vk-field" rows={3} value={form.description} onChange={e => update('description', e.target.value)} placeholder="A line or two about the kovilakam (optional)" maxLength={1000} />

            <label className="sm-switch">
              <input type="checkbox" checked={form.isActive} onChange={e => update('isActive', e.target.checked)} />
              <span className="sm-switch__track" aria-hidden="true" />
              <span>Show on the home page</span>
            </label>

            {formError && <p className="sm-form__error" role="alert">{formError}</p>}
            <div className="sm-form__actions">
              <button type="button" className="vk-btn vk-btn--ghost" onClick={closeForm} disabled={busy}>Cancel</button>
              <button type="submit" className="vk-btn" disabled={busy}>{busy ? 'Saving…' : editing === 'new' ? 'Add kovilakam' : 'Save changes'}</button>
            </div>
          </form>
        </Modal>
      )}

      {cropSource && (
        <ImageCropper
          imageSrc={cropSource}
          aspect={4 / 3}
          cropShape="rect"
          maxSize={1400}
          quality={0.82}
          onCancel={() => setCropSource(null)}
          onCropComplete={image => { setForm(current => ({ ...current, image, removeImage: false })); setCropSource(null); }}
        />
      )}
    </div>
  );
};

export default KovilakamManager;
