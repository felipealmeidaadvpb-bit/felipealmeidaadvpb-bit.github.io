'use strict';
/* Ouve o som do canal fora da tela principal: reconhece o idioma e escreve o que se fala.
   Motor: tinyasr e tinylid (Apache 2.0), voz detectada por Silero VAD (MIT). */
const HZ = 16000, FIM = /[.!?…。！？।۔؟]["'»”’)\]]*$/, VIRG = /[,;:،、，；]["'»”’)\]]*$/;
let ex, vad, lid, nl, nomes; const pacotes = new Map();
const mem = () => new Uint8Array(ex.memory.buffer);
const texto = p => { if (!p) return ''; const m = mem(); let e = p; while (m[e]) e++; return new TextDecoder().decode(m.slice(p, e)); };
const poe = b => { const p = ex.tinyasr_alloc(b.length); mem().set(b, p); return [p, b.length]; }, solta = ([p, n]) => ex.tinyasr_dealloc(p, n);
const cstr = s => poe(new TextEncoder().encode(s + '\0'));
function comSom(x, f) { const n = x.length * 4, p = ex.tinyasr_alloc(n); new Float32Array(ex.memory.buffer, p, x.length).set(x); try { return f(p, x.length); } finally { ex.tinyasr_dealloc(p, n); } }
const soFala = x => comSom(x, (p, n) => { const o = ex.tinyasr_alloc(n * 4), q = Math.max(0, Number(ex.tinylid_speech(lid, p, n, o))), r = new Float32Array(ex.memory.buffer, o, q).slice(); ex.tinyasr_dealloc(o, n * 4); return r; });
/* Idioma mais provável do trecho; de(l) dá a probabilidade de um idioma determinado */
const idiomaDe = x => comSom(x, (p, n) => {
  const o = ex.tinyasr_alloc(nl * 4), bom = ex.tinylid_predict(lid, p, n, HZ, 0, o) === 0, q = new Float32Array(ex.memory.buffer, o, nl).slice(); ex.tinyasr_dealloc(o, nl * 4); if (!bom) return null;
  const de = l => q.reduce((s, v, i) => s + (nomes[i].split('-')[0] === l ? v : 0), 0), i = q.indexOf(Math.max(...q)); return { l: nomes[i].split('-')[0], p: q[i], de };
});
const junta = (a, b) => { const r = new Float32Array(a.length + b.length); r.set(a); r.set(b, a.length); return r; };
const VAZIO = new Float32Array(0);

function carregar(nome, buf) {
  if (pacotes.has(nome)) return true;
  const emUso = c?.info?.[0]; if (emUso && emUso !== nome && pacotes.has(emUso)) return false; // chegou atrasado o de outro idioma: o que está em uso fica
  for (const [n, m] of pacotes) { ex.tinyasr_free(m); pacotes.delete(n); postMessage({ t: 'saiu', nome: n }); } // um só na memória: o anterior sai antes de o novo entrar, e o espaço é reaproveitado
  const a = poe(new Uint8Array(buf)), v = poe(vad), e = ex.tinyasr_alloc(256), m = ex.tinyasr_load(a[0], a[1], v[0], v[1], e, 256), erro = texto(e);
  solta(a); solta(v); ex.tinyasr_dealloc(e, 256); if (!m) throw new Error(erro || nome); pacotes.set(nome, m); return true;
}
/* Passagem com contexto inteiro sobre um trecho: devolve as palavras com início e fim em segundos */
function ler(m, cod, x) {
  const l = cstr(cod), e = ex.tinyasr_alloc(512); mem()[e] = 0; const f = ex.tinyasr_file_new(m, l[0], 1, e, 512), erro = texto(e); solta(l); ex.tinyasr_dealloc(e, 512); if (!f) throw new Error(erro);
  const w = []; let r; const colhe = () => { while ((r = ex.tinyasr_file_next(f))) w.push(...JSON.parse(texto(r))); };
  comSom(x, (p, n) => ex.tinyasr_file_push(f, p, n)); colhe(); ex.tinyasr_file_finish(f); colhe(); ex.tinyasr_file_free(f);
  return w.filter(y => y.text.trim());
}

/* ---------- Um canal por vez ---------- */
let c = null;
const novo = (vez, pista) => ({ vez, pista: pista || '', som: VAZIO, t0: 0, novoSom: 0, voz: VAZIO, ouvida: 0, grau: 0, idi: '', duvida: '', info: null, agora: 0, pediu: '', tudo: 0, fala: 0, fase: '' });
// Quanto de fala basta para decidir, e com que certeza
const GRAUS = [[1.2, .88], [2, .8], [4, .65], [7, .55], [12, .45]];
/* O idioma esperado do canal pesa mais; os que não têm legenda, muitas vezes confundidos com um vizinho, pesam menos */
/* Idiomas que na fala são quase um só: o identificador reparte a certeza entre eles e nenhum alcança o mínimo.
   A soma do grupo passa a valer para o idioma previsto do canal ou, se nenhum deles é previsto, para o mais provável do grupo */
const GRUPOS = [['sr', 'hr', 'bs'], ['id', 'ms'], ['hi', 'ur']];
function pesar(r, esperados, forca) {
  const prob = new Map(); for (const l of new Set(nomes.map(x => x.split('-')[0]))) if (l !== 'other') prob.set(l, r.de(l));
  for (const g of GRUPOS) { const tem = g.filter(l => prob.has(l)); if (tem.length < 2) continue; const soma = tem.reduce((s, l) => s + prob.get(l), 0), chefe = esperados.find(l => tem.includes(l)) || tem.reduce((a, b) => prob.get(b) > prob.get(a) ? b : a); for (const l of tem) prob.set(l, l === chefe ? soma : 0); }
  let tot = 0, m = null; for (const [l, p] of prob) { const n = p * (esperados.includes(l) ? forca : 1) * (l === 'pt' || FALA_IDI[l] ? 1 : .3); tot += n; if (!m || n > m.n) m = { l, p, n }; }
  tot += r.de('other'); return { l: m.l, p: m.p, certeza: m.p < .2 ? 0 : m.n / tot, de: l => prob.get(l) || 0 };
}
function decidir(l, p) {
  if (c.idi === l) return; c.idi = l; c.info = FALA_IDI[l] || null;
  postMessage({ t: 'idioma', vez: c.vez, l, p, tem: !!c.info });
}
function reconhecer() {
  const s = c.voz.length / HZ, esperados = c.pista.split(' ');
  if (!c.idi) {
    let ult = null;
    while (c.grau < GRAUS.length && s >= GRAUS[c.grau][0]) {
      const [seg, minimo] = GRAUS[c.grau++], r = idiomaDe(c.voz.slice(-Math.round(Math.min(s, Math.max(seg, 8)) * HZ))); if (!r) continue;
      const m = pesar(r, esperados, 5); if (m.certeza >= minimo && (esperados.includes(m.l) || seg > 3 || m.p >= .97)) return decidir(m.l, m.p); ult = m;
    }
    if (c.grau >= GRAUS.length) {
      // Doze segundos de fala e nenhuma certeza: vale o idioma previsto do canal, e a conferência periódica corrige se outro idioma se firmar
      if (ult && esperados[0]) return decidir(esperados[0], ult.de(esperados[0]));
      c.grau = GRAUS.length - 1; c.voz = c.voz.slice(-4 * HZ); // sem idioma previsto: segue ouvindo
    }
  } else if (c.ouvida >= 6 * HZ) { // o programa pode mudar de idioma: confere de tempos em tempos
    c.ouvida = 0; const r = idiomaDe(c.voz.slice(-8 * HZ)); if (!r) return; const m = pesar(r, [c.idi, ...esperados], 3);
    if (m.l === c.idi || m.certeza < .7) { c.duvida = ''; return; }
    if (m.certeza >= .93 || c.duvida === m.l) { escrever(true); c.duvida = ''; decidir(m.l, m.p); } else c.duvida = m.l;
  }
}
function frase(w, base, fim) {
  let s = ''; w.forEach((y, i) => { s += (i && !y.join ? ' ' : '') + y.text.trim(); });
  postMessage({ t: 'frase', vez: c.vez, l: c.idi, mt: c.info[2], a: base + w[0].start, b: base + w[w.length - 1].end, s, fim });
}
/* Fecha as frases completas; o que ainda não terminou espera o próximo trecho de som */
function escrever(tudo) {
  if (!c.info) { if (c.idi && c.som.length > HZ) corta(c.som.length); return; }
  const m = pacotes.get(c.info[0]);
  if (!m) { if (c.pediu !== c.info[0]) { c.pediu = c.info[0]; postMessage({ t: 'quer', pac: c.info[0], mt: c.info[2], l: c.idi }); } if (c.som.length > 40 * HZ) corta(c.som.length - 40 * HZ); return; }
  if (!tudo && c.novoSom < 1.1 * HZ) return;
  c.novoSom = 0;
  for (let volta = 0; volta < 12 && c.som.length > .4 * HZ; volta++) {
    const parte = c.som.length > 15 * HZ ? c.som.subarray(0, 14 * HZ) : c.som, resta = parte.length < c.som.length, dur = parte.length / HZ, w = ler(m, c.info[1], parte), ult = tudo && !resta;
    if (!w.length) { if (resta || dur > 3) { corta(parte.length - .5 * HZ); if (resta) continue; } return; }
    let k = -1; const n = w.length - 1;
    for (let i = n; i >= 0; i--) if (FIM.test(w[i].text) && (i < n || dur - w[i].end >= .7)) { k = i; break; }
    if (ult) k = n;
    if (k < 0 && (resta || dur - w[0].start > 8.5)) { // frase longa demais para esperar: corta na vírgula ou na pausa
      let nota = 0; for (let i = 0; i < n; i++) { const d = w[i].end - w[0].start; if (d < 2.2 || w[i].end > dur - .9) continue; const v = Math.min(1, w[i + 1].start - w[i].end) + (VIRG.test(w[i].text) ? .8 : 0) + d * .05; if (v > nota) { nota = v; k = i; } }
      if (k < 0 && resta) k = n;
    }
    if (k >= 0) {
      let ini = 0; for (let i = 0; i <= k; i++) if (i === k || FIM.test(w[i].text)) { frase(w.slice(ini, i + 1), c.t0, true); ini = i + 1; }
      corta(Math.round((k < n ? (w[k].end + w[k + 1].start) / 2 : Math.min(dur, w[k].end + .15)) * HZ));
      if (resta || (tudo && k < n)) continue;
    } else if (resta) { corta(parte.length); continue; }
    // A fala já está passando na tela e a frase não acabou: mostra o que há, para não atrasar
    const aberto = w.slice(k + 1), base = k >= 0 ? antes : c.t0; if (aberto.length > 1 && !resta && base + aberto[0].start < c.agora + 1.2) frase(aberto, base, false);
    return;
  }
}
let antes = 0;
function corta(n) { n = Math.max(0, Math.min(c.som.length, Math.round(n))); antes = c.t0; c.som = c.som.slice(n); c.t0 += n / HZ; }
function som(t0, x) {
  const fim = c.t0 + c.som.length / HZ;
  if (!c.som.length && !c.novoSom) c.t0 = t0;
  else if (Math.abs(t0 - fim) > .4) { if (t0 < fim && t0 + x.length / HZ > fim) x = x.slice(Math.round((fim - t0) * HZ)); else if (t0 < fim) return; else { escrever(true); c.som = VAZIO; c.t0 = t0; } }
  c.som = c.som.length ? junta(c.som, x) : x; c.novoSom += x.length;
  const f = soFala(x); c.ouvida += f.length; c.voz = junta(c.voz, f); if (c.voz.length > 14 * HZ) c.voz = c.voz.slice(-14 * HZ);
  // Enquanto o idioma não está decidido, conta o que já se sabe: se há fala sendo analisada ou se o canal está sem fala (música, silêncio)
  c.tudo += x.length; c.fala += f.length;
  if (!c.idi) { const fase = c.fala >= .5 * HZ && (c.tudo < 20 * HZ || c.voz.length >= HZ) ? 'identificando' : c.tudo >= 8 * HZ ? 'sem-fala' : ''; if (fase && fase !== c.fase) { c.fase = fase; postMessage({ t: 'fase', vez: c.vez, fase }); } }
}
onmessage = ({ data: d }) => {
  try {
    if (d.t === 'init') {
      importScripts('idiomas.js'); ex = new WebAssembly.Instance(new WebAssembly.Module(d.wasm), { env: { now: () => performance.now() / 1000 } }).exports; vad = new Uint8Array(d.vad);
      let a = poe(new Uint8Array(d.lid)); lid = ex.tinylid_load(a[0], a[1]); solta(a); if (!lid) throw new Error('identificador de idioma'); a = poe(vad); ex.tinylid_set_vad(lid, a[0], a[1]); solta(a);
      nl = ex.tinylid_num_languages(lid); nomes = Array.from({ length: nl }, (_, i) => texto(ex.tinylid_language(lid, i))); postMessage({ t: 'pronto' });
    } else if (d.t === 'canal') c = novo(d.vez, d.pista);
    else if (d.t === 'pacote') { const entrou = carregar(d.nome, d.buf); try { d.buf.transfer?.(0); } catch (e) { /* navegador sem esse recurso: a memória sai na próxima limpeza */ } d.buf = null; postMessage({ t: entrou ? 'carregado' : 'saiu', nome: d.nome }); if (c && entrou) { c.pediu = ''; escrever(false); } }
    else if (d.t === 'som') { if (!c || d.vez !== c.vez) return; c.agora = d.agora; som(d.t0, d.x); reconhecer(); escrever(false); }
  } catch (e) { postMessage({ t: 'erro', m: String(e && e.message || e) }); }
};
