import { CircleUserRound, House, MessagesSquare, Radio, Target, Trophy } from 'lucide-react';
import { Link, NavLink, Outlet } from 'react-router';
import { Button } from '@/components/ui/button';
import { useLiveMatch } from '@/hooks/useLiveMatch';
import { cn, DEMO_MATCH_ID } from '@/lib/utils';
import { useAuth } from '@/stores/auth';

const NAV = [
  { to: '/', label: 'Home', short: 'Home', icon: House, end: true },
  { to: '/matches', label: 'Live Matches', short: 'Live', icon: Radio },
  { to: '/predictions', label: 'Predictions', short: 'Predict', icon: Target },
  { to: '/leaderboard', label: 'Leaderboard', short: 'Ranks', icon: Trophy },
  { to: '/chat', label: 'Fan Chat', short: 'Chat', icon: MessagesSquare },
  { to: '/profile', label: 'My Profile', short: 'Profile', icon: CircleUserRound },
];

export function Layout() {
  useLiveMatch(DEMO_MATCH_ID);
  const user = useAuth((s) => s.user);
  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#main" className="sr-only z-50 rounded-xl bg-pitch px-4 py-3 font-semibold text-night focus:not-sr-only focus:fixed focus:top-3 focus:left-3">Skip to content</a>
      <header className="sticky top-0 z-30 border-b border-line/60 bg-night/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-6 px-4 sm:px-6">
          <Link to="/" className="flex items-center gap-2.5 text-lg font-extrabold tracking-tight">
            <img src="/icon.svg" alt="" className="size-8" /> Krikbuzz Live
          </Link>
          <nav aria-label="Main" className="hidden flex-1 lg:block">
            <ul className="flex gap-1">
              {NAV.map(({ to, label, end }) => (
                <li key={to}>
                  <NavLink to={to} end={end} className={({ isActive }) => cn('flex min-h-11 items-center rounded-xl px-3 text-sm font-semibold text-muted transition-colors hover:text-ink', isActive && 'bg-raised text-ink')}>{label}</NavLink>
                </li>
              ))}
            </ul>
          </nav>
          <div className="ml-auto">
            {user ? <Link to="/profile" className="block max-w-40 truncate py-3 text-sm font-semibold">{user.name}</Link> : <Button asChild variant="outline"><Link to="/login">Log in</Link></Button>}
          </div>
        </div>
      </header>

      <main id="main" tabIndex={-1} className="mx-auto w-full max-w-7xl flex-1 px-4 pt-5 pb-28 outline-none sm:px-6 lg:pb-10"><Outlet /></main>

      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-30 border-t border-line/60 bg-night/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
        <ul className="mx-auto grid max-w-xl grid-cols-6">
          {NAV.map(({ to, label, short, icon: Icon, end }) => (
            <li key={to}>
              <NavLink to={to} end={end} aria-label={label} className={({ isActive }) => cn('flex min-h-15 flex-col items-center justify-center gap-1 text-[0.7rem] font-medium text-muted', isActive && 'text-pitch')}>
                <Icon aria-hidden="true" className="size-5" />{short}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
