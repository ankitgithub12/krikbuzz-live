import { Accent } from '@/components/Card';
import { Icon } from '@/components/Layout';
import { cn } from '@/lib/utils';
import { useMatch } from '@/stores/match';

export function LivePill() {
  const snapshot = useMatch((s) => s.snapshot);
  if (!snapshot) return null;
  return (
    <span className="inline-flex items-center gap-gutter-xs rounded-full bg-light-surface-variant px-gutter-sm py-gutter-xs text-label-sm text-light-primary">
      <span aria-hidden="true" className={cn('size-2 rounded-full bg-light-primary text-light-primary', snapshot.status === 'LIVE' && 'live-dot')} />
      {snapshot.status === 'LIVE' ? 'Live' : 'Paused'} • Game {snapshot.game}
    </span>
  );
}

/** "Mumbai Mariners 41/0 (4.1 ov) v Jaipur Falcons" */
export function useScoreLine() {
  const innings = useMatch((s) => s.snapshot?.innings);
  return innings ? `${innings.battingTeam.name} ${innings.runs}/${innings.wickets} (${innings.overs} ov) v ${innings.bowlingTeam.name}` : null;
}

export const Metric = ({ icon, label, value, highlight, tone = 'text-light-primary' }) => (
  <div className={cn('flex items-center gap-gutter-xs rounded-md border px-gutter-md py-gutter-xs',
    highlight ? 'border-light-primary/25 bg-gradient-to-br from-light-surface-variant/60 to-light-surface-container-low' : 'border-light-outline-variant/60 bg-light-surface-container-low')}>
    {icon && <Icon name={icon} className={cn('text-title-md', tone)} />}
    {label && <span className={cn('text-label-sm', highlight ? 'text-light-primary' : 'text-light-on-surface-variant')}>{label}</span>}
    <span className={cn('font-mono text-mono-md tabular-nums', highlight && 'text-light-primary')}>{value}</span>
  </div>
);

export const IconBadge = ({ icon }) => (
  <span aria-hidden="true" className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-light-surface-variant text-light-primary shadow-sm">
    <Icon name={icon} className="text-title-lg" />
  </span>
);

export function PageBanner({ lead, title, badges, subtitle, children }) {
  return (
    <section className="relative flex animate-enter flex-wrap items-center justify-between gap-gutter-md overflow-hidden rounded-lg border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-gutter-md shadow-sm sm:px-gutter-lg">
      <Accent />
      <div className="flex min-w-0 flex-wrap items-center gap-gutter-md">
        {lead}
        <div className="flex min-w-0 flex-col gap-gutter-xs">
          <div className="flex flex-wrap items-center gap-gutter-sm">
            <h1 className="font-headline text-headline-md">{title}</h1>
            {badges}
          </div>
          {subtitle && <p className="text-body-sm text-light-on-surface-variant">{subtitle}</p>}
        </div>
      </div>
      {children && <div className="flex flex-wrap items-center gap-gutter-sm">{children}</div>}
    </section>
  );
}
