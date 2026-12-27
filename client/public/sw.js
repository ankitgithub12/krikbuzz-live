/* Shows match alerts. The push carries no data, so ask the server what to say. */
self.addEventListener('push', (event) => {
  event.waitUntil((async () => {
    const subscription = await self.registration.pushManager.getSubscription();
    let notification = null;
    if (subscription) {
      const res = await fetch('/api/push/latest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ endpoint: subscription.endpoint }),
      }).catch(() => null);
      notification = res?.ok ? (await res.json()).notification : null;
    }
    const { title = 'Krikbuzz Live', body = 'There is news from the match.', url = '/' } = notification ?? {};
    await self.registration.showNotification(title, { body, data: { url }, icon: '/icon.svg' });
  })());
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(self.clients.openWindow(event.notification.data?.url ?? '/'));
});
