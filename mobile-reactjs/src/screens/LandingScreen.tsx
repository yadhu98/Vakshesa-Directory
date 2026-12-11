import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { X, ArrowRight } from 'feather-icons-react';
import ThemeToggle from '../components/ThemeToggle';
import Modal from '../components/Modal';
import SthaniPortrait, { toRoman } from '../components/SthaniPortrait';
import { Kovilakam, kovilakamImageUrl, kovilakamService, Sthani, sthaniService } from '../services/api';
import './LandingScreen.css';

const FALLBACK_KOVILAKAMS: Kovilakam[] = ['Kadannamanna', 'Mankada', 'Ayiranazhi', 'Aripra']
  .map((name, order) => ({ _id: name, name, nameMl: '', description: '', order, imagePath: null }));

const isSignedIn = () => !!localStorage.getItem('authToken') && !!localStorage.getItem('userData');

/** Sunburst rays and dotted arcs, a monochrome echo of the crest's halo. */
const Halo = () => {
  const rays = Array.from({ length: 37 }, (_, index) => {
    const angle = Math.PI + (index / 36) * Math.PI;
    return { x1: 300 + Math.cos(angle) * 150, y1: 300 + Math.sin(angle) * 150, x2: 300 + Math.cos(angle) * 292, y2: 300 + Math.sin(angle) * 292 };
  });
  return (
    <svg className="lp-halo" viewBox="0 0 600 320" aria-hidden="true">
      {rays.map((ray, index) => <line key={index} {...ray} />)}
      <path className="lp-halo__arc" d="M 40 300 A 260 260 0 0 1 560 300" />
      <path className="lp-halo__arc" d="M 95 300 A 205 205 0 0 1 505 300" />
    </svg>
  );
};

