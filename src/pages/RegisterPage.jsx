import { useRef, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { BrandMark } from '../components/ui/BrandMark.jsx';
import { IconSwap } from '../components/ui/IconSwap.jsx';
import { SuccessCheck } from '../components/ui/SuccessCheck.jsx';
import { Spinner } from '../components/ui/Spinner.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { triggerErrorShake } from '../lib/motion.js';
import { validateAuthCredentials } from '../lib/validators.js';

export function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const cardRef = useRef(null);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    const validationError = validateAuthCredentials({
      email,
      password,
      confirmPassword,
      requireConfirm: true,
    });
    if (validationError) {
      setError(validationError);
      triggerErrorShake(cardRef.current);
      return;
    }

    setSubmitting(true);
    setError('');
    setSuccessMsg('');
    try {
      const result = await register(email, password);
      if (result.needsEmailConfirmation) {
        setSuccessMsg(
          'Pendaftaran berhasil. Periksa inbox email Anda untuk konfirmasi sebelum masuk.'
        );
      } else if (result.previewRegistered) {
        setSuccessMsg('Akun pratinjau dibuat. Silakan masuk melalui halaman Login.');
      } else {
        navigate('/', { replace: true });
      }
    } catch (err) {
      setError(err.message || 'Gagal mendaftar akun.');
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
            Buat akun keuangan pribadi Anda
          </p>
        </div>

        <section ref={cardRef} className="card">
          <h1 style={{ margin: '0 0 14px', fontSize: 19, fontWeight: 700 }}>Daftar Akun</h1>

          {error && (
            <div className="alert alert--danger" role="alert" style={{ marginBottom: 14 }}>
              {error}
            </div>
          )}

          {successMsg && (
            <div className="alert alert--success" role="status" style={{ marginBottom: 14 }}>
              <SuccessCheck size={18} color="var(--color-success)" />
              <span>{successMsg}</span>
            </div>
          )}

          <form className="form-stack" onSubmit={handleSubmit} noValidate>
            <div className="field">
              <label className="field__label" htmlFor="reg-email">
                Email
              </label>
              <input
                id="reg-email"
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
              <label className="field__label" htmlFor="reg-password">
                Password (minimal 6 karakter)
              </label>
              <div className="field__input-wrap">
                <input
                  id="reg-password"
                  className="field__input"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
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
            </div>

            <div className="field">
              <label className="field__label" htmlFor="reg-confirm">
                Konfirmasi Password
              </label>
              <input
                id="reg-confirm"
                className="field__input"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                placeholder="Ulangi password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
              />
            </div>

            <button
              type="submit"
              className="btn btn--primary btn--full t-press t-focus-ring"
              disabled={submitting}
            >
              {submitting && <Spinner size={16} label="Mendaftarkan" />}
              <span>{submitting ? 'Mendaftarkan...' : 'Daftar'}</span>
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
          Sudah punya akun?{' '}
          <Link to="/login" className="t-focus-ring" style={{ fontWeight: 600 }}>
            Masuk
          </Link>
        </p>
      </main>
    </div>
  );
}
