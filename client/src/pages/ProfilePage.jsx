import { useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { AlertsCard } from '@/components/AlertsCard';
import { Card, CardTitle } from '@/components/Card';
import { Icon } from '@/components/Layout';
import { Metric, PageBanner } from '@/components/PageBanner';
import { QueryState } from '@/components/States';
import { Button } from '@/components/ui/button';
import { useLeaderboard, usePredictions } from '@/hooks/queries';
import { removeAlerts } from '@/lib/alerts';
import { api } from '@/lib/api';
import { share, shareText } from '@/lib/share';
import { gameOf, outcomeChip, percent, tierFor } from '@/lib/tiers';
import { cn, DEMO_MATCH_ID, initials, plural } from '@/lib/utils';
import { useAuth } from '@/stores/auth';
import { useMatch } from '@/stores/match';
import { usePrefs } from '@/stores/prefs';

const Stat = ({ label, value, note, bar, tone }) => (
  <div className="relative flex animate-enter flex-col justify-between gap-gutter-xs overflow-hidden rounded-lg border border-light-outline-variant bg-light-surface-container-lowest p-gutter-md shadow-sm">
    <div aria-hidden="true" className={cn('absolute inset-x-0 top-0 h-1', bar)} />
    <dt className="text-label-sm text-light-on-surface-variant">{label}</dt>
    <dd className={cn('font-headline text-headline-md tabular-nums', tone)}>{value}</dd>
    <dd className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">{note}</dd>
  </div>
);

function History({ predictions }) {
  const settled = predictions.filter((p) => p.status !== 'PENDING').slice(0, 8);
  return (
    <Card aria-label="Recent prediction history" className="animate-enter">
      <header className="flex items-center justify-between gap-gutter-sm">
        <CardTitle>Recent prediction history</CardTitle>
        <span className="font-mono text-mono-sm text-light-primary tabular-nums">{settled.length} settled</span>
      </header>
      {settled.length === 0 ? (
        <p className="text-body-md text-light-on-surface-variant">Nothing settled yet. <Link to="/predictions" className="text-light-primary underline">Predict the next over</Link>.</p>
      ) : (
        <div className="overflow-x-auto rounded-md border border-light-outline-variant/60 bg-light-surface-container-low">
          <table className="w-full text-left whitespace-nowrap">
            <thead className="bg-light-surface-container/60">
              <tr className="border-b border-light-outline-variant">
                {['Match & over', 'Your pick', 'Actual', 'Outcome'].map((head, i) => (
                  <th key={head} scope="col" className={cn('px-gutter-md py-gutter-sm text-label-sm font-normal text-light-on-surface-variant', i === 3 && 'text-right')}>{head}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant/60">
              {settled.map((p) => {
                const chip = outcomeChip(p);
                return (
                  <tr key={p.id}>
                    <th scope="row" className="px-gutter-md py-gutter-sm font-title text-title-md">Game {gameOf(p.innings)} • Over {p.over}</th>
                    <td className="px-gutter-md font-mono text-mono-sm">{p.bucket}</td>
                    <td className="px-gutter-md font-mono text-mono-sm text-light-on-surface-variant">{p.actualRuns === null ? '-' : plural(p.actualRuns, 'run')}</td>
                    <td className="px-gutter-md text-right"><span className={cn('inline-flex rounded-full px-gutter-sm py-gutter-xs font-mono text-mono-sm tabular-nums', chip.tone)}>{chip.text}</span></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

export function ProfilePage() {
  const { user, clear } = useAuth();
  const queryClient = useQueryClient();
  const query = usePredictions(DEMO_MATCH_ID);
  const board = useLeaderboard(DEMO_MATCH_ID).data;
  const snapshot = useMatch((s) => s.snapshot);
  const { followed, toggleFollow, setAlerts } = usePrefs();
  const teams = snapshot?.teams ?? [];
  const summary = query.data?.summary;
  const row = board?.leaderboard.find((r) => r.userId === user.id);
  const points = summary?.points ?? 0;
  const today = query.data?.predictions.filter((p) => gameOf(p.innings) === snapshot?.game).reduce((sum, p) => sum + (p.points ?? 0) + (p.bonus ?? 0), 0) ?? 0;
  const tier = tierFor(points);
  const shareRank = () =>
    share(shareText(board.me, board.me.fans), `${window.location.origin}/predictions`)
      .then((copied) => copied && toast.success('Copied. Paste it anywhere to share.'))
      .catch(() => toast.error('This browser would not let the page share or copy.'));

  async function logOut() {
    // The next person on this browser must not get this fan's alerts.
    await removeAlerts().catch(() => {});
    setAlerts({ reminders: false, wickets: false, ranks: false });
    // The session ends on this device even if the server cannot be reached.
    await api.post('/auth/logout').catch(() => {});
    clear();
    queryClient.removeQueries({ queryKey: ['predictions'] });
  }

  const badges = summary ? [
    { name: tier.name, icon: 'workspace_premium', tone: 'bg-light-surface-variant text-light-primary' },
    summary.bestStreak > 1 && { name: `${summary.bestStreak}x Streak`, icon: 'local_fire_department', tone: 'bg-light-secondary-container/40 text-light-on-secondary-container' },
    summary.exact > 0 && { name: 'Exact Caller', icon: 'sports_cricket', tone: 'bg-light-surface-container text-light-tertiary' },
  ].filter(Boolean) : [];

  return (
    <div className="flex flex-col gap-gutter-lg">
      <PageBanner
        lead={<span aria-hidden="true" className="inline-flex size-12 shrink-0 items-center justify-center rounded-full bg-light-secondary font-headline text-title-lg text-light-on-secondary shadow-sm">{initials(user.name)}</span>}
        title={user.name}
        badges={<>
          <span className="rounded-full bg-light-surface-variant px-gutter-sm py-gutter-xs text-label-sm text-light-primary">{user.role === 'ADMIN' ? 'Admin' : tier.name}</span>
          {teams.filter((t) => followed.includes(t.id)).map((t) => <span key={t.id} className="rounded-full bg-light-secondary-container/40 px-gutter-sm py-gutter-xs text-label-sm text-light-on-secondary-container">{t.name}</span>)}
        </>}
        subtitle={<span className="break-all">{user.email}</span>}>
        <Metric icon="emoji_events" label="Rank" value={board?.me ? `#${board.me.rank}` : '-'} />
        <Metric highlight label="Total" value={`${points} pts`} />
        {board?.me && <Button onClick={shareRank}>Share my rank</Button>}
        <Button variant="outline" onClick={logOut}>Log out</Button>
      </PageBanner>

      <div className="grid grid-cols-1 items-start gap-gutter-lg lg:grid-cols-12">
        <div className="flex min-w-0 flex-col gap-gutter-lg lg:col-span-8">
          <QueryState query={query}>
            {({ summary: s, predictions }) => (
              <>
                <dl aria-label="Statistics" className="grid grid-cols-2 gap-gutter-md md:grid-cols-4">
                  <Stat label="Total points" value={s.points} note={`+${today} this game`} bar="bg-light-primary" tone="text-light-primary" />
                  <Stat label="Exact accuracy" value={percent(s.exact, s.scored)} note={row ? plural(row.games, 'game') : 'All games'} bar="bg-light-secondary" />
                  <Stat label="Best streak" value={`${s.bestStreak}x`} note={`Current ${s.streak}x`} bar="bg-light-tertiary" />
                  <Stat label="Predictions" value={s.scored} note={plural(s.exact, 'exact hit')} bar="bg-light-outline" />
                </dl>
                <History predictions={predictions} />
              </>
            )}
          </QueryState>
        </div>

        <div className="flex flex-col gap-gutter-lg lg:col-span-4">
          <Card aria-label="Followed teams" className="animate-enter">
            <CardTitle>Followed teams</CardTitle>
            <ul className="flex flex-col gap-gutter-sm">
              {teams.map((team, i) => {
                const on = followed.includes(team.id);
                return (
                  <li key={team.id} className="flex items-center justify-between gap-gutter-sm rounded-md bg-light-surface-container-low px-gutter-md py-gutter-sm">
                    <span className="flex items-center gap-gutter-xs font-title text-title-md">
                      <span aria-hidden="true" className={cn('inline-flex size-7 items-center justify-center rounded-full font-headline text-label-sm', i ? 'bg-light-tertiary text-light-on-tertiary' : 'bg-light-secondary text-light-on-secondary')}>{initials(team.name)}</span>
                      {team.name}
                    </span>
                    <button type="button" aria-pressed={on} onClick={() => toggleFollow(team.id)}
                      className="rounded-full bg-light-surface-container px-gutter-sm py-gutter-xs text-label-sm text-light-on-surface-variant aria-pressed:bg-light-surface-variant aria-pressed:text-light-primary">
                      {on ? 'Following' : 'Follow'}
                    </button>
                  </li>
                );
              })}
            </ul>
          </Card>
          <AlertsCard />
          <Card aria-label="Earned badges" className="animate-enter">
            <CardTitle>Earned badges</CardTitle>
            <ul className="flex flex-wrap gap-gutter-sm">
              {badges.map((badge) => (
                <li key={badge.name} className={cn('inline-flex items-center gap-gutter-xs rounded-full px-gutter-md py-gutter-xs text-label-md', badge.tone)}>
                  <Icon name={badge.icon} className="text-label-md" />{badge.name}
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </div>
  );
}
