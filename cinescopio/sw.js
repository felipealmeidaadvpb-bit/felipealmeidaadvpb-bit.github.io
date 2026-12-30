// Guarda o aparelho (não a imagem) para que abra depressa; a versão nova entra na abertura seguinte
const COFRE = 'cinescopio-2';
const PECAS = ['./', 'estilo.css', 'app.js', 'legendas.js', 'fala/idiomas.js', 'fala/ouvido.js', 'fala/tradutor.js', 'fala/bergamot-translator-worker.js', 'canais.js', 'hls.min.js', 'manifest.webmanifest', 'jacaranda.jpg', 'escovado.jpg', 'icones/icone-192.png', 'fontes/bedstead.woff2', 'fontes/michroma.woff2', 'fontes/dseg7.woff2'];
self.addEventListener('install', e => e.waitUntil(caches.open(COFRE).then(c => c.addAll(PECAS)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(l => Promise.all(l.filter(n => n.startsWith('cinescopio-') && n !== COFRE).map(n => caches.delete(n)))).then(() => self.clients.claim())));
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
