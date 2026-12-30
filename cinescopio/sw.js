// Guarda o aparelho (não a imagem) para que abra depressa; a versão nova entra na abertura seguinte
const COFRE = 'cinescopio-3';
const PECAS = ['./', 'estilo.css', 'pecas.css', 'app.js', 'legendas.js', 'fala/idiomas.js', 'fala/ouvido.js', 'fala/tradutor.js', 'fala/bergamot-translator-worker.js', 'canais.js', 'hls.min.js', 'manifest.webmanifest', 'icones/icone-192.png', 'fontes/bedstead.woff2', 'fontes/michroma.woff2', 'fontes/dseg7.woff2',
  'pecas/aluminio.webp', 'pecas/aro.webp', 'pecas/botao-tv.webp', 'pecas/caixa.webp', 'pecas/cores.webp', 'pecas/fenda.webp', 'pecas/grao.png', 'pecas/jacaranda-alta.webp', 'pecas/led-off.webp', 'pecas/led-on.webp', 'pecas/marca.webp', 'pecas/mascara.webp', 'pecas/papel.webp', 'pecas/parafuso.webp', 'pecas/quadro.webp', 'pecas/reflexo.webp', 'pecas/remoto.webp', 'pecas/tecla-ambar.webp', 'pecas/tecla-clara-funda.webp', 'pecas/tecla-clara.webp', 'pecas/tecla-preta-funda.webp', 'pecas/tecla-preta.webp', 'pecas/tecla-vermelha-funda.webp', 'pecas/tecla-vermelha.webp', 'pecas/tubo-apagado.webp', 'pecas/visor.webp'];
self.addEventListener('install', e => e.waitUntil(caches.open(COFRE).then(c => c.addAll(PECAS.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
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
