import { LeaderboardCard } from '@/components/LeaderboardCard';
import { Metric, PageBanner, LivePill, useScoreLine } from '@/components/PageBanner';
import { PointsCard } from '@/components/PointsCard';
import { PredictHero } from '@/components/PredictHero';
import { QuestionCard } from '@/components/QuestionCard';
import { TeamBadges } from '@/components/ScoreHeader';
import { SettledOvers } from '@/components/SettledOvers';
import { usePredictions } from '@/hooks/queries';
import { gameOf } from '@/lib/tiers';
import { DEMO_MATCH_ID } from '@/lib/utils';
import { useAuth } from '@/stores/auth';
import { useMatch } from '@/stores/match';

export function PredictionsPage() {
  const user = useAuth((s) => s.user);
  const snapshot = useMatch((s) => s.snapshot);
  const data = usePredictions(DEMO_MATCH_ID).data;
  const scoreLine = useScoreLine();
  const today = data?.predictions.filter((p) => gameOf(p.innings) === snapshot?.game).reduce((sum, p) => sum + (p.points ?? 0) + (p.bonus ?? 0), 0);

  return (
    <div className="flex flex-col gap-gutter-lg">
      <PageBanner
        lead={snapshot && <TeamBadges teams={snapshot.teams} className="size-9 text-label-md" />}
        title="Over Predictions"
        badges={<LivePill />}
        subtitle={[scoreLine, 'Predict each over before the first ball'].filter(Boolean).join(' • ')}>
        {user && data && (
          <>
            <Metric icon="local_fire_department" tone="text-light-tertiary" label="Streak" value={`${data.summary.streak}x`} />
            <Metric highlight label="This game" value={`${today} pts`} />
          </>
        )}
      </PageBanner>

      <div className="grid grid-cols-1 items-start gap-gutter-lg lg:grid-cols-12">
        <div className="flex min-w-0 flex-col gap-gutter-lg lg:col-span-8">
          <PredictHero matchId={DEMO_MATCH_ID} />
          <div className="grid grid-cols-1 items-stretch gap-gutter-lg md:grid-cols-2">
            <QuestionCard matchId={DEMO_MATCH_ID} kind="POWERPLAY" />
            <QuestionCard matchId={DEMO_MATCH_ID} kind="BOUNDARY" />
          </div>
          <SettledOvers matchId={DEMO_MATCH_ID} />
        </div>
        <div className="flex flex-col gap-gutter-lg lg:sticky lg:top-24 lg:col-span-4">
          <PointsCard />
          <LeaderboardCard matchId={DEMO_MATCH_ID} />
          <QuestionCard matchId={DEMO_MATCH_ID} kind="WINNER" />
        </div>
      </div>
    </div>
  );
}
