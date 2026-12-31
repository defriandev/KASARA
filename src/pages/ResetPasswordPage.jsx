import { useRef, useState } from 'react';
import { Eye, EyeOff, Info } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { BrandMark } from '../components/ui/BrandMark.jsx';
import { IconSwap } from '../components/ui/IconSwap.jsx';
import { SuccessCheck } from '../components/ui/SuccessCheck.jsx';
import { Spinner } from '../components/ui/Spinner.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { triggerErrorShake } from '../lib/motion.js';
import { validatePasswordUpdate } from '../lib/validators.js';

export function ResetPasswordPage() {
  const { user, loading, isPreviewMode, showPreviewBanner, updatePassword } = useAuth();
  const navigate = useNavigate();
  const cardRef = useRef(null);

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const hasValidRecoveryContext = isPreviewMode || Boolean(user);

  async function handleSubmit(event) {
    event.preventDefault();
    const validationError = validatePasswordUpdate({ password, confirmPassword });
    if (validationError) {
      setError(validationError);
      triggerErrorShake(cardRef.current);
      return;
    }

    setSubmitting(true);
    setError('');
    setSuccessMsg('');
    try {
      const result = await updatePassword(password);
      if (result.previewUpdated) {
        setSuccessMsg('Password pratinjau diperbarui. Silakan kembali ke halaman masuk.');
      } else {
        setSuccessMsg('Password berhasil diperbarui. Mengalihkan ke Dashboard...');
        window.setTimeout(() => {
          navigate('/', { replace: true });
        }, 900);
      }
    } catch (err) {
      setError(err.message || 'Gagal memperbarui password.');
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
            Buat password baru untuk akun Anda
          </p>
        </div>

        <section ref={cardRef} className="card">
          <h1 style={{ margin: '0 0 14px', fontSize: 19, fontWeight: 700 }}>
            Reset Password
          </h1>

          {loading ? (
            <div className="loading-box">
              <Spinner size={22} label="Memverifikasi tautan pemulihan" />
              <span>Memverifikasi tautan pemulihan...</span>
            </div>
          ) : !hasValidRecoveryContext ? (
            <div className="form-stack">
              <div className="alert alert--danger" role="alert">
                Tautan reset password tidak ditemukan atau sudah kedaluwarsa. Silakan minta
                tautan baru.
              </div>
              <Link to="/forgot-password" className="btn btn--primary btn--full t-press t-focus-ring">
                Minta Tautan Reset Baru
              </Link>
            </div>
          ) : (
            <>
              {showPreviewBanner && (
                <div className="alert alert--info" role="status" style={{ marginBottom: 14 }}>
                  <Info size={16} strokeWidth={2} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
                  <span>Mode Pratinjau UI: pembaruan password tidak disimpan ke server.</span>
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
                  <label className="field__label" htmlFor="reset-password">
                    Password Baru (minimal 6 karakter)
                  </label>
                  <div className="field__input-wrap">
                    <input
                      id="reset-password"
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
                  <label className="field__label" htmlFor="reset-confirm">
                    Konfirmasi Password Baru
                  </label>
                  <input
                    id="reset-confirm"
                    className="field__input"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    placeholder="Ulangi password baru"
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
                  {submitting && <Spinner size={16} label="Menyimpan" />}
                  <span>{submitting ? 'Menyimpan...' : 'Simpan Password Baru'}</span>
                </button>
              </form>
            </>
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
          <Link to="/login" className="t-focus-ring" style={{ fontWeight: 600 }}>
            Kembali ke Halaman Masuk
          </Link>
        </p>
      </main>
    </div>
  );
}