const LandingScreen: React.FC = () => {
  const signedIn = isSignedIn();
  const [sthanis, setSthanis] = useState<Sthani[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [selected, setSelected] = useState<Sthani | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [kovilakams, setKovilakams] = useState<Kovilakam[]>(FALLBACK_KOVILAKAMS);
  const [house, setHouse] = useState<Kovilakam | null>(null);
  const [houseOpen, setHouseOpen] = useState(false);
  const sthaniSection = useRef<HTMLElement>(null);

  useEffect(() => {
    let cancelled = false;
    sthaniService.list()
      .then(response => { if (!cancelled) setSthanis(response.data.sthanis || []); })
      .catch(() => { if (!cancelled) { setSthanis([]); setLoadError(true); } });
    kovilakamService.list()
      .then(response => { if (!cancelled && response.data.kovilakams?.length) setKovilakams(response.data.kovilakams); })
      .catch(() => undefined);
    return () => { cancelled = true; };
  }, []);

  const primaryCta = signedIn
    ? <Link to="/directory" className="vk-btn">Open the directory <ArrowRight size={16} aria-hidden="true" /></Link>
    : <Link to="/login" className="vk-btn">Sign in <ArrowRight size={16} aria-hidden="true" /></Link>;

  return (
    <div className="lp">
      <header className="lp-top">
        <Link to="/" className="lp-top__brand" aria-label="Vakshesa home">
          <span className="lp-top__mark"><img src="/vakshesa-mark.png" alt="" /></span>
          <span className="lp-top__word">Vakshesa</span>
        </Link>
        <div className="lp-top__actions">
          <ThemeToggle />
          {signedIn
            ? <Link to="/directory" className="vk-btn vk-btn--sm">Directory</Link>
            : <Link to="/login" className="vk-btn vk-btn--sm">Sign in</Link>}
        </div>
      </header>

      <main>
        {/* ---------- Hero ---------- */}
        <section className="lp-hero">
          <div className="lp-hero__emblem vk-rise">
            <Halo />
            <div className="lp-hero__plate vk-crest-plate">
              <img src="/vakshesa-login-crest.png" alt="Crest of Sri Vallabha Kshema Samithi, 1995" />
            </div>
          </div>

          <p className="lp-hero__society vk-rise" style={{ animationDelay: '0.08s' }}>
            <span className="vk-ml">ശ്രീ വല്ലഭ ക്ഷേമസമിതി</span>
            <span className="lp-dot" aria-hidden="true" />
            <span>Est. 1995</span>
          </p>

          <h1 className="lp-hero__title vk-display vk-rise" style={{ animationDelay: '0.14s' }}>Vakshesa</h1>
          <p className="lp-hero__subtitle vk-rise" style={{ animationDelay: '0.2s' }}>Family Directory</p>

          <p className="lp-hero__lede vk-rise" style={{ animationDelay: '0.26s' }}>
            A living record of one family: its kovilakams, its generations, and the sthanis who carry its traditions forward.
          </p>

          <div className="lp-hero__ctas vk-rise" style={{ animationDelay: '0.32s' }}>
            {primaryCta}
            <button type="button" className="vk-btn vk-btn--ghost" onClick={() => sthaniSection.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>
              Meet the Sthanis
            </button>
          </div>
        </section>

        {/* ---------- Sthanis ---------- */}
        <section className="lp-section" id="sthanis" ref={sthaniSection} aria-labelledby="sthanis-heading">
          <div className="lp-section__head">
            <span className="vk-eyebrow vk-eyebrow--both"><span className="vk-ml lp-eyebrow-ml">സ്ഥാനികൾ</span></span>
            <h2 id="sthanis-heading" className="vk-display lp-section__title">The Sthanis</h2>
            <p className="lp-section__lede">The position holders of the royal family, who represent its kovilakams and keep its customs.</p>
          </div>

          {sthanis === null ? (
            <div className="lp-sthanis" aria-busy="true" aria-label="Loading sthanis">
              {Array.from({ length: 4 }, (_, index) => (
                <div key={index} className="lp-sthani lp-sthani--skeleton">
                  <div className="vk-portrait" />
                  <span className="lp-skel lp-skel--sm" />
                  <span className="lp-skel" />
                </div>
              ))}
            </div>
          ) : sthanis.length === 0 ? (
            <div className="lp-empty">
              <p className="vk-display">{loadError ? 'The sthanis could not be loaded right now.' : 'The sthanis will be introduced here soon.'}</p>
              {loadError && <button type="button" className="vk-btn vk-btn--ghost vk-btn--sm" onClick={() => window.location.reload()}>Try again</button>}
            </div>
          ) : (
            <ol className="lp-sthanis">
              {sthanis.map((sthani, index) => (
                <li key={sthani._id} className="lp-sthani vk-rise" style={{ animationDelay: `${Math.min(index, 8) * 0.06}s` }}>
                  <button type="button" className="lp-sthani__button" onClick={() => { setSelected(sthani); setDetailOpen(true); }} aria-label={`${sthani.title}: ${sthani.name}. View details`}>
                    <SthaniPortrait sthani={sthani} numeral={toRoman(index + 1)} />
                    {/* Always rendered so every card's lines align, with or without a Malayalam title */}
                    <span className="lp-sthani__title-ml vk-ml" aria-hidden={!sthani.titleMl}>{sthani.titleMl || '\u00a0'}</span>
                    <span className="lp-sthani__title">{sthani.title}</span>
                    <span className="lp-sthani__name vk-display">{sthani.name}</span>
                    {(sthani.house || sthani.since) && (
                      <span className="lp-sthani__meta">
                        {sthani.house}
                        {sthani.house && sthani.since && <span className="lp-dot" aria-hidden="true" />}
                        {sthani.since && `Since ${sthani.since}`}
                      </span>
                    )}
                  </button>
                </li>
              ))}
            </ol>
          )}
        </section>

        <div className="vk-ornament lp-ornament" aria-hidden="true">◆</div>

        {/* ---------- Houses ---------- */}
        <section className="lp-section lp-section--tight" aria-labelledby="houses-heading">
          <div className="lp-section__head">
            <span className="vk-eyebrow vk-eyebrow--both">The Kovilakams</span>
            <h2 id="houses-heading" className="vk-display lp-section__title">Four kovilakams, one family</h2>
            <p className="lp-section__lede">The ancestral houses every member of Vakshesa traces back to.</p>
          </div>
          <ul className="lp-houses">
            {kovilakams.map((item, index) => {
              const photo = kovilakamImageUrl(item);
              return (
                <li key={item._id} className="lp-house vk-rise" style={{ animationDelay: `${Math.min(index, 8) * 0.05}s` }}>
                  <button type="button" className="lp-house__button" onClick={() => { setHouse(item); setHouseOpen(true); }} aria-label={`${item.name}. View details`}>
                    <span className={`lp-house__photo${photo ? '' : ' lp-house__photo--empty'}`}>
                      {photo && <img src={photo} alt="" loading="lazy" />}
                      <span className="lp-house__numeral vk-display">{toRoman(index + 1)}</span>
                    </span>
                    <span className="lp-house__name vk-display">{item.name}</span>
                    {item.nameMl && <span className="lp-house__name-ml vk-ml">{item.nameMl}</span>}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>

        {/* ---------- Closing call to action ---------- */}
        <section className="lp-invite">
          <span className="vk-eyebrow vk-eyebrow--both lp-invite__eyebrow">Members only</span>
          <h2 className="vk-display lp-invite__title">Find your family, across every generation.</h2>
          <p className="lp-invite__text">
            Search the directory, trace how you are related, and keep up with announcements and events.
            Membership is by invitation from an existing member.
          </p>
          {signedIn
            ? <Link to="/directory" className="vk-btn lp-invite__btn">Open the directory</Link>
            : <Link to="/login" className="vk-btn lp-invite__btn">Sign in to the directory</Link>}
        </section>
      </main>

      <footer className="lp-footer">
        <span className="lp-footer__mark vk-crest-plate"><img src="/vakshesa-mark.png" alt="" /></span>
        <p><span className="vk-ml">ശ്രീ വല്ലഭ ക്ഷേമസമിതി</span> · Sri Vallabha Kshema Samithi</p>
        <p className="lp-footer__small">© {new Date().getFullYear()} Vakshesa Family Directory</p>
      </footer>

      {house && (
        <Modal open={houseOpen} onClose={() => setHouseOpen(false)} labelledBy="house-detail-name" className="lp-house-modal">
          <button type="button" className="vk-icon-btn lp-modal__close" onClick={() => setHouseOpen(false)} aria-label="Close"><X size={16} /></button>
          {kovilakamImageUrl(house)
            ? <img className="lp-house-modal__photo" src={kovilakamImageUrl(house) as string} alt={`${house.name} Kovilakam`} />
            : <div className="lp-house-modal__photo lp-house__photo--empty" />}
          <div className="lp-house-modal__body">
            <span className="vk-eyebrow">Kovilakam</span>
            <h3 id="house-detail-name" className="vk-display lp-modal__name">{house.name}</h3>
            {house.nameMl && <p className="lp-sthani__title-ml vk-ml">{house.nameMl}</p>}
            {house.description && <p className="lp-modal__text">{house.description}</p>}
          </div>
        </Modal>
      )}

      {selected && (
        <Modal open={detailOpen} onClose={() => setDetailOpen(false)} labelledBy="sthani-detail-name" className="lp-modal__card">
            <button type="button" className="vk-icon-btn lp-modal__close" onClick={() => setDetailOpen(false)} aria-label="Close"><X size={16} /></button>
            <SthaniPortrait sthani={selected} colour className="lp-modal__portrait" />
            <div className="lp-modal__body">
              {selected.titleMl && <p className="lp-sthani__title-ml vk-ml">{selected.titleMl}</p>}
              <p className="lp-sthani__title">{selected.title}</p>
              <h3 id="sthani-detail-name" className="vk-display lp-modal__name">{selected.name}</h3>
              {(selected.house || selected.since) && (
                <p className="lp-sthani__meta">
                  {selected.house}
                  {selected.house && selected.since && <span className="lp-dot" aria-hidden="true" />}
                  {selected.since && `Since ${selected.since}`}
                </p>
              )}
              {selected.description && <p className="lp-modal__text">{selected.description}</p>}
            </div>
        </Modal>
      )}
    </div>
  );
};

export default LandingScreen;
