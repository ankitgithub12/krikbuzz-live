import { api } from '@/lib/api';

export const alertsSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

const current = async () => (await navigator.serviceWorker.getRegistration('/'))?.pushManager.getSubscription();

/** Turn this browser's alerts on or off to match the fan's choices. */
export async function saveAlerts(publicKey, choices) {
  if (!Object.values(choices).some(Boolean)) return removeAlerts();
  if ((await Notification.requestPermission()) !== 'granted') {
    throw new Error('Notifications are blocked for this site. Allow them in your browser settings.');
  }
  await navigator.serviceWorker.register('/sw.js');
  const { pushManager } = await navigator.serviceWorker.ready;
  const subscription = (await pushManager.getSubscription())
    ?? (await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: publicKey }));
  await api.post('/push/subscribe', { endpoint: subscription.endpoint, ...choices });
}

export async function removeAlerts() {
  if (!alertsSupported()) return;
  const subscription = await current();
  if (!subscription) return;
  await api.post('/push/unsubscribe', { endpoint: subscription.endpoint }).catch(() => {});
  await subscription.unsubscribe();
}
