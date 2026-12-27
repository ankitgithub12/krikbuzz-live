import { Link, Outlet, useLocation } from 'react-router';
import { PlayerModal } from '@/components/PlayerModal';
import { Button } from '@/components/ui/button';
import { useLiveMatch } from '@/hooks/useLiveMatch';
import { cn, DEMO_MATCH_ID } from '@/lib/utils';
import { useAuth } from '@/stores/auth';
import { OfflineNotice } from '@/components/OfflineNotice';

const NAV = [
  { to: '/', label: 'Home', icon: 'home', active: (p) => p === '/' },
  { to: `/matches/${DEMO_MATCH_ID}`, label: 'Live', icon: 'sensors', active: (p) => p.startsWith('/matches') },
  { to: '/predictions', label: 'Predict', icon: 'target' },
  { to: '/leaderboard', label: 'Ranks', icon: 'emoji_events' },
  { to: '/chat', label: 'Chat', icon: 'chat_bubble' },
  { to: '/profile', label: 'Profile', icon: 'person' },
];

export const Icon = ({ name, className, filled }) => (
  <span aria-hidden="true" className={cn('material-symbols-outlined inline-block size-[1em] overflow-hidden leading-none! whitespace-nowrap', className)}
    style={filled ? { fontVariationSettings: "'FILL' 1" } : undefined}>{name}</span>
);

export const BrandMark = () => (
  <span className="inline-flex size-10 items-center justify-center rounded-md bg-light-primary text-light-on-primary shadow-sm" aria-hidden="true">
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
      <rect x="6.5" y="6" width="2" height="13" rx="1" fill="currentColor" />
      <rect x="11" y="6" width="2" height="13" rx="1" fill="currentColor" />
      <rect x="15.5" y="6" width="2" height="13" rx="1" fill="currentColor" />
      <rect x="6" y="4.2" width="5.2" height="1.5" rx="0.75" fill="currentColor" />
      <rect x="12.8" y="4.2" width="5.2" height="1.5" rx="0.75" fill="currentColor" />
      <circle cx="17.5" cy="16.5" r="4" fill="#5BB8FE" stroke="#00543B" strokeWidth="1.4" />
      <path d="M15.2 14.8C16.4 15.8 18.6 17.2 19.8 18.2" stroke="#00543B" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  </span>
);

export function Layout() {
  useLiveMatch(DEMO_MATCH_ID);
  const user = useAuth((s) => s.user);
  const { pathname } = useLocation();
  const items = NAV.map((item) => ({ ...item, current: item.active ? item.active(pathname) : pathname === item.to }));
  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#main" className="sr-only z-50 rounded-full bg-light-primary px-gutter-md py-gutter-sm text-label-lg text-light-on-primary focus:not-sr-only focus:fixed focus:top-3 focus:left-3">Skip to content</a>
      <header className="sticky top-0 z-30 border-b border-light-outline-variant bg-light-surface-container-lowest">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-gutter-lg px-gutter-md sm:px-gutter-lg">
          <Link to="/" className="flex items-center gap-gutter-sm rounded-md">
            <BrandMark />
            <span className="flex items-center gap-gutter-xs">
              <span className="font-headline text-headline-md text-light-on-surface">Krikbuzz</span>
              <span className="rounded-full bg-light-surface-variant px-gutter-sm py-gutter-xs font-label text-label-sm text-light-primary">LIVE</span>
            </span>
          </Link>
          <nav aria-label="Main" className="hidden items-center gap-gutter-xs md:flex">
            {items.map(({ to, label, icon, current }) => (
              <Link key={label} to={to} aria-current={current ? 'page' : undefined}
                className={cn('inline-flex items-center gap-gutter-xs rounded-full px-gutter-md py-gutter-sm font-label text-label-lg transition-colors duration-state-change',
                  current ? 'bg-light-surface-variant text-light-primary' : 'text-light-on-surface-variant hover:bg-light-surface-container-low hover:text-light-on-surface')}>
                <Icon name={icon} filled={current} className="text-title-md" />{label}
              </Link>
            ))}
          </nav>
          {user
            ? (
              <div className="flex items-center gap-gutter-md">
                {user.role === 'ADMIN' && <Button asChild variant="outline"><Link to="/admin">Admin</Link></Button>}
                <Link to="/profile" className="max-w-40 truncate py-3 text-label-lg">{user.name}</Link>
              </div>
            )
            : <Button asChild><Link to="/login" state={{ from: pathname }}>Log in</Link></Button>}
        </div>
      </header>
      <OfflineNotice />

      <main id="main" tabIndex={-1} className="mx-auto w-full max-w-7xl flex-1 px-gutter-md pt-gutter-lg pb-28 outline-none sm:px-gutter-lg md:pb-gutter-lg"><Outlet /></main>

      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-30 border-t border-light-outline-variant bg-light-surface-container-lowest pb-[env(safe-area-inset-bottom)] md:hidden">
        <ul className="mx-auto grid max-w-xl grid-cols-6">
          {items.map(({ to, label, icon, current }) => (
            <li key={label}>
              <Link to={to} aria-current={current ? 'page' : undefined}
                className={cn('flex min-h-15 flex-col items-center justify-center gap-1 text-label-sm', current ? 'text-light-primary' : 'text-light-on-surface-variant')}>
                <Icon name={icon} filled={current} className="text-headline-md" />{label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <PlayerModal matchId={DEMO_MATCH_ID} />
    </div>
  );
}
