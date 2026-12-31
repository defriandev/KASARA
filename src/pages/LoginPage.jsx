import { useRef, useState } from 'react';
import { Eye, EyeOff, Info } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { BrandMark } from '../components/ui/BrandMark.jsx';
import { IconSwap } from '../components/ui/IconSwap.jsx';
import { Spinner } from '../components/ui/Spinner.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { triggerErrorShake } from '../lib/motion.js';
import { validateAuthCredentials } from '../lib/validators.js';

export function LoginPage() {
  const { login, showPreviewBanner } = useAuth();
  const navigate = useNavigate();
  const cardRef = useRef(null);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    const validationError = validateAuthCredentials({ email, password });
    if (validationError) {
      setError(validationError);
      triggerErrorShake(cardRef.current);
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      await login(email, password);
      navigate('/', { replace: true });
    } catch (err) {
      setError(err.message || 'Gagal masuk ke akun.');
      triggerErrorShake(cardRef.current);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="app-shell">
      <main className="app-main app-main--no-nav" style={{ justifyContent: 'center' }}>
        <div style={{ textAlign: 'center', marginBottom: 6 }}>
          <div style={{ display: 'flex', justifyContent: 'center' }}>
            <BrandMark size="lg" />
          </div>
          <p style={{ margin: '8px 0 0', fontSize: 13, color: 'var(--color-text-muted)' }}>
            Kelola Keuangan, Kendalikan Masa Depan.
          </p>
        </div>

        {showPreviewBanner && (
          <div className="alert alert--info" role="status">
            <Info size={16} strokeWidth={2} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
            <span>
              <strong>Mode Pratinjau UI (Phase 3):</strong> Supabase belum dikonfigurasi.
              Masukkan email apa saja dan password minimal 6 karakter untuk meninjau aplikasi.
            </span>
          </div>
        )}

        <section ref={cardRef} className="card">
          <h1 style={{ margin: '0 0 14px', fontSize: 19, fontWeight: 700 }}>
            Masuk ke Akun
          </h1>

          {error && (
            <div className="alert alert--danger" role="alert" style={{ marginBottom: 14 }}>
              {error}
            </div>
          )}

          <form className="form-stack" onSubmit={handleSubmit} noValidate>
            <div className="field">
              <label className="field__label" htmlFor="login-email">
                Email
              </label>
              <input
                id="login-email"
                className="field__input"
                type="email"
                autoComplete="email"
                placeholder="nama@email.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>

            <div className="field">
              <label className="field__label" htmlFor="login-password">
                Password
              </label>
              <div className="field__input-wrap">
                <input
                  id="login-password"
                  className="field__input"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="Minimal 6 karakter"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
                <button
                  type="button"
                  className="icon-btn field__input-action t-press t-press--icon t-focus-ring"
                  aria-label={showPassword ? 'Sembunyikan password' : 'Lihat password'}
                  onClick={() => setShowPassword((prev) => !prev)}
                >
                  <IconSwap
                    active={showPassword}
                    iconA={<Eye size={18} aria-hidden="true" />}
                    iconB={<EyeOff size={18} aria-hidden="true" />}
                  />
                </button>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <Link to="/forgot-password" className="link-btn t-focus-ring">
                  Lupa password?
                </Link>
              </div>
            </div>

            <button
              type="submit"
              className="btn btn--primary btn--full t-press t-focus-ring"
              disabled={submitting}
            >
              {submitting && <Spinner size={16} label="Memproses" />}
              <span>{submitting ? 'Memproses...' : 'Masuk'}</span>
            </button>
          </form>
        </section>

        <p
          style={{
            textAlign: 'center',
            fontSize: 14,
            color: 'var(--color-text-muted)',
            margin: 0,
          }}
        >
          Belum punya akun?{' '}
          <Link to="/register" className="t-focus-ring" style={{ fontWeight: 600 }}>
            Daftar Sekarang
          </Link>
        </p>
      </main>
    </div>
  );
}
