import { useSyncExternalStore } from 'react';

const subscribe = (notify) => {
  window.addEventListener('online', notify);
  window.addEventListener('offline', notify);
  return () => {
    window.removeEventListener('online', notify);
    window.removeEventListener('offline', notify);
  };
};

export function OfflineNotice() {
  const online = useSyncExternalStore(subscribe, () => navigator.onLine);
  if (online) return null;
  return (
    <p role="status" className="bg-light-surface-variant px-gutter-md py-gutter-sm text-center text-body-sm text-light-on-surface">
      You are offline. Scores shown are the last ones saved on this device.
    </p>
  );
}
