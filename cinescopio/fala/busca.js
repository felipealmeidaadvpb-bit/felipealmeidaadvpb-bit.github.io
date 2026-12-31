'use strict';
/* Busca um arquivo de modelo, confere a impressão digital e guarda no aparelho. Trabalha fora da página e é encerrado ao terminar:
   assim toda a memória gasta no caminho (pedaços recebidos, descompactação) volta de uma vez, o que importa em telefone e tablet. */
const dorme = ms => new Promise(ok => setTimeout(ok, ms));
let visto = 0; const anda = (n, total) => { const a = performance.now(); if (a - visto > 300) { visto = a; postMessage({ t: 'anda', n, total }); } };
/* Um endereço: grava direto no espaço reservado e, se a ligação cair no meio, continua de onde parou */
async function descer(u, tam) {
  let b = null, n = 0, erro;
  for (let t = 0; t < 3; t++) {
    if (t) await dorme(900 * t);
    let r; try { r = await fetch(u, { credentials: 'omit', headers: n ? { Range: `bytes=${n}-` } : {} }); } catch (e) { erro = e; n = 0; continue; }
    if (!r.ok) throw new Error(`${new URL(u).host} respondeu ${r.status}`); // recusa do servidor: passa ao endereço seguinte
    const resto = +r.headers.get('content-length') || 0, soltos = [];
    if (n && (r.status !== 206 || n + resto !== b.length)) n = 0; // o servidor recomeçou do início
    if (!n) b = resto ? new Uint8Array(resto) : null;
    let m = n;
    try {
      const l = r.body.getReader();
      for (;;) { const { done, value } = await l.read(); if (done) break;
        if (b && m + value.length <= b.length) b.set(value, m); else { if (b) { soltos.push(b.slice(0, m)); b = null; } soltos.push(value); }
        m += value.length; anda(m, Math.max(m, b ? b.length : resto || tam || 0)); }
    } catch (e) { erro = e; n = b ? m : 0; continue; }
    if (b && m === b.length) return b.buffer;
    if (!b) { const j = new Uint8Array(m); let o = 0; for (const x of soltos) { j.set(x, o); o += x.length; } return j.buffer; }
    erro = new Error('arquivo incompleto'); n = m;
  }
  throw erro;
}
async function abrir(b, tam) {
  const c = new Uint8Array(b, 0, 2); if (c[0] !== 0x1f || c[1] !== 0x8b) return b;
  const l = new ReadableStream({ start(k) { k.enqueue(new Uint8Array(b)); k.close(); } }).pipeThrough(new DecompressionStream('gzip')).getReader(), p = []; let z = tam ? new Uint8Array(tam) : null, n = 0;
  for (;;) { const { done, value } = await l.read(); if (done) break; if (z && n + value.length <= z.length) z.set(value, n); else { if (z) { p.push(z.slice(0, n)); z = null; } p.push(value); } n += value.length; }
  try { b.transfer?.(0); } catch (e) { /* navegador sem esse recurso */ } // o original compactado sai da memória já
  if (z && n === z.length) return z.buffer;
  const j = new Uint8Array(n); let o = 0; for (const x of z ? [z.subarray(0, n)] : p) { j.set(x, o); o += x.length; } return j.buffer;
}
const digital = async b => [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].map(x => x.toString(16).padStart(2, '0')).join('');
const guardar = (chave, b) => new Promise(ok => { const r = indexedDB.open('cinescopio-fala', 1); r.onupgradeneeded = () => r.result.createObjectStore('pecas'); r.onerror = () => ok(String(r.error && r.error.name || 'banco')); r.onsuccess = () => { try { const t = r.result.transaction('pecas', 'readwrite'); t.objectStore('pecas').put(b, chave); t.oncomplete = () => ok(''); t.onerror = t.onabort = () => ok(String(t.error && t.error.name || 'gravação')); } catch (e) { ok(String(e && e.name || e)); } }; });
/* aberta: 1 = a impressão digital é a do arquivo já aberto; 2 = é a do arquivo como veio, que é guardado aberto; 0 = fica como veio */
onmessage = async ({ data: d }) => {
  let erro;
  // Todos os endereços, em até quatro voltas com espera crescente: uma recusa passageira do servidor não derruba a legenda
  for (let volta = 0; volta < 4; volta++) {
    if (volta) await dorme([0, 2500, 7000, 16000][volta]);
    for (const u of d.urls) try {
      let b = await descer(u, d.tam); if (d.aberta === 1) b = await abrir(b, d.tam);
      if (d.sha && await digital(b) !== d.sha) throw new Error('arquivo diferente do esperado');
      if (d.aberta === 2) b = await abrir(b);
      const semLugar = await guardar(d.chave, b); return postMessage({ t: 'pronto', buf: b, semLugar }, [b]);
    } catch (e) { erro = e; }
  }
  postMessage({ t: 'erro', m: String(erro && erro.message || erro) });
};
