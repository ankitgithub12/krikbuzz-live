import { useState } from 'react';
import { Link } from 'react-router';
import { BallChip } from '@/components/BallChip';
import { Accent, Card, CardTitle } from '@/components/Card';
import { Chat } from '@/components/Chat';
import { Icon } from '@/components/Layout';
import { IconBadge, LivePill, Metric, PageBanner, useScoreLine } from '@/components/PageBanner';
import { QuestionCard } from '@/components/QuestionCard';
import { useOnline } from '@/hooks/queries';
import { cn, DEMO_MATCH_ID, initials } from '@/lib/utils';
import { useMatch } from '@/stores/match';

const RULES = ['Keep banter friendly and match-focused', 'Abuse and hate are blocked before posting', 'Up to 5 messages every 10 seconds'];

function MatchPulse() {
  const snapshot = useMatch((s) => s.snapshot);
  const innings = snapshot?.innings;
  if (!innings) return null;
  return (
    <Card aria-label="Match pulse" className="relative animate-enter overflow-hidden">
      <Accent className="from-light-secondary via-light-secondary to-light-primary" />
      <header className="flex items-center justify-between gap-gutter-sm">
        <div className="flex items-center gap-gutter-xs">
          <span aria-hidden="true" className="inline-flex size-7 items-center justify-center rounded-full bg-light-secondary font-headline text-label-sm text-light-on-secondary">{initials(innings.battingTeam.name)}</span>
          <CardTitle>{innings.battingTeam.name}</CardTitle>
        </div>
        <span className="font-mono text-mono-sm text-light-primary tabular-nums">CRR {innings.runRate.toFixed(2)}</span>
      </header>
      <div className="flex items-baseline justify-between gap-gutter-sm">
        <span className="font-headline text-headline-lg tabular-nums">{innings.runs}/{innings.wickets}</span>
        <span className="font-mono text-mono-md text-light-on-surface-variant tabular-nums">{innings.overs} / {snapshot.oversPerInnings} ov</span>
      </div>
      <ul className="flex flex-col gap-gutter-xs rounded-md bg-light-surface-container-low p-gutter-sm">
        {[snapshot.striker, snapshot.nonStriker].filter(Boolean).map((b, i) => (
          <li key={b.playerId} className={cn('flex items-center justify-between gap-gutter-sm', i && 'text-light-on-surface-variant')}>
            <span className="text-body-sm">{b.name}{i === 0 && '*'}</span>
            <span className="font-mono text-mono-sm tabular-nums">{b.runs} ({b.balls})</span>
          </li>
        ))}
      </ul>
      <div className="flex items-center justify-between gap-gutter-xs">
        <span className="text-label-sm text-light-on-surface-variant">Recent</span>
        <div className="flex gap-gutter-xs">
          {snapshot.recentBalls.slice(-4).map((ball) => <BallChip key={ball.seq} ball={ball} className="size-7" />)}
        </div>
      </div>
    </Card>
  );
}

export function ChatPage() {
  const snapshot = useMatch((s) => s.snapshot);
  const scoreLine = useScoreLine();
  const online = useOnline(DEMO_MATCH_ID).data;
  const [room, setRoom] = useState(null);
  const rooms = [{ id: null, label: 'All fans' }, ...(snapshot?.teams ?? []).map((t) => ({ id: t.id, label: `${initials(t.name)} Dugout` }))];
  return (
    <div className="flex flex-col gap-gutter-lg">
      <PageBanner lead={<IconBadge icon="forum" />} title="Live Match Chat" badges={<LivePill />}
        subtitle={[scoreLine, snapshot?.venue].filter(Boolean).join(' • ')}>
        {online !== undefined && <Metric icon="group" tone="text-light-primary" value={`${online} online`} />}
        <Metric icon="timer" tone="text-light-on-surface-variant" value="5 per 10s" />
      </PageBanner>

      <div className="grid grid-cols-1 items-start gap-gutter-lg lg:grid-cols-12">
        <div className="min-w-0 lg:col-span-8">
          <Card aria-label="Fan chat" className="animate-enter">
            <header className="flex flex-wrap items-center justify-between gap-gutter-sm border-b border-light-outline-variant/60 pb-gutter-sm">
              <div role="group" aria-label="Chat rooms" className="flex flex-wrap gap-gutter-xs">
                {rooms.map((r) => (
                  <button key={r.label} type="button" aria-pressed={room === r.id} onClick={() => setRoom(r.id)}
                    className="rounded-full bg-light-surface-container-low px-gutter-md py-gutter-xs text-label-md text-light-on-surface-variant aria-pressed:bg-light-primary aria-pressed:text-light-on-primary">
                    {r.label}
                  </button>
                ))}
              </div>
              {snapshot?.innings && <span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">Over {snapshot.innings.overs}</span>}
            </header>
            {snapshot?.nextOver && (
              <div className="flex items-start gap-gutter-sm rounded-md border border-light-primary/25 bg-light-surface-variant/45 px-gutter-md py-gutter-sm">
                <Icon name="keep" className="mt-0.5 shrink-0 text-title-md text-light-primary" />
                <p className="text-body-sm text-pretty">
                  Over {snapshot.nextOver.over} predictions are open. <Link to="/predictions" className="text-light-primary underline">Lock your 0-5, 6-10 or 11+ pick</Link> before the first ball.
                </p>
              </div>
            )}
            <Chat matchId={DEMO_MATCH_ID} game={snapshot?.game} room={room} />
          </Card>
        </div>
        <div className="flex flex-col gap-gutter-lg lg:col-span-4">
          <MatchPulse />
          <QuestionCard matchId={DEMO_MATCH_ID} kind="BATTER" />
          <Card aria-label="Room guidelines" className="animate-enter gap-gutter-sm">
            <CardTitle>Room guidelines</CardTitle>
            <ul className="flex flex-col gap-gutter-xs">
              {RULES.map((rule) => (
                <li key={rule} className="flex items-center gap-gutter-xs text-body-sm text-light-on-surface-variant">
                  <Icon name="check_circle" className="text-title-md text-light-primary" />{rule}
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </div>
  );
}
