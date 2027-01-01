// Cartucho: guarda o aparelho para abrir sem internet; cada jogo fica guardado depois da primeira vez que é ligado.
const VERSAO = 'cartucho-2';
const CASCO = ['./', 'index.html', 'estilo.css', 'app.js', 'catalogo.js', 'jogo.html', 'som.js', 'manifest.webmanifest', 'licencas.txt',
  'fontes/chakra-petch-latin-400-normal.woff2', 'fontes/chakra-petch-latin-600-normal.woff2', 'fontes/pixelify-sans-latin-wght-normal.woff2',
  'pecas/conjunto.webp', 'pecas/cartucho.webp', 'pecas/luz.webp', 'pecas/vidro.webp', 'icones/icone-192.png', 'icones/icone-512.png', 'icones/icone-180.png',
  'ejs/loader.js', 'ejs/emulator.min.js', 'ejs/emulator.min.css', 'ejs/localization/pt-BR.json'];
const FIXO = /\/(jogos|capas|ejs\/cores|ejs\/compression)\//; // os tocadores (w4, c8) são programa: vêm da rede primeiro, para receber correções
self.addEventListener('install', (e) => { e.waitUntil(caches.open(VERSAO).then((c) => c.addAll(CASCO)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSAO && k !== 'cartucho-jogos').map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  if (FIXO.test(u.pathname)) {      // peças que não mudam: primeiro o que já está guardado
    e.respondWith(caches.open('cartucho-jogos').then(async (c) => { const g = await c.match(e.request, { ignoreSearch: true }); if (g) return g; const r = await fetch(e.request); if (r.ok) c.put(e.request, r.clone()); return r; }));
    return;
  }
  e.respondWith(fetch(e.request).then((r) => { if (r.ok) { const k = r.clone(); caches.open(VERSAO).then((c) => c.put(e.request, k)); } return r; }).catch(() => caches.match(e.request, { ignoreSearch: true }).then((g) => g || Response.error())));
});
