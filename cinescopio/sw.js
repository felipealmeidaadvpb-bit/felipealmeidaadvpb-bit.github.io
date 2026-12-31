// Guarda o aparelho (não a imagem) para que abra depressa e também sem rede. O programa (página e roteiros) vem sempre da rede quando há rede,
// para que uma correção entre na mesma abertura; as peças pesadas e que não mudam (imagens, fontes, motores) ficam guardadas.
const COFRE = 'cinescopio-4';
const PECAS = ['./', 'estilo.css', 'pecas.css', 'app.js', 'legendas.js', 'fala/idiomas.js', 'fala/ouvido.js', 'fala/tradutor.js', 'fala/busca.js', 'fala/bergamot-translator-worker.js', 'canais.js', 'hls.min.js', 'manifest.webmanifest', 'icones/icone-192.png', 'fontes/bedstead.woff2', 'fontes/michroma.woff2', 'fontes/dseg7.woff2',
  'pecas/aluminio.webp', 'pecas/aro.webp', 'pecas/botao-tv.webp', 'pecas/caixa.webp', 'pecas/cores.webp', 'pecas/fenda.webp', 'pecas/grao.png', 'pecas/jacaranda-alta.webp', 'pecas/led-off.webp', 'pecas/led-on.webp', 'pecas/marca.webp', 'pecas/mascara.webp', 'pecas/papel.webp', 'pecas/parafuso.webp', 'pecas/quadro.webp', 'pecas/reflexo.webp', 'pecas/remoto.webp', 'pecas/tecla-ambar.webp', 'pecas/tecla-clara-funda.webp', 'pecas/tecla-clara.webp', 'pecas/tecla-preta-funda.webp', 'pecas/tecla-preta.webp', 'pecas/tecla-vermelha-funda.webp', 'pecas/tecla-vermelha.webp', 'pecas/tubo-apagado.webp', 'pecas/visor.webp'];
self.addEventListener('install', e => e.waitUntil(caches.open(COFRE).then(c => c.addAll(PECAS.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(l => Promise.all(l.filter(n => n.startsWith('cinescopio-') && n !== COFRE).map(n => caches.delete(n)))).then(() => self.clients.claim())));
const PROGRAMA = /(\/|\.html|\.js|\.css|\.webmanifest)$/;
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || !u.href.startsWith(self.registration.scope)) return;
  e.respondWith(caches.open(COFRE).then(async c => {
    const guardada = () => c.match(e.request, { ignoreSearch: true }), buscar = (opc) => fetch(e.request, opc).then(r => { if (r.ok && r.status === 200) c.put(e.request, r.clone()); return r; });
    if (!PROGRAMA.test(u.pathname)) return (await guardada()) || buscar();
    // Programa: a rede primeiro, com quatro segundos de paciência; sem rede, a cópia guardada
    try { const r = await Promise.race([buscar({ cache: 'no-cache' }), new Promise((_, f) => setTimeout(() => f(new Error('demora')), 4000))]); if (r.ok) return r; throw new Error(String(r.status)); }
    catch (x) { return (await guardada()) || buscar(); }
  }));
});
