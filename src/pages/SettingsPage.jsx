import { useEffect, useRef, useState } from 'react';
import {
  Download,
  Eye,
  EyeOff,
  KeyRound,
  LogOut,
  ShieldCheck,
  Smartphone,
  User,
} from 'lucide-react';
import { AppShell } from '../components/layout/AppShell.jsx';
import { ConfirmDialog } from '../components/ui/ConfirmDialog.jsx';
import { IconSwap } from '../components/ui/IconSwap.jsx';
import { Spinner } from '../components/ui/Spinner.jsx';
import { SuccessCheck } from '../components/ui/SuccessCheck.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { MAX_DISPLAY_NAME_LENGTH, SECURITY_PIN_LENGTH } from '../lib/constants.js';
import { triggerErrorShake } from '../lib/motion.js';
import { isIosSafari, isStandaloneMode } from '../lib/pwa.js';
import { supabase } from '../lib/supabase.js';
import {
  validateDisplayName,
  validatePasswordUpdate,
  validateSecurityPin,
} from '../lib/validators.js';
import {
  fetchSecurityPinStatus,
  setupSecurityPinWithPassword,
  verifySecurityPin,
} from '../services/securityPin.js';

export function SettingsPage() {
  const { user, profile, isPreviewMode, updateDisplayName, updatePassword, logout } = useAuth();
  const profileFormRef = useRef(null);
  const securityFormRef = useRef(null);

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [installPrompt, setInstallPrompt] = useState(null);
  const [standalone] = useState(() => isStandaloneMode());
  const [iosSafari] = useState(() => isIosSafari());

  // Display name state
  const [displayNameInput, setDisplayNameInput] = useState('');
  const [savingName, setSavingName] = useState(false);
  const [nameFeedback, setNameFeedback] = useState({ type: '', text: '' });

  // Security PIN + Password update state
  const [pinLoading, setPinLoading] = useState(true);
  const [hasPin, setHasPin] = useState(false);
  const [securityMode, setSecurityMode] = useState('setup_pin'); // 'setup_pin' | 'change_password'
  const [currentPassword, setCurrentPassword] = useState('');
  const [pinInput, setPinInput] = useState('');
  const [confirmPinInput, setConfirmPinInput] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [savingSecurity, setSavingSecurity] = useState(false);
  const [securityFeedback, setSecurityFeedback] = useState({ type: '', text: '' });

  useEffect(() => {
    setDisplayNameInput(profile?.display_name || '');
  }, [profile?.display_name]);

  useEffect(() => {
    let active = true;
    async function loadPinState() {
      setPinLoading(true);
      try {
        const status = await fetchSecurityPinStatus({
          userId: user?.id,
          client: isPreviewMode ? null : supabase,
        });
        if (!active) return;
        setHasPin(status.hasPin);
        setSecurityMode(status.hasPin ? 'change_password' : 'setup_pin');
      } catch {
        if (active) {
          setHasPin(false);
          setSecurityMode('setup_pin');
        }
      } finally {
        if (active) setPinLoading(false);
      }
    }
    loadPinState();
    return () => {
      active = false;
    };
  }, [user?.id, isPreviewMode]);

  useEffect(() => {
    function handleBeforeInstall(event) {
      event.preventDefault();
      setInstallPrompt(event);
    }

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    return () => window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
  }, []);

  async function handleInstallClick() {
    if (!installPrompt) return;
    await installPrompt.prompt();
    setInstallPrompt(null);
  }

  async function handleSaveDisplayName(event) {
    event.preventDefault();
    const validation = validateDisplayName(displayNameInput);
    if (validation.error) {
      setNameFeedback({ type: 'danger', text: validation.error });
      triggerErrorShake(profileFormRef.current);
      return;
    }

    setSavingName(true);
    setNameFeedback({ type: '', text: '' });
    try {
      await updateDisplayName(validation.value);
      setNameFeedback({ type: 'success', text: 'Nama panggilan berhasil diperbarui.' });
    } catch (err) {
      setNameFeedback({ type: 'danger', text: err.message || 'Gagal menyimpan nama.' });
      triggerErrorShake(profileFormRef.current);
    } finally {
      setSavingName(false);
    }
  }

  async function handleSetupOrResetPin(event) {
    event.preventDefault();
    if (!currentPassword) {
      setSecurityFeedback({ type: 'danger', text: 'Masukkan password akun Anda saat ini.' });
      triggerErrorShake(securityFormRef.current);
      return;
    }
    const pinError = validateSecurityPin({
      pin: pinInput,
      confirmPin: confirmPinInput,
      requireConfirm: true,
    });
    if (pinError) {
      setSecurityFeedback({ type: 'danger', text: pinError });
      triggerErrorShake(securityFormRef.current);
      return;
    }

    setSavingSecurity(true);
    setSecurityFeedback({ type: '', text: '' });
    try {
      await setupSecurityPinWithPassword({
        email: user?.email,
        currentPassword,
        pin: pinInput,
        client: isPreviewMode ? null : supabase,
      });
      setHasPin(true);
      setSecurityMode('change_password');
      setCurrentPassword('');
      setPinInput('');
      setConfirmPinInput('');
      setSecurityFeedback({
        type: 'success',
        text: 'PIN keamanan 6 digit aktif. Sekarang Anda bisa mengubah password memakai PIN.',
      });
    } catch (err) {
      setSecurityFeedback({
        type: 'danger',
        text: err.message || 'Gagal menyimpan PIN keamanan.',
      });
      triggerErrorShake(securityFormRef.current);
    } finally {
      setSavingSecurity(false);
    }
  }

  async function handleChangePasswordWithPin(event) {
    event.preventDefault();
    const pinError = validateSecurityPin({ pin: pinInput, requireConfirm: false });
    if (pinError) {
      setSecurityFeedback({ type: 'danger', text: pinError });
      triggerErrorShake(securityFormRef.current);
      return;
    }
    const passError = validatePasswordUpdate({
      password: newPassword,
      confirmPassword: confirmNewPassword,
    });
    if (passError) {
      setSecurityFeedback({ type: 'danger', text: passError });
      triggerErrorShake(securityFormRef.current);
      return;
    }

    setSavingSecurity(true);
    setSecurityFeedback({ type: '', text: '' });
    try {
      await verifySecurityPin({
        pin: pinInput,
        client: isPreviewMode ? null : supabase,
      });
      await updatePassword(newPassword);
      setPinInput('');
      setNewPassword('');
      setConfirmNewPassword('');
      setSecurityFeedback({
        type: 'success',
        text: 'Password berhasil diperbarui.',
      });
    } catch (err) {
      setSecurityFeedback({
        type: 'danger',
        text: err.message || 'Gagal memperbarui password.',
      });
      triggerErrorShake(securityFormRef.current);
    } finally {
      setSavingSecurity(false);
    }
  }

  async function handleLogout() {
    setBusy(true);
    setError('');
    try {
      await logout();
      setConfirmOpen(false);
    } catch (err) {
      setError(err.message || 'Gagal keluar dari akun.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <AppShell>
      <header className="page-header">
        <h1>Pengaturan</h1>
      </header>

      {error && (
        <div className="alert alert--danger" role="alert">
          {error}
        </div>
      )}

      <section ref={profileFormRef} className="card form-stack">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <User size={20} strokeWidth={2} color="var(--color-primary)" aria-hidden="true" />
          <div>
            <div style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>Akun Aktif</div>
            <div style={{ fontSize: 15, fontWeight: 600 }}>{user?.email}</div>
          </div>
        </div>
        <div style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>
          Mode koneksi: {isPreviewMode ? 'Pratinjau UI Lokal' : 'Supabase Live'} ·
          Zona waktu: Asia/Jakarta · Mata uang: IDR
        </div>

        <form className="form-stack" onSubmit={handleSaveDisplayName} noValidate>
          {nameFeedback.text && (
            <div
              className={`alert alert--${nameFeedback.type === 'success' ? 'success' : 'danger'}`}
              role={nameFeedback.type === 'success' ? 'status' : 'alert'}
            >
              {nameFeedback.type === 'success' && (
                <SuccessCheck size={18} color="var(--color-success)" />
              )}
              <span>{nameFeedback.text}</span>
            </div>
          )}

          <div className="field">
            <label className="field__label" htmlFor="settings-display-name">
              Nama Panggilan
            </label>
            <input
              id="settings-display-name"
              className="field__input"
              type="text"
              maxLength={MAX_DISPLAY_NAME_LENGTH}
              placeholder="Contoh: Defrian"
              value={displayNameInput}
              onChange={(e) => setDisplayNameInput(e.target.value)}
            />
          </div>

          <button
            type="submit"
            className="btn btn--soft btn--full t-press t-focus-ring"
            disabled={savingName}
          >
            {savingName && <Spinner size={16} label="Menyimpan nama" />}
            <span>{savingName ? 'Menyimpan...' : 'Simpan Nama Panggilan'}</span>
          </button>
        </form>
      </section>

      <section ref={securityFormRef} className="card form-stack">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <KeyRound size={18} strokeWidth={2} color="var(--color-primary)" aria-hidden="true" />
            <h2 style={{ margin: 0, fontSize: 15, fontWeight: 600 }}>
              PIN Keamanan &amp; Ubah Password
            </h2>
          </div>
          {hasPin && (
            <span className="status-pill is-success">PIN Aktif</span>
          )}
        </div>

        {securityFeedback.text && (
          <div
            className={`alert alert--${securityFeedback.type === 'success' ? 'success' : 'danger'}`}
            role={securityFeedback.type === 'success' ? 'status' : 'alert'}
          >
            {securityFeedback.type === 'success' && (
              <SuccessCheck size={18} color="var(--color-success)" />
            )}
            <span>{securityFeedback.text}</span>
          </div>
        )}

        {pinLoading ? (
          <div className="loading-box" style={{ padding: 12 }}>
            <Spinner size={18} label="Memuat status PIN" />
          </div>
        ) : securityMode === 'setup_pin' ? (
          <form className="form-stack" onSubmit={handleSetupOrResetPin} noValidate>
            <p style={{ margin: 0, fontSize: 13, color: 'var(--color-text-muted)' }}>
              {hasPin
                ? 'Konfirmasi password akun saat ini untuk mengganti PIN keamanan 6 digit.'
                : 'Buat PIN keamanan 6 digit terlebih dahulu sebelum mengubah password akun Anda.'}
            </p>

            <div className="field">
              <label className="field__label" htmlFor="sec-current-password">
                Password Akun Saat Ini
              </label>
              <input
                id="sec-current-password"
                className="field__input"
                type="password"
                autoComplete="current-password"
                placeholder="Masukkan password saat ini"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                required
              />
            </div>

            <div className="action-grid">
              <div className="field">
                <label className="field__label" htmlFor="sec-new-pin">
                  PIN (6 Digit)
                </label>
                <input
                  id="sec-new-pin"
                  className="field__input pin-input tabular"
                  type="password"
                  inputMode="numeric"
                  maxLength={SECURITY_PIN_LENGTH}
                  placeholder="••••••"
                  value={pinInput}
                  onChange={(e) => setPinInput(e.target.value.replace(/\D/g, '').slice(0, SECURITY_PIN_LENGTH))}
                  required
                />
              </div>

              <div className="field">
                <label className="field__label" htmlFor="sec-confirm-pin">
                  Ulangi PIN
                </label>
                <input
                  id="sec-confirm-pin"
                  className="field__input pin-input tabular"
                  type="password"
                  inputMode="numeric"
                  maxLength={SECURITY_PIN_LENGTH}
                  placeholder="••••••"
                  value={confirmPinInput}
                  onChange={(e) => setConfirmPinInput(e.target.value.replace(/\D/g, '').slice(0, SECURITY_PIN_LENGTH))}
                  required
                />
              </div>
            </div>

            <button
              type="submit"
              className="btn btn--primary btn--full t-press t-focus-ring"
              disabled={savingSecurity}
            >
              {savingSecurity && <Spinner size={16} label="Menyimpan PIN" />}
              <span>{savingSecurity ? 'Menyimpan...' : hasPin ? 'Simpan PIN Baru' : 'Buat PIN Keamanan'}</span>
            </button>

            {hasPin && (
              <button
                type="button"
                className="link-btn t-focus-ring"
                style={{ justifyContent: 'center' }}
                onClick={() => {
                  setSecurityFeedback({ type: '', text: '' });
                  setPinInput('');
                  setConfirmPinInput('');
                  setCurrentPassword('');
                  setSecurityMode('change_password');
                }}
              >
                Kembali ke Ubah Password
              </button>
            )}
          </form>
        ) : (
          <form className="form-stack" onSubmit={handleChangePasswordWithPin} noValidate>
            <p style={{ margin: 0, fontSize: 13, color: 'var(--color-text-muted)' }}>
              Masukkan PIN keamanan 6 digit Anda untuk mengubah password akun.
            </p>

            <div className="field">
              <label className="field__label" htmlFor="sec-verify-pin">
                PIN Keamanan (6 Digit)
              </label>
              <input
                id="sec-verify-pin"
                className="field__input pin-input tabular"
                type="password"
                inputMode="numeric"
                maxLength={SECURITY_PIN_LENGTH}
                placeholder="••••••"
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value.replace(/\D/g, '').slice(0, SECURITY_PIN_LENGTH))}
                required
              />
            </div>

            <div className="field">
              <label className="field__label" htmlFor="sec-new-password">
                Password Baru
              </label>
              <div className="field__input-wrap">
                <input
                  id="sec-new-password"
                  className="field__input"
                  type={showNewPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  placeholder="Minimal 6 karakter"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                />
                <button
                  type="button"
                  className="icon-btn field__input-action t-press t-press--icon t-focus-ring"
                  aria-label={showNewPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                  onClick={() => setShowNewPassword((prev) => !prev)}
                >
                  <IconSwap
                    active={showNewPassword}
                    iconA={<Eye size={18} />}
                    iconB={<EyeOff size={18} />}
                  />
                </button>
              </div>
            </div>

            <div className="field">
              <label className="field__label" htmlFor="sec-confirm-new-password">
                Konfirmasi Password Baru
              </label>
              <input
                id="sec-confirm-new-password"
                className="field__input"
                type={showNewPassword ? 'text' : 'password'}
                autoComplete="new-password"
                placeholder="Ulangi password baru"
                value={confirmNewPassword}
                onChange={(e) => setConfirmNewPassword(e.target.value)}
                required
              />
            </div>

            <button
              type="submit"
              className="btn btn--primary btn--full t-press t-focus-ring"
              disabled={savingSecurity}
            >
              {savingSecurity && <Spinner size={16} label="Memperbarui password" />}
              <span>{savingSecurity ? 'Memproses...' : 'Ubah Password'}</span>
            </button>

            <button
              type="button"
              className="link-btn t-focus-ring"
              style={{ justifyContent: 'center' }}
              onClick={() => {
                setSecurityFeedback({ type: '', text: '' });
                setPinInput('');
                setConfirmPinInput('');
                setSecurityMode('setup_pin');
              }}
            >
              Lupa atau Ubah PIN?
            </button>
          </form>
        )}
      </section>

      <section className="card form-stack">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Smartphone size={18} strokeWidth={2} color="var(--color-primary)" aria-hidden="true" />
          <h2 style={{ margin: 0, fontSize: 15, fontWeight: 600 }}>
            Aplikasi PWA &amp; Home Screen
          </h2>
        </div>

        {standalone ? (
          <div className="alert alert--success" role="status">
            <SuccessCheck size={18} color="var(--color-success)" />
            <span>KASARA sedang berjalan dalam mode aplikasi (Standalone).</span>
          </div>
        ) : (
          <>
            {installPrompt && (
              <button
                type="button"
                className="btn btn--secondary btn--full t-press t-focus-ring"
                onClick={handleInstallClick}
              >
                <Download size={18} strokeWidth={2} aria-hidden="true" />
                <span>Pasang Aplikasi KASARA</span>
              </button>
            )}

            <div style={{ fontSize: 13, color: 'var(--color-text-muted)' }}>
              {iosSafari
                ? 'Anda menggunakan Safari di iOS. Pasang ke Home Screen untuk pengalaman fullscreen:'
                : 'Langkah memasang di Home Screen iPhone (Safari):'}
            </div>
            <ol
              style={{
                margin: 0,
                paddingLeft: 18,
                fontSize: 13,
                color: 'var(--color-text-muted)',
                lineHeight: 1.6,
              }}
            >
              <li>Buka KASARA melalui Safari di iPhone.</li>
              <li>Ketuk ikon Share di bagian bawah layar Safari.</li>
              <li>Pilih Add to Home Screen, lalu ketuk Add.</li>
            </ol>
          </>
        )}
      </section>

      <section className="card form-stack">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <ShieldCheck size={18} strokeWidth={2} color="var(--color-primary)" aria-hidden="true" />
          <h2 style={{ margin: 0, fontSize: 15, fontWeight: 600 }}>Tentang &amp; Privasi KASARA</h2>
        </div>
        <p style={{ margin: 0, fontSize: 13, color: 'var(--color-text-muted)', lineHeight: 1.55 }}>
          KASARA V1.1 — Kelola Keuangan, Kendalikan Masa Depan. Data transaksi Anda terisolasi
          per akun dengan Row Level Security, PIN keamanan tersimpan terenkripsi satu arah, dan foto
          struk diproses sementara tanpa disimpan permanen.
        </p>
      </section>

      <button
        type="button"
        className="btn btn--danger btn--full t-press t-focus-ring"
        onClick={() => setConfirmOpen(true)}
      >
        <LogOut size={18} strokeWidth={2} aria-hidden="true" />
        <span>Keluar dari Akun</span>
      </button>

      <ConfirmDialog
        open={confirmOpen}
        title="Keluar dari Akun"
        message="Apakah Anda yakin ingin keluar dari sesi KASARA?"
        error={error}
        confirmLabel="Ya, Keluar"
        danger
        busy={busy}
        onCancel={() => {
          setError('');
          setConfirmOpen(false);
        }}
        onConfirm={handleLogout}
      />
    </AppShell>
  );
}
