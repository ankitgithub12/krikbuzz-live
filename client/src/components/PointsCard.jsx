import { Card, CardTitle } from '@/components/Card';
import { cn } from '@/lib/utils';

const RULES = [['Exact range hit', '+10 pts', 'text-light-primary'], ['Neighbouring range', '+3 pts', 'text-light-secondary'], ['Two ranges away', '0 pts', 'text-light-on-surface-variant'], ['Every 3rd scoring pick in a row', '+5 pts', 'text-light-tertiary'], ['Powerplay total', '+15 pts', 'text-light-secondary'], ['Next boundary', '+10 pts', 'text-light-primary']];

export const PointsCard = ({ title = 'How scoring works' }) => (
  <Card aria-label={title} className="animate-enter">
    <CardTitle>{title}</CardTitle>
    <dl className="flex flex-col gap-gutter-sm">
      {RULES.map(([label, points, tone]) => (
        <div key={label} className="flex items-center justify-between gap-gutter-sm rounded-md bg-light-surface-container-low px-gutter-md py-gutter-sm">
          <dt className="text-body-md">{label}</dt>
          <dd className={cn('font-mono text-mono-md tabular-nums', tone)}>{points}</dd>
        </div>
      ))}
    </dl>
  </Card>
);
