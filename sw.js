/* 評価ツール Service Worker
   方針：アプリ本体は「ネット優先」。つながっていれば常に最新版を取得し、
   オフラインのときだけ保存済みのコピーを使う。これで更新が止まらない。 */
const VERSION = '2026.12.19-5';
const CACHE = 'evaltool-' + VERSION;
const CORE = ['./', './index.html', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('evaltool-') && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', e => { if (e.data === 'skipWaiting') self.skipWaiting(); });

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // 更新確認用：絶対にキャッシュしない
  if (url.origin === location.origin && url.pathname.endsWith('/version.json')) {
    e.respondWith(fetch(req, { cache: 'no-store' }).catch(() => new Response('{}', { headers: { 'Content-Type': 'application/json' } })));
    return;
  }

  // 自サイト：ネット優先（取れたらキャッシュも更新）、オフライン時のみキャッシュ
  if (url.origin === location.origin) {
    const isPage = req.mode === 'navigate';
    e.respondWith(
      fetch(req, { cache: 'no-cache' }).then(res => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(isPage ? './index.html' : req, copy)); }
        return res;
      }).catch(() => caches.match(isPage ? './index.html' : req, { ignoreSearch: true }).then(r => r || caches.match('./')))
    );
    return;
  }

  // Google Fonts：キャッシュを使いつつ裏で更新
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    e.respondWith(caches.open(CACHE).then(c => c.match(req).then(hit => {
      const net = fetch(req).then(res => { if (res.ok || res.type === 'opaque') c.put(req, res.clone()); return res; }).catch(() => hit);
      return hit || net;
    })));
  }
});
