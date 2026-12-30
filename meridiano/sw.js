// Guarda o aparelho (não o som) para que abra depressa; a versão nova entra na abertura seguinte
const COFRE = 'meridiano-2';
const PECAS = ['./', 'estilo.css', 'pecas.css', 'app.js', 'som.js', 'paises.js', 'manifest.webmanifest', 'assets/icone-192.png',
  'assets/jost-latin-wght-normal.woff2', 'assets/jost-latin-ext-wght-normal.woff2', 'assets/jost-cyrillic-wght-normal.woff2', 'assets/yesteryear-latin-400-normal.woff2',
  'pecas/agulha-deitada.webp', 'pecas/agulha.webp', 'pecas/botao-radio.webp', 'pecas/botaozinho-sim.webp', 'pecas/botaozinho.webp', 'pecas/calha.webp', 'pecas/chave-off.webp', 'pecas/chave-on.webp', 'pecas/emblema.webp', 'pecas/ficha.webp', 'pecas/friso.webp', 'pecas/globo.webp', 'pecas/lampada-off.webp', 'pecas/lampada-on.webp', 'pecas/macassar.webp', 'pecas/moldura-arco.webp', 'pecas/moldura-reta.webp', 'pecas/moldura.webp', 'pecas/nogueira-alta.webp', 'pecas/nogueira-larga.webp', 'pecas/olho.webp', 'pecas/papel.webp', 'pecas/tecla-baq-funda.webp', 'pecas/tecla-baq.webp', 'pecas/tecla-marfim-funda.webp', 'pecas/tecla-marfim.webp'];
self.addEventListener('install', e => e.waitUntil(caches.open(COFRE).then(c => c.addAll(PECAS.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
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
