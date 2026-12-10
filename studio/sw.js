// Service Worker של אפליקציית הניהול: התראות Push ועבודה בסיסית בלי רשת.
const SHELL = 'studio-shell-v2';
const FILES = ['./', 'index.html', 'app.css?v=2', 'app.js?v=2', 'services.js?v=2', 'manifest.webmanifest', '../assets/img/logo-white.png', '../assets/img/icon-192.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(SHELL).then((c) => c.addAll(FILES)).catch(() => {}).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('studio-shell-') && k !== SHELL).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

// קודם רשת, ואם אין רשת אז מה שנשמר. רק לקבצים של האפליקציה, לא לשרת הנתונים.
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return;
  e.respondWith(
    fetch(e.request).then((r) => {
      if (r.ok && url.pathname.startsWith('/studio/')) { const copy = r.clone(); caches.open(SHELL).then((c) => c.put(e.request, copy)); }
      return r;
    }).catch(() => caches.match(e.request).then((m) => m || caches.match('index.html')))
  );
});

async function meta() {
  try { const r = await (await caches.open('studio-meta')).match('meta'); return r ? await r.json() : {}; } catch { return {}; }
}

self.addEventListener('push', (e) => {
  e.waitUntil((async () => {
    let msg = { title: 'אליה עזרא סטודיו', body: 'יש תזכורות תשלום להיום', url: '/studio/?view=alerts' };
    try {
      const m = await meta();
      if (m.api) {
        const r = await fetch(`${m.api}/api/feed?key=${encodeURIComponent(m.key || '')}`, { cache: 'no-store' });
        if (r.ok) msg = { ...msg, ...(await r.json()) };
      }
    } catch {}
    await self.registration.showNotification(msg.title, {
      body: msg.body,
      icon: '/assets/img/icon-192.png',
      badge: '/assets/img/icon-192.png',
      tag: 'studio-daily',
      renotify: true,
      data: { url: msg.url || '/studio/' },
    });
  })());
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const target = new URL(e.notification.data?.url || '/studio/', self.location.origin).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((ws) => {
    for (const w of ws) if (w.url.includes('/studio/')) { w.navigate(target); return w.focus(); }
    return self.clients.openWindow(target);
  }));
});
