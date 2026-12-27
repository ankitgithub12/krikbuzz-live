import { useMutation } from '@tanstack/react-query';
import { Card, CardTitle } from '@/components/Card';
import { usePushKey } from '@/hooks/queries';
import { alertsSupported, saveAlerts } from '@/lib/alerts';
import { usePrefs } from '@/stores/prefs';

const ALERTS = [['reminders', 'Over lock reminders'], ['wickets', 'Wicket & milestone alerts'], ['ranks', 'Leaderboard rank shifts']];

export function AlertsCard() {
  const publicKey = usePushKey().data;
  const { alerts, setAlerts } = usePrefs();
  const save = useMutation({ mutationFn: (next) => saveAlerts(publicKey, next).then(() => next), onSuccess: setAlerts });
  const unavailable = !alertsSupported() ? 'This browser does not support alerts.' : publicKey === null ? 'Alerts are not set up on this server.' : null;

  return (
    <Card aria-label="Match alerts" className="animate-enter">
      <CardTitle>Match alerts</CardTitle>
      <ul className="flex flex-col gap-gutter-sm">
        {ALERTS.map(([key, label]) => (
          <li key={key} className="flex items-center justify-between gap-gutter-sm rounded-md bg-light-surface-container-low px-gutter-md py-gutter-sm">
            <span className="text-body-sm">{label}</span>
            <button type="button" role="switch" aria-checked={alerts[key]} aria-label={label} disabled={Boolean(unavailable) || !publicKey || save.isPending}
              onClick={() => save.mutate({ ...alerts, [key]: !alerts[key] })}
              className="rounded-full bg-light-surface-container px-gutter-sm py-gutter-xs text-label-sm text-light-on-surface-variant disabled:opacity-50 aria-checked:bg-light-surface-variant aria-checked:text-light-primary">
              {alerts[key] ? 'On' : 'Off'}
            </button>
          </li>
        ))}
      </ul>
      {(unavailable || save.isError) && <p role="status" className="text-body-sm text-light-on-surface-variant">{unavailable ?? save.error.message}</p>}
    </Card>
  );
}
