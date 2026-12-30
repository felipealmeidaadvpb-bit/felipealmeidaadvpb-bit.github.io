// Guarda o aparelho (não o som) para que abra depressa; a versão nova entra na abertura seguinte
const COFRE = 'meridiano-1';
const PECAS = ['./', 'estilo.css', 'app.js', 'som.js', 'paises.js', 'manifest.webmanifest', 'assets/nogueira.jpg', 'assets/macassar.jpg', 'assets/tecido.png', 'assets/icone-192.png',
  'assets/jost-latin-wght-normal.woff2', 'assets/jost-latin-ext-wght-normal.woff2', 'assets/jost-cyrillic-wght-normal.woff2', 'assets/yesteryear-latin-400-normal.woff2'];
self.addEventListener('install', e => e.waitUntil(caches.open(COFRE).then(c => c.addAll(PECAS)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(l => Promise.all(l.filter(n => n.startsWith('meridiano-') && n !== COFRE).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || !u.href.startsWith(self.registration.scope)) return;
  e.respondWith(caches.open(COFRE).then(async c => {
    const guardada = await c.match(e.request, { ignoreSearch: true });
    const nova = fetch(e.request).then(r => { if (r.ok && r.status === 200) c.put(e.request, r.clone()); return r; });
    if (guardada) { e.waitUntil(nova.catch(() => {})); return guardada; }
    return nova;
  }));
});
