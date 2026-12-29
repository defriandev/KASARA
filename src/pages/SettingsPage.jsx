import { useState } from 'react';
import { LogOut, Smartphone, User } from 'lucide-react';
import { AppShell } from '../components/layout/AppShell.jsx';
import { ConfirmDialog } from '../components/ui/ConfirmDialog.jsx';
import { useAuth } from '../context/AuthContext.jsx';

export function SettingsPage() {
  const { user, isPreviewMode, logout } = useAuth();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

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
          Mode koneksi: {isPreviewMode ? 'Pratinjau UI Lokal (Phase 3)' : 'Supabase Live'} ·
          Zona waktu: Asia/Jakarta · Mata uang: IDR
        </div>
      </section>

      <section className="card">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
          <Smartphone size={18} strokeWidth={2} color="var(--color-primary)" aria-hidden="true" />
          <h2 style={{ margin: 0, fontSize: 15, fontWeight: 600 }}>
            Pasang di Home Screen iPhone
          </h2>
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
