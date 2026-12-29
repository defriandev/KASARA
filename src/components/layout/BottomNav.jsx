import { NavLink } from 'react-router-dom';
import { Home, ReceiptText, ScanLine, Settings } from 'lucide-react';

const NAV_ITEMS = [
  { to: '/', label: 'Home', icon: Home, end: true },
  { to: '/scan', label: 'Scan', icon: ScanLine },
  { to: '/history', label: 'History', icon: ReceiptText },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export function BottomNav() {
  return (
    <nav className="bottom-nav" aria-label="Navigasi utama">
      {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
        <NavLink
          key={to}
          to={to}
          end={end}
          className={({ isActive }) =>
            `bottom-nav__item t-press t-focus-ring${isActive ? ' is-active' : ''}`
          }
        >
          <span className="bottom-nav__icon-wrap">
            <Icon size={20} strokeWidth={2} aria-hidden="true" />
          </span>
          <span>{label}</span>
        </NavLink>
      ))}
    </nav>
  );
}
