import { Info } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { BottomNav } from './BottomNav.jsx';

export function AppShell({ children, showNav = true }) {
  const { isPreviewMode } = useAuth();

  return (
    <div className="app-shell">
      <main className={`app-main${showNav ? '' : ' app-main--no-nav'}`}>
        {isPreviewMode && (
          <div className="alert alert--info" role="status">
            <Info size={16} strokeWidth={2} style={{ flexShrink: 0, marginTop: 2 }} />
            <span>
              <strong>Mode Pratinjau UI (Phase 3):</strong> Supabase belum dihubungkan di{' '}
              <code>.env.local</code>. Data contoh hanya hidup di memori browser sementara.
            </span>
          </div>
        )}
        {children}
      </main>
      {showNav && <BottomNav />}
    </div>
  );
}
