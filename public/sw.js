// Minimal SW agar bisa di-install sebagai PWA; tidak meng-cache API.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', () => {});
