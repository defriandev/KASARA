import { useEffect, useState } from 'react';
import { CheckCircle2, Download, LogOut, Smartphone, User } from 'lucide-react';
import { AppShell } from '../components/layout/AppShell.jsx';
import { ConfirmDialog } from '../components/ui/ConfirmDialog.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { isIosSafari, isStandaloneMode } from '../lib/pwa.js';

export function SettingsPage() {
  const { user, isPreviewMode, logout } = useAuth();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [installPrompt, setInstallPrompt] = useState(null);
  const [standalone] = useState(() => isStandaloneMode());
  const [iosSafari] = useState(() => isIosSafari());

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

      <section className="card">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <User size={20} strokeWidth={2} color="var(--color-primary)" aria-hidden="true" />
          <div>
            <div style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>
              Akun Aktif
            </div>
            <div style={{ fontSize: 15, fontWeight: 600 }}>{user?.email}</div>
          </div>
        </div>
        <div style={{ marginTop: 10, fontSize: 12, color: 'var(--color-text-muted)' }}>
          Mode koneksi: {isPreviewMode ? 'Pratinjau UI Lokal' : 'Supabase Live'} ·
          Zona waktu: Asia/Jakarta · Mata uang: IDR
        </div>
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
            <CheckCircle2 size={16} strokeWidth={2} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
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

      <section className="card">
        <h2 style={{ margin: 0, fontSize: 15, fontWeight: 600 }}>Tentang KASARA</h2>
        <p style={{ margin: '6px 0 0', fontSize: 13, color: 'var(--color-text-muted)' }}>
          KASARA V1.0 — Kelola Keuangan, Kendalikan Masa Depan.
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
