
import React, { useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { authService } from '../services/api';
import ThemeToggle from '../components/ThemeToggle';
import './LoginScreen.css';
import { ArrowLeft } from 'feather-icons-react';

const LoginScreen: React.FC = () => {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [playingIntro, setPlayingIntro] = useState(false);
  const [searchParams] = useSearchParams();
  const [error, setError] = useState(searchParams.get('expired') ? 'Your session has ended. Please sign in again.' : '');
  const videoRef = useRef<HTMLVideoElement>(null);
  const pendingCredentials = useRef<{ email: string; password: string } | null>(null);
  const loginInProgress = useRef(false);

  const completeLogin = async () => {
    const credentials = pendingCredentials.current;
    if (!credentials || loginInProgress.current) return;
    loginInProgress.current = true;
    pendingCredentials.current = null;
    if (videoRef.current) {
      videoRef.current.pause();
      videoRef.current.currentTime = 0;
      videoRef.current.load();
    }
    setError('');
    setLoading(true);
    setPlayingIntro(false);
    try {
      await authService.login(credentials.email, credentials.password);
      navigate('/directory', { replace: true });
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Login failed');
    } finally {
      setLoading(false);
      loginInProgress.current = false;
    }
  };

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();

    if (loading || playingIntro || pendingCredentials.current || loginInProgress.current) return;
    const identity = email.trim();
    if (!identity || !password) {
      setError('Please fill in all fields');
      return;
    }

    setError('');
    pendingCredentials.current = { email: identity, password };
    setPlayingIntro(true);
    const video = videoRef.current;
    if (!video) {
      void completeLogin();
      return;
    }

    video.currentTime = 0;
    video.play().catch(() => { void completeLogin(); });
  };

  const busy = loading || playingIntro;

  return (
    <div className="lg">
      <div className="lg-top">
        <Link to="/" className="vk-btn vk-btn--ghost vk-btn--sm"><ArrowLeft size={15} aria-hidden="true" /> Home</Link>
        <ThemeToggle />
      </div>

      <main className="lg-card vk-rise">
        <div className="lg-crest vk-crest-plate">
          <video
            ref={videoRef}
            src="/vakshesa-login-intro.mp4"
            poster="/vakshesa-login-crest.png"
            aria-label="Vakshesa family crest animation"
            playsInline
            preload="metadata"
            onEnded={() => { void completeLogin(); }}
            onError={() => { if (playingIntro) void completeLogin(); }}
          />
        </div>

        <span className="vk-eyebrow vk-eyebrow--both">Members' sign in</span>
        <h1 className="vk-display lg-title">Welcome back</h1>
        <p className="lg-subtitle">Vakshesa Family Directory</p>

        <form onSubmit={handleLogin} className="lg-form" noValidate>
          {error && <div className="lg-error" role="alert">{error}</div>}

          <label className="vk-label" htmlFor="login-identity">Email or phone number</label>
          <input
            id="login-identity"
            className="vk-field"
            type="text"
            autoComplete="username"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            placeholder="name@example.com or 98xxxxxxxx"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            disabled={busy}
          />

          <label className="vk-label lg-label-gap" htmlFor="login-password">Password</label>
          <input
            id="login-password"
            className="vk-field"
            type="password"
            autoComplete="current-password"
            placeholder="Your password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            disabled={busy}
          />

          <button type="submit" className="vk-btn lg-submit" disabled={busy}>
            {loading ? 'Signing in…' : playingIntro ? 'Opening…' : 'Continue'}
          </button>
        </form>

        <p className="lg-note">New here? Membership is by invitation. Ask a family member for an invite link.</p>
      </main>
    </div>
  );
};

export default LoginScreen;
