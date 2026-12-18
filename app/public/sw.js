const WORKER_URL = 'https://er4-push.er4-mgr.workers.dev';

self.addEventListener('push', (event) => {
    let data = { title: 'حصة قريب', body: '' };
    try { if (event.data) data = event.data.json(); } catch (e) { /* keep default */ }
    event.waitUntil(Promise.all([
        self.registration.showNotification(data.title, {
        body: data.body || '',
        tag: data.tag || 'er4',
        icon: 'icon-192.png',
        badge: 'icon-192.png',
        dir: 'rtl',
        lang: 'ar',
        }),
        fetch(WORKER_URL + '/push-ack', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ tag: data.tag || '', ack: data.ack || '' }),
        }).catch(() => null),
    ]));
});
self.addEventListener('notificationclick', (event) => {
    event.notification.close();
    event.waitUntil(clients.openWindow('./'));
});
