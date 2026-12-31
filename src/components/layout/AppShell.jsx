import { Info, WifiOff } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import { useOnlineStatus } from '../../hooks/useOnlineStatus.js';
import { BottomNav } from './BottomNav.jsx';

export function AppShell({ children, showNav = true }) {
  const { pathname } = useLocation();
  const { showPreviewBanner } = useAuth();
  const isOnline = useOnlineStatus();

  return (
    <div className="app-shell">
      <main className={`app-main${showNav ? '' : ' app-main--no-nav'}`}>
        {!isOnline && (
          <div className="alert alert--danger" role="alert">
            <WifiOff size={16} strokeWidth={2} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
            <span>
              <strong>Koneksi terputus:</strong> Penyimpanan transaksi offline belum
              tersedia pada V1. Hubungkan internet untuk mencatat atau memuat data.
            </span>
          </div>
        )}

        {showPreviewBanner && (
          <div className="alert alert--info" role="status">
            <Info size={16} strokeWidth={2} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
            <span>
              <strong>Mode Pratinjau UI:</strong> Supabase belum dihubungkan di{' '}
              <code>.env.local</code>. Data contoh hanya hidup di memori browser sementara.
            </span>
          </div>
        )}
        <div
          key={pathname}
          className="app-page-enter"
          style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
        >
          {children}
        </div>
      </main>
      {showNav && <BottomNav />}
    </div>
  );
}
