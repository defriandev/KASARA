import { useRef, useState } from 'react';
import { ArrowLeft, Info } from 'lucide-react';
import { Link } from 'react-router-dom';
import { BrandMark } from '../components/ui/BrandMark.jsx';
import { SuccessCheck } from '../components/ui/SuccessCheck.jsx';
import { Spinner } from '../components/ui/Spinner.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { triggerErrorShake } from '../lib/motion.js';
import { validateEmailAddress } from '../lib/validators.js';

export function ForgotPasswordPage() {
  const { requestPasswordReset, isPreviewMode, showPreviewBanner } = useAuth();
  const cardRef = useRef(null);

  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    const emailError = validateEmailAddress(email);
    if (emailError) {
      setError(emailError);
      triggerErrorShake(cardRef.current);
      return;
    }

    setSubmitting(true);
    setError('');
    setSuccessMsg('');
    try {
      const result = await requestPasswordReset(email);
      if (result.previewResetRequested) {
        setSuccessMsg(
          'Mode Pratinjau UI: tautan reset tidak dikirim lewat email. Anda dapat menguji halaman atur ulang password lewat tautan di bawah.'
        );
      } else {
        setSuccessMsg(
          'Jika email terdaftar, tautan atur ulang password telah dikirim. Periksa inbox atau folder spam Anda.'
        );
      }
    } catch (err) {
      setError(err.message || 'Gagal mengirim tautan reset password.');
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
            Atur ulang password akun KASARA Anda
          </p>
        </div>

        <section ref={cardRef} className="card">
          <div className="page-header" style={{ marginBottom: 14 }}>
            <Link
              to="/login"
              className="icon-btn t-press t-press--icon t-focus-ring"
              aria-label="Kembali ke halaman masuk"
            >
              <ArrowLeft size={20} strokeWidth={2} aria-hidden="true" />
            </Link>
            <h1 style={{ margin: 0, fontSize: 19, fontWeight: 700 }}>Lupa Password</h1>
          </div>

          {showPreviewBanner && (
            <div className="alert alert--info" role="status" style={{ marginBottom: 14 }}>
              <Info size={16} strokeWidth={2} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
              <span>
                Mode Pratinjau UI aktif. Pengiriman email pemulihan memerlukan koneksi Supabase Auth.
              </span>
            </div>
          )}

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
              <label className="field__label" htmlFor="forgot-email">
                Email Terdaftar
              </label>
              <input
                id="forgot-email"
                className="field__input"
                type="email"
                autoComplete="email"
                placeholder="nama@email.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>

            <button
              type="submit"
              className="btn btn--primary btn--full t-press t-focus-ring"
              disabled={submitting}
            >
              {submitting && <Spinner size={16} label="Mengirim" />}
              <span>{submitting ? 'Mengirim...' : 'Kirim Tautan Reset'}</span>
            </button>
          </form>

          {isPreviewMode && successMsg && (
            <div style={{ marginTop: 12, textAlign: 'center' }}>
              <Link to="/reset-password" className="link-btn t-focus-ring">
                Buka Halaman Reset Password (Pratinjau)
              </Link>
            </div>
          )}
        </section>

        <p
          style={{
            textAlign: 'center',
            fontSize: 14,
            color: 'var(--color-text-muted)',
            margin: 0,
          }}
        >
          Ingat password Anda?{' '}
          <Link to="/login" className="t-focus-ring" style={{ fontWeight: 600 }}>
            Kembali Masuk
          </Link>
        </p>
      </main>
    </div>
  );
}
