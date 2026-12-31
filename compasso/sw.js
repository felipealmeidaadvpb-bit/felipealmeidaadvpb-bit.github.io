// Guarda a jukebox no aparelho para abrir depressa. A música vem sempre do YouTube ou do Spotify, pela internet.
const COFRE = 'compasso-1';
const PECAS = ['./', 'index.html', 'estilo.css', 'app.js', 'mecanismo.js', 'tocador.js', 'sons.js', 'catalogo.js', 'manifest.webmanifest', 'pecas/juke-base.webp', 'pecas/juke-luz.webp', 'pecas/interior.webp', 'pecas/interior.hdr', 'pecas/madeira.webp', 'pecas/papel.webp',
  'fontes/jost-latin-wght-normal.woff2', 'fontes/jost-latin-ext-wght-normal.woff2', 'fontes/yesteryear-latin-400-normal.woff2', 'icones/icone-192.png', 'icones/icone-180.png', 'licencas.txt'];
self.addEventListener('install', e => e.waitUntil(caches.open(COFRE).then(c => c.addAll(PECAS.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('compasso-') && x !== COFRE).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(caches.open(COFRE).then(async c => { const tem = await c.match(e.request, { ignoreSearch: true }); const rede = fetch(e.request).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; }).catch(() => tem); return tem || rede; }));
});
