'use strict';
/* Legendas em português, feitas no próprio aparelho: o som de cada trecho é lido antes de tocar, para que a legenda acompanhe a fala. */
const Legendas = (() => {
  const HZ = 16000, RAIZ = 'fala/', HF = 'https://huggingface.co/', DAPPLE = /Apple/.test(navigator.vendor), NOPC = !!window.cinescopio;
  // Os reconhecedores vêm do repositório do tinyasr; os tradutores, da Mozilla ou de cópias idênticas. Todos são conferidos pela impressão digital publicada
  const MOZ = 'https://storage.googleapis.com/moz-fx-translations-data--303e-prod-translations-data/models/';
  const deAsr = n => [FALA_PAC[n][2] && `${HF}TelegramMessenger/TinyASR/resolve/${FALA_REV[1]}/models/${n}.tzf.gz`, `https://raw.githubusercontent.com/dkaraush/tinyasr/${FALA_REV[0]}/models/${n}.tzf.gz`].filter(Boolean);
  const deMt = ([f, , , g, p]) => [NOPC && g && MOZ + g, DAPPLE && f && 'https://firefox-settings-attachments.cdn.mozilla.net/main-workspace/translations-models/' + f, p && `${HF}pisar/firefox-translations-models/resolve/${FALA_REV[2]}/${p}`].filter(Boolean);
  const deCopia = (p, g) => [NOPC && g && MOZ + g, `${HF}mukowaty/firefox-translations/resolve/${FALA_REV[3]}/${p}`].filter(Boolean);
  const nomes = new Intl.DisplayNames('pt-BR', { type: 'language' }), nome = l => { try { return ({ sr: 'sérvio', no: 'norueguês', yue: 'cantonês', fa: 'persa', ku: 'curdo' })[l] || nomes.of(l); } catch { return l; } };
  const caixa = document.getElementById('lg'); let ligadas = true, vez = 0, estado = null, aviso = () => {}, video, faixa = null;

  /* ---------- Peças guardadas no aparelho: cada idioma é baixado uma única vez ---------- */
  const banco = new Promise((ok, f) => { const r = indexedDB.open('cinescopio-fala', 1); r.onupgradeneeded = () => r.result.createObjectStore('pecas'); r.onsuccess = () => ok(r.result); r.onerror = () => f(r.error); });
  const pedir = (modo, f) => banco.then(b => new Promise((ok, falha) => { const q = f(b.transaction('pecas', modo).objectStore('pecas')); q.onsuccess = () => ok(q.result); q.onerror = () => falha(q.error); }));
  const andando = new Map(), quanto = new Map(), espera = []; let ativos = 0;
  const parou = e => e?.name === 'AbortError', fora = () => new DOMException('interrompido', 'AbortError');
  // Um arquivo por vez: a rede fica para a imagem, e a memória de trabalho de cada arquivo (até 140 MB por instantes) não se soma à do seguinte
  const vaga = e => new Promise((ok, f) => { const q = { entra: () => { ativos++; e.para = null; ok(); } }; if (ativos < 1) return q.entra(); espera.push(q); e.para = () => { const i = espera.indexOf(q); if (i >= 0) espera.splice(i, 1); f(fora()); }; });
  const livre = () => { ativos--; espera.shift()?.entra(); };
  /* Cada arquivo é buscado, conferido e guardado por um ajudante à parte (fala/busca.js), encerrado ao terminar: a memória gasta no caminho volta inteira */
  const buscar = (chave, urls, tam, sha, aberta, e) => new Promise((ok, f) => {
    const w = new Worker(RAIZ + 'busca.js'), fim = () => { w.terminate(); e.para = null; }; e.para = () => { fim(); f(fora()); }; w.onerror = x => { fim(); f(new Error(x.message || 'busca')); };
    w.onmessage = ({ data: d }) => { if (d.t === 'anda') { quanto.set(chave, [d.n, d.total]); return progresso(); } fim(); if (d.semLugar) api.semLugar = d.semLugar; d.t === 'pronto' ? ok(d.buf) : f(new Error(d.m)); };
    w.postMessage({ chave, urls, tam, sha, aberta });
  });
  function peca(chave, urls, tam, sha, aberta, grupo) {
    let e = andando.get(chave);
    if (!e) {
      e = { para: null, parado: false, usos: 0, grupos: new Set() };
      e.p = (async () => {
        const g = await pedir('readonly', s => s.get(chave)).catch(() => null); if (g) return g; if (e.parado) throw fora();
        await vaga(e); try { return await buscar(chave, urls, tam, sha, aberta, e); } finally { livre(); }
      })().finally(() => { andando.delete(chave); quanto.delete(chave); avisar(); });
      andando.set(chave, e);
    }
    e.usos++; e.grupos.add(grupo); return e.p.then(b => e.usos > 1 ? b.slice(0) : b);
  }
  /* Ao trocar de canal, o que mal começou a descer e não serve ao canal novo é interrompido */
  function interromper(ficam) { for (const [k, e] of andando) { if ([...e.grupos].some(g => ficam.has(g))) continue; const q = quanto.get(k); if (!q || q[0] < q[1] * .5) { e.parado = true; e.para?.(); } } }
  const grupos = l => { const i = l !== 'pt' && FALA_IDI[l]; return new Set(i ? ['asr:' + i[0], 'mt:en-pt', ...(i[2] ? ['mt:' + i[2]] : [])] : []); };
  /* Abre o que veio compactado; com solta, o original sai da memória na hora, sem esperar a limpeza do navegador */
  const largar = b => { try { b.transfer?.(0); } catch { /* navegador sem esse recurso */ } };
  async function abrir(b, solta, tam) {
    const c = new Uint8Array(b, 0, 2); if (c[0] !== 0x1f || c[1] !== 0x8b) return b;
    const l = new ReadableStream({ start(k) { k.enqueue(new Uint8Array(b)); k.close(); } }).pipeThrough(new DecompressionStream('gzip')).getReader(), p = []; let z = tam ? new Uint8Array(tam) : null, n = 0;
    for (;;) { const { done, value } = await l.read(); if (done) break; if (z && n + value.length <= z.length) z.set(value, n); else { if (z) { p.push(z.slice(0, n)); z = null; } p.push(value); } n += value.length; }
    if (solta) largar(b); if (z && n === z.length) return z.buffer;
    const j = new Uint8Array(n); let o = 0; for (const x of z ? [z.subarray(0, n)] : p) { j.set(x, o); o += x.length; } return j.buffer;
  }
  const daCasa = n => fetch(RAIZ + n).then(r => { if (!r.ok) throw new Error(n); return r.arrayBuffer(); });
  // O reconhecedor é conferido como veio e guardado já aberto, pronto para o uso seguinte
  const pacote = n => peca('asr/' + n + '/' + FALA_PAC[n][1].slice(0, 12), deAsr(n), FALA_PAC[n][0], FALA_PAC[n][1], 2, 'asr:' + n);
  // Primeiro os arquivos em uso no Firefox; se nenhum endereço servir a este navegador, a cópia do acervo público da Mozilla
  const par = k => { const [a, b] = FALA_MT[k], oficial = () => a.every(x => deMt(x).length) ? Promise.all(a.map(x => peca('mt/' + x[2].slice(0, 16), deMt(x), x[1], x[2], 1, 'mt:' + k))) : Promise.reject(new Error('sem endereço')); return oficial().catch(e => { if (parou(e) || !b.length) throw e; return Promise.all(b.map(([p, t, h, g]) => peca('mc/' + h.slice(0, 16), deCopia(p, g), t, h, 2, 'mt:' + k).then(b => abrir(b, true)))); }); };

  /* ---------- Motores: o que ouve nasce com o canal; o que traduz, só quando há idioma estrangeiro, e sai da memória quando não há ---------- */
  let ouvido = null, prontoO = null, gerO = 0, tradutor = null, prontoT = null, gerT = 0, nId = 0, tSolta = null, tPista = null, tNovo = null, nTent = 0;
  const temPac = new Set(), temPar = new Set(), pediuPar = new Map(), pediuPac = new Map(), fila = new Map();
  const MOTIVOS = [[/respondeu (429|5\d\d)/, 'servidor dos modelos ocupado'], [/Failed to fetch|Load failed|NetworkError|network|incompleto/i, 'sem conexão com os modelos'], [/memory|Aborted|alloc|Out of bounds|RangeError/i, 'memória insuficiente'], [/Quota/i, 'sem espaço no aparelho'], [/respondeu 4\d\d|diferente do esperado|sem endereço/, 'modelo fora do ar']];
  const falhou = m => { m = String(m || 'falha'); console.warn('legendas:', m); api.ultimoErro = m; estado = { ...estado, erro: true, motivo: (MOTIVOS.find(([r]) => r.test(m)) || [0, 'falha no motor'])[1] }; avisar(); };
  const nasce = (w, m) => new Promise((ok, f) => { w.onerror = e => f(new Error(e.message || 'motor')); w.onmessage = ({ data: d }) => d.t === 'pronto' ? ok() : f(new Error(d.m)); w.postMessage(m, Object.values(m).filter(x => x instanceof ArrayBuffer)); });
  function ligarOuvido() {
    return prontoO ||= (async () => {
      const g = gerO, w = new Worker(RAIZ + 'ouvido.js'); ouvido = w;
      try {
        const [rapido, vad, lid] = await Promise.all([daCasa('tinyasr-relaxed.wasm').then(b => WebAssembly.validate(b) ? b : daCasa('tinyasr.wasm')), daCasa('silero_vad.onnx.gz').then(abrir), daCasa('tinylid.bin.gz').then(abrir)]);
        await nasce(w, { t: 'init', wasm: rapido, vad, lid }); if (g !== gerO) throw fora();
        w.onmessage = ouviu; w.onerror = e => pane('ouvido', e.message); navigator.storage?.persist?.().catch(() => {});
      } catch (e) { w.terminate(); if (g === gerO) { prontoO = null; ouvido = null; } throw e; }
    })();
  }
  function ligarTradutor() {
    return prontoT ||= (async () => {
      const g = gerT, w = new Worker(RAIZ + 'tradutor.js'); tradutor = w;
      try { await nasce(w, { t: 'init', wasm: await daCasa('bergamot-translator-worker.wasm') }); if (g !== gerT) throw fora(); w.onmessage = traduziu; w.onerror = e => pane('tradutor', e.message); }
      catch (e) { w.terminate(); if (g === gerT) { prontoT = null; tradutor = null; } throw e; }
    })();
  }
  function desligarOuvido() { gerO++; ouvido?.terminate(); ouvido = null; prontoO = null; temPac.clear(); pediuPac.clear(); }
  /* O tradutor não devolve a memória que usou: ao mudar de idioma, ou quando deixa de ser preciso, ele é encerrado e nasce outro, vazio */
  function desligarTradutor(mt) { gerT++; tradutor?.terminate(); tradutor = null; prontoT = null; temPar.clear(); pediuPar.clear(); for (const [id, d] of fila) if (mt !== undefined && (!d.mt || d.mt === mt)) { d.foi = false; setTimeout(() => mandar(id), 0); } else fila.delete(id); }
  function soltarDepois(ms, tudo) { clearTimeout(tSolta); tSolta = setTimeout(() => { desligarTradutor(); if (tudo) desligarOuvido(); }, ms); }
  /* Um motor que parou (falta de memória, por exemplo) é encerrado; se o canal continuar pedindo legenda, nasce outro mais adiante */
  function pane(qual, m) { const minha = vez, l = estado?.l; if (qual === 'ouvido') desligarOuvido(); else desligarTradutor(); falhou(m); clearTimeout(tNovo); if (estado.motivo === 'memória insuficiente') return; /* insistir só pioraria: fica o aviso até a troca de canal */ tNovo = setTimeout(() => { if (minha !== vez || !ligadas) return; if (qual === 'ouvido') escutar(minha); if (l && l !== 'pt') querer(l); }, Math.min(60000, 8000 * 2 ** nTent++)); }
  const levarPac = n => { if (!pediuPac.has(n)) { const g = gerO; pediuPac.set(n, Promise.all([ligarOuvido(), pacote(n).then(b => abrir(b, true))]).then(([, b]) => { if (g !== gerO) throw fora(); ouvido.postMessage({ t: 'pacote', nome: n, buf: b }, [b]); }).catch(e => { if (g === gerO) pediuPac.delete(n); throw e; })); } return pediuPac.get(n); };
  function levarPar(k) {
    if (k !== 'en-pt') for (const q of pediuPar.keys()) if (q !== 'en-pt' && q !== k) { desligarTradutor(k); break; }
    // O par do português entra primeiro no tradutor: nessa ordem os dois juntos ocupam menos memória (433 MB contra 517 MB, medidos com o ucraniano)
    if (!pediuPar.has(k)) { const g = gerT, antes = k === 'en-pt' ? null : levarPar('en-pt').catch(() => {}); pediuPar.set(k, Promise.all([ligarTradutor(), par(k), antes]).then(([, bufs]) => { if (g !== gerT) throw fora(); tradutor.postMessage({ t: 'par', par: k, bufs }, bufs); }).catch(e => { if (g === gerT) pediuPar.delete(k); throw e; })); }
    return pediuPar.get(k);
  }
  const preparar = l => { const i = FALA_IDI[l]; return i ? Promise.all([levarPac(i[0]), levarPar('en-pt'), i[2] && levarPar(i[2])]) : Promise.resolve(); };
  /* Garante os motores do idioma do canal; se a rede falhar, insiste enquanto o canal estiver sintonizado */
  function querer(l) {
    const minha = vez; clearTimeout(tNovo); clearTimeout(tSolta);
    preparar(l).then(() => { if (minha !== vez) return; nTent = 0; if (estado?.erro) { delete estado.erro; delete estado.motivo; avisar(); } })
      .catch(e => { if (minha !== vez || !ligadas) return; if (parou(e)) { tNovo = setTimeout(() => { if (minha === vez && estado?.l === l) querer(l); }, 600); return; } falhou(e.message); tNovo = setTimeout(() => { if (minha === vez) querer(l); }, Math.min(60000, 8000 * 2 ** nTent++)); });
  }
  addEventListener('online', () => { if (ligadas && estado?.erro && estado.l && estado.l !== 'pt') { nTent = 0; querer(estado.l); } });
  function escutar(minha) { return ligarOuvido().then(() => { if (minha === vez) ouvido.postMessage({ t: 'canal', vez: minha, pista: pistaAtual }); }).catch(e => { if (minha === vez && !parou(e)) pane('ouvido', e.message); }); }
  let pistaAtual = '';

  /* ---------- Som: separa o áudio do trecho que o tocador acabou de receber ---------- */
  const u32 = (b, o) => (b[o] << 24 | b[o + 1] << 16 | b[o + 2] << 8 | b[o + 3]) >>> 0, u16 = (b, o) => b[o] << 8 | b[o + 1];
  function* caixas(b, a, f) { while (a + 8 <= f) { let n = u32(b, a), h = 8; if (n === 1) { n = u32(b, a + 8) * 4294967296 + u32(b, a + 12); h = 16; } else if (!n) n = f - a; if (n < h) return; yield [String.fromCharCode(b[a + 4], b[a + 5], b[a + 6], b[a + 7]), a + h, Math.min(f, a + n), a]; a += n; } }
  const acha = (b, a, f, ...via) => { for (const v of via) { let z = null; for (const c of caixas(b, a, f)) if (c[0] === v) { z = c; break; } if (!z) return null; a = z[1]; f = z[2]; } return [a, f]; };
  function lerInicio(b) {
    const moov = acha(b, 0, b.length, 'moov'); if (!moov) return null; let t = null; const trex = new Map();
    for (const [k, a, f] of caixas(b, ...moov)) {
      if (k === 'mvex') for (const [q, x] of caixas(b, a, f)) if (q === 'trex') trex.set(u32(b, x + 4), { dur: u32(b, x + 12), tam: u32(b, x + 16) });
      if (k !== 'trak' || t) continue; const h = acha(b, a, f, 'mdia', 'hdlr'); if (!h || String.fromCharCode(...b.subarray(h[0] + 8, h[0] + 12)) !== 'soun') continue;
      const tk = acha(b, a, f, 'tkhd'), md = acha(b, a, f, 'mdia', 'mdhd'), sd = acha(b, a, f, 'mdia', 'minf', 'stbl', 'stsd'), e = [...caixas(b, sd[0] + 8, sd[1])][0]; if (!e) return null;
      t = { id: u32(b, tk[0] + (b[tk[0]] ? 20 : 12)), escala: u32(b, md[0] + (b[md[0]] ? 20 : 12)), tipo: e[0], canais: u16(b, e[1] + 16) };
      if (e[0] === 'mp4a') { const v = u16(b, e[1] + 8), es = [...caixas(b, e[1] + 28 + (v === 1 ? 16 : v === 2 ? 36 : 0), e[2])].find(q => q[0] === 'esds'); if (es) {
        let p = es[1] + 4; const tam = () => { let n = 0, q; do { q = b[p++]; n = n << 7 | q & 127; } while (q & 128); return n; };
        while (p < es[2]) { const g = b[p++], n = tam(); if (g === 3) { const x = b[p + 2]; p += 3 + (x & 128 ? 2 : 0) + (x & 64 ? 1 + b[p + 3] : 0) + (x & 32 ? 2 : 0); } else if (g === 4) p += 13; else if (g === 5) { t.asc = b.slice(p, p + n); break; } else p += n; }
      } }
    }
    if (t) { Object.assign(t, trex.get(t.id)); if (t.asc) { let o = 0; const bits = n => { let r = 0; while (n--) { r = r << 1 | t.asc[o >> 3] >> 7 - (o & 7) & 1; o++; } return r; }, ob = () => { const a = bits(5); return a === 31 ? 32 + bits(6) : a; }, fr = () => { const i = bits(4); if (i === 15) bits(24); return i; }; let a = ob(); const i = fr(), c = bits(4); if (a === 5 || a === 29) { fr(); a = ob(); } t.adts = a <= 4 && i < 13 ? [a - 1, i, c || t.canais] : null; } }
    return t;
  }
  function amostras(b, t) {
    const l = []; let ini = null;
    for (const [k, a, f, m0] of caixas(b, 0, b.length)) if (k === 'moof') for (const [q, x, y] of caixas(b, a, f)) if (q === 'traf') {
      const th = acha(b, x, y, 'tfhd'); if (!th || u32(b, th[0] + 4) !== t.id) continue; const fl = u32(b, th[0]) & 0xffffff; let p = th[0] + 8, dur = t.dur, tam = t.tam; if (fl & 1) p += 8; if (fl & 2) p += 4; if (fl & 8) { dur = u32(b, p); p += 4; } if (fl & 16) tam = u32(b, p);
      const td = acha(b, x, y, 'tfdt'), base = td ? b[td[0]] ? u32(b, td[0] + 4) * 4294967296 + u32(b, td[0] + 8) : u32(b, td[0] + 4) : 0; if (ini == null) ini = base; let pos = a;
      for (const [r, z] of caixas(b, x, y)) if (r === 'trun') { const g = u32(b, z) & 0xffffff, n = u32(b, z + 4); let o = z + 8; if (g & 1) { pos = m0 + (u32(b, o) | 0); o += 4; } if (g & 4) o += 4; for (let i = 0; i < n; i++) { let d = dur, s = tam; if (g & 256) { d = u32(b, o); o += 4; } if (g & 512) { s = u32(b, o); o += 4; } if (g & 1024) o += 4; if (g & 2048) o += 4; l.push([b.subarray(pos, pos + s), d]); pos += s; } }
    }
    return { l, ini };
  }
  let oac = null, trilha = {}, vaiSom = Promise.resolve();
  function adts(l, [perfil, fr, ch]) { let n = 0; for (const [d] of l) n += d.length + 7; const r = new Uint8Array(n); let o = 0; for (const [d] of l) { const t = d.length + 7; r[o] = 0xff; r[o + 1] = 0xf1; r[o + 2] = perfil << 6 | fr << 2 | ch >> 2; r[o + 3] = (ch & 3) << 6 | t >> 11; r[o + 4] = t >> 3 & 255; r[o + 5] = (t & 7) << 5 | 0x1f; r[o + 6] = 0xfc; r.set(d, o + 7); o += t; } return r.buffer; }
  function mono(a) { const n = a.numberOfChannels, x = a.getChannelData(0).slice(); if (n > 2) { const c = a.getChannelData(2), e = a.getChannelData(1); for (let i = 0; i < x.length; i++) x[i] = c[i] * .7 + (x[i] + e[i]) * .15; } else if (n === 2) { const e = a.getChannelData(1); for (let i = 0; i < x.length; i++) x[i] = (x[i] + e[i]) / 2; } return x; }
  async function decifrar(b, off, minha, inicio) {
    const C = window.OfflineAudioContext || window.webkitOfflineAudioContext; oac ||= new C(1, HZ, HZ);
    const k = String.fromCharCode(b[4], b[5], b[6], b[7]); let t0, x;
    if (/ftyp|moov|styp|moof|sidx|emsg|prft/.test(k)) {
      const t = lerInicio(b); if (t) { trilha = { ...t, inicio: b.slice(0) }; if (!acha(b, 0, b.length, 'moof')) return; } if (!trilha.id) return;
      const { l, ini } = amostras(b, trilha); if (!l.length) return; const E = trilha.escala, dura = l.reduce((s, q) => s + q[1], 0); t0 = ini / E + (off || 0);
      if (trilha.adts) { const emenda = trilha.fim != null && Math.abs(trilha.fim - ini) < E * .05 ? trilha.cauda : [], corte = emenda.reduce((s, q) => s + q[1], 0) / E; trilha.cauda = l.slice(-2).map(([d, u]) => [d.slice(), u]); trilha.fim = ini + dura; x = mono(await oac.decodeAudioData(adts([...emenda, ...l], trilha.adts))); if (corte) x = x.slice(Math.round(corte * HZ)); }
      else { const j = new Uint8Array(trilha.inicio.length + b.length); j.set(trilha.inicio); j.set(b, trilha.inicio.length); x = mono(await oac.decodeAudioData(j.buffer)); }
    } else { t0 = off; x = mono(await oac.decodeAudioData(b.slice().buffer)); }
    api.desvio = +(t0 - inicio).toFixed(2);
    if (minha === vez && x.length && ouvido) { api.ouvido += x.length / HZ; ouvido.postMessage({ t: 'som', vez: minha, t0, x, agora: video.currentTime }, [x.buffer]); }
  }
  function som(d) {
    if (!ligadas || d.type === 'video' || !prontoO) return; const b = d.data.slice(), minha = vez, off = /^(ftyp|moov|styp|moof|sidx|emsg|prft)$/.test(String.fromCharCode(b[4], b[5], b[6], b[7])) ? d.offset : d.frag.start;
    vaiSom = vaiSom.then(() => prontoO).then(() => minha === vez && decifrar(b, off, minha, (d.part || d.frag).start)).catch(e => { if (!api.falhas++) { api.erroSom = String(e && e.message || e); console.warn('som:', api.erroSom); } });
  }

  /* ---------- Do que se ouviu à legenda ---------- */
  let frases = [], parcial = null;
  function ouviu({ data: d }) {
    if (d.t === 'erro') return pane('ouvido', d.m); if (d.t === 'carregado') { temPac.add(d.nome); return avisar(); } if (d.t === 'saiu') { temPac.delete(d.nome); pediuPac.delete(d.nome); return; } if (d.vez !== vez) return;
    if (d.t === 'idioma') {
      const era = estado?.l; estado = { l: d.l, p: d.p, tem: d.tem, pista: estado?.pista }; api.desde = Math.round(performance.now() - nasceu); clearTimeout(tPista); clearTimeout(tNovo); nTent = 0; if (era !== d.l) limpar();
      interromper(d.tem ? grupos(d.l) : new Set());
      if (d.l !== 'pt' && d.tem) querer(d.l); else soltarDepois(15000, false); // em português, ou em idioma sem legenda, o tradutor sai da memória
      avisar(true);
    }
    else if (d.t === 'fase') { if (!estado?.l && estado?.fase !== d.fase) { estado = { ...estado, fase: d.fase }; avisar(); } }
    else if (d.t === 'quer') querer(d.l);
    else if (d.t === 'frase') { const id = ++nId; fila.set(id, d); if (!d.fim) for (const [k, q] of fila) if (k < id && !q.fim && !q.foi) fila.delete(k); mandar(id); }
  }
  function mandar(id) {
    const d = fila.get(id); if (!d) return; d.foi = true;
    Promise.all([levarPar('en-pt'), d.mt && levarPar(d.mt)]).then(() => { if (fila.has(id) && tradutor) tradutor.postMessage({ t: 'traduz', id, mt: d.mt, s: d.s }); })
      .catch(e => { if (parou(e) && fila.has(id) && d.vez === vez && d.l === estado?.l && (d.n = (d.n || 0) + 1) < 4) return void setTimeout(() => mandar(id), 300); fila.delete(id); if (!parou(e) && d.vez === vez && !estado?.erro) falhou(e.message); });
  }
  function traduziu({ data: d }) {
    if (d.t === 'carregado') { temPar.add(d.par); return avisar(); } if (d.t === 'saiu') { temPar.delete(d.par); pediuPar.delete(d.par); return; } const f = fila.get(d.id); if (d.id) fila.delete(d.id);
    if (d.t === 'erro') return pane('tradutor', d.m); if (!f || f.vez !== vez) return; if (d.falta) { fila.set(d.id, f); mandar(d.id); return; } // o tradutor saiu da memória: volta e traduz
    if (estado?.erro) { delete estado.erro; delete estado.motivo; avisar(); } const agora = video.currentTime, q = { a: f.a, b: f.b, pt: d.pt, s: f.s, l: f.l }; if (!q.pt) return; api.traduzidas++;
    if (!f.fim) { parcial = q; return desenhar(); }
    if (parcial && parcial.a < q.b) parcial = null; if (q.b < agora - 6) { api.perdidas++; return; }
    if (q.b < agora + .6) { q.a = Math.max(agora, frases.at(-1)?.b || 0); q.b = q.a + Math.max(1.6, q.pt.length / 17); q.tarde = true; }
    frases.push(q); api.feitas.push(q); if (api.feitas.length > 400) api.feitas.shift(); frases = frases.filter(z => z.b > agora - 4).sort((x, y) => x.a - y.a);
    try { const C = window.VTTCue; if (faixa && C) faixa.addCue(new C(q.a, Math.max(q.a + 1.2, q.b + .4), q.pt)); } catch { /* sem faixa de texto */ }
    desenhar();
  }

  /* ---------- Na tela: até duas linhas, cada qual a seu tempo ---------- */
  let cpl = 38, escrito = null;
  function medir() {
    const r = document.createElement('span'), era = caixa.hidden; r.textContent = 'abcdeimnor '.repeat(4); r.style.cssText = 'position:absolute;visibility:hidden;white-space:pre;padding:0'; caixa.hidden = false; caixa.append(r);
    const l = r.getBoundingClientRect().width / 44, e = getComputedStyle(caixa), w = caixa.clientWidth - parseFloat(e.paddingLeft) - parseFloat(e.paddingRight); r.remove(); caixa.hidden = era;
    if (l > 0 && w > 0) cpl = Math.max(16, Math.min(42, Math.floor(w / l - 1.3)));
  }
  function linhas(t) { const l = ['']; for (const p of t.split(/\s+/)) { const u = l.length - 1; if (l[u] && l[u].length + 1 + p.length > cpl) l.push(p); else l[u] += (l[u] ? ' ' : '') + p; } return l; }
  function paginas(q) {
    if (q.cpl === cpl) return q.pag; const l = linhas(q.pt), g = []; for (let i = 0; i < l.length; i += 2) g.push(l.slice(i, i + 2));
    if (g.length > 1 && g.at(-1).length === 1 && g.at(-1)[0].length < 12) { const u = g.pop()[0], v = g.at(-1); g.splice(-1, 1, [v[0]], [v[1], u]); }
    const n = g.map(x => x.join(' ').length), tot = n.reduce((a, b) => a + b, 0), dura = Math.max(q.b - q.a, 1.1); let a = q.a; q.pag = g.map((x, i) => { const p = { a, b: a + dura * n[i] / tot, l: x }; a = p.b; return p; }); q.cpl = cpl; return q.pag;
  }
  function desenhar() {
    let l = null; if (ligadas && estado?.l !== 'pt' && video) {
      const t = video.currentTime + .12; let at = null; for (const q of frases) if (q.a <= t) at = q;
      if (at) { const pg = paginas(at), p = pg.findLast(x => x.a <= t) || pg[0]; if (t < p.b + (p === pg.at(-1) ? 1.3 : 0)) l = p.l; }
      if (parcial && parcial.a <= t && (!at || at.a <= parcial.a) && t < parcial.b + 4) l = linhas(parcial.pt).slice(-2);
    }
    const s = l ? l.join('\n') : ''; if (s === escrito) return; escrito = s; caixa.hidden = !s; caixa.replaceChildren(...(l || []).map(x => { const e = document.createElement('span'); e.textContent = x; return e; }));
  }
  setInterval(desenhar, 120);
  function limpar() { frases = []; parcial = null; fila.clear(); desenhar(); }

  /* ---------- Avisos ---------- */
  let tProg = 0; function progresso() { const a = performance.now(); if (a - tProg > 350) { tProg = a; avisar(); } }
  let nasceu = 0; const quer = l => { const i = FALA_IDI[l]; return i ? !(temPac.has(i[0]) && temPar.has('en-pt') && (!i[2] || temPar.has(i[2]))) : false; };
  function avisar(novo) { let p = null, mb = 0; if (estado?.tem && quer(estado.l)) { let a = 0, b = 0; for (const [x, y] of quanto.values()) { a += x; b += y; } p = b ? Math.floor(100 * a / b) : 0; mb = Math.round(b / 1048576); } aviso(estado, p, novo, mb); }

  const api = {
    ouvido: 0, falhas: 0, desde: 0, desvio: 0, traduzidas: 0, perdidas: 0, feitas: [], ultimoErro: '', erroSom: '', semLugar: '', nome,
    get estado() { return estado; }, get frases() { return frases; }, get cpl() { return cpl; }, get ligadas() { return ligadas; },
    pista: c => FALA_PISTAS[c.n - 1] || '', som, medir,
    montar(v, f, sim) { video = v; aviso = f; ligadas = sim; try { faixa = v.addTextTrack('subtitles', 'Português', 'pt'); faixa.mode = 'hidden'; v.addEventListener('webkitbeginfullscreen', () => { faixa.mode = ligadas ? 'showing' : 'hidden'; }); v.addEventListener('webkitendfullscreen', () => { faixa.mode = 'hidden'; }); } catch { faixa = null; } },
    canal(c) {
      vez++; nasceu = performance.now(); estado = null; trilha = {}; vaiSom = Promise.resolve(); api.ouvido = api.falhas = api.desde = api.traduzidas = api.perdidas = nTent = 0; api.feitas = []; api.erroSom = ''; clearTimeout(tPista); clearTimeout(tNovo); limpar(); if (faixa?.cues) for (const q of [...faixa.cues]) faixa.removeCue(q);
      if (!ligadas || !c) { interromper(new Set()); soltarDepois(4000, true); return avisar(); } // nada a legendar: os motores saem da memória
      const minha = vez, l = (pistaAtual = api.pista(c)).split(' ')[0], g = grupos(l); estado = { fase: 'ouvindo', pista: l }; avisar(); interromper(g); clearTimeout(tSolta); if (!g.size) soltarDepois(15000, false);
      escutar(minha);
      // Os modelos do idioma previsto começam a descer se o canal ficar sintonizado: quem só está passando pelos canais não baixa nada
      if (g.size) tPista = setTimeout(() => { if (minha === vez && !estado?.l) querer(l); }, 1800);
    },
    ligar(sim) { ligadas = sim; if (!sim) { limpar(); } },
    /* O que está acontecendo, em palavras, para conferir no próprio aparelho */
    relato() {
      const e = estado, mem = navigator.deviceMemory ? navigator.deviceMemory + ' GB' : 'não informada';
      return [['Legendas', ligadas ? 'ligadas' : 'desligadas'], ['Idioma previsto', e?.pista ? nome(e.pista) : 'nenhum'], ['Idioma ouvido', e?.l ? `${nome(e.l)} (${Math.round(e.p * 100)}%)` : e?.fase === 'sem-fala' ? 'sem fala até agora' : 'ainda não decidido'],
        ['Som analisado', `${api.ouvido.toFixed(0)} s${api.falhas ? `, ${api.falhas} trechos sem leitura (${api.erroSom})` : ''}`], ['Reconhecedor', !ouvido ? 'fora da memória' : [...temPac].join(', ') || 'sem modelo carregado'], ['Tradutor', !tradutor ? 'fora da memória' : [...temPar].join(', ') || 'sem modelo carregado'],
        ['Descendo agora', [...quanto.values()].map(([a, b]) => `${(a / 1048576).toFixed(0)} de ${(b / 1048576).toFixed(0)} MB`).join('; ') || 'nada'], ['Frases traduzidas', `${api.traduzidas}, ${api.feitas.length} mostradas, ${api.perdidas} atrasadas demais`],
        ['Último erro', api.ultimoErro || 'nenhum'], ['Guardar modelos', api.semLugar ? 'falhou: ' + api.semLugar : 'ok'], ['Memória do aparelho', mem]];
    }
  };
  return api;
})();
