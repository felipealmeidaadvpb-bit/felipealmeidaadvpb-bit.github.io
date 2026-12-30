'use strict';
/* Traduz para o português dentro do próprio aparelho. Motor Bergamot e modelos do Firefox Translations (MPL 2.0). */
let mod, serv, vai = Promise.resolve(); const pares = new Map();
const FUN = { int8_prepare_a: 'int8PrepareAFallback', int8_prepare_b: 'int8PrepareBFallback', int8_prepare_b_from_transposed: 'int8PrepareBFromTransposedFallback', int8_prepare_b_from_quantized_transposed: 'int8PrepareBFromQuantizedTransposedFallback', int8_prepare_bias: 'int8PrepareBiasFallback', int8_multiply_and_add_bias: 'int8MultiplyAndAddBiasFallback', int8_select_columns_of_b: 'int8SelectColumnsOfBFallback' };
const CONF = 'beam-size: 1\nnormalize: 1.0\nword-penalty: 0\ncpu-threads: 0\ngemm-precision: int8shiftAlphaAll\nskip-cost: true\nalignment: soft\nquiet: true\nquiet-translation: true\nmax-length-break: 128\nmini-batch-words: 512\nworkspace: 16\nmax-length-factor: 2.0\n';
/* O motor reserva memória em blocos de 128 MB, exagero para um telefone: aqui os blocos passam a 16 MB (as constantes 128, 1 MB, 128 MB e 256 aparecem juntas) */
function aliviar(b) { const u = new Uint8Array(b), s = [128, 0, 0, 0, 0, 0, 16, 0, 0, 0, 0, 8, 0, 1, 0, 0]; for (let i = u.indexOf(128); i >= 0; i = u.indexOf(128, i + 1)) if (u[i + 6] === 16 && u[i + 11] === 8 && s.every((v, k) => u[i + k] === v)) u[i + 11] = 1; return b; }
function iniciar(wasm) {
  return new Promise((ok, falha) => {
    self.Module = { onAbort: falha, onRuntimeInitialized: () => { mod = self.Module; serv = new mod.BlockingService({ cacheSize: 0 }); ok(); },
      instantiateWasm: (info, aceita) => { const g = Object.fromEntries(Object.entries(FUN).map(([k, n]) => [k, (...a) => self.Module.asm[n](...a)])); WebAssembly.instantiate(aliviar(wasm), { ...info, wasm_gemm: g }).then(r => aceita(r.instance)).catch(falha); return {}; } };
    importScripts('bergamot-translator-worker.js');
  });
}
const memoria = (b, al) => { const m = new mod.AlignedMemory(b.byteLength, al); m.getByteArrayView().set(new Int8Array(b)); return m; };
const POUCO = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && /Safari/.test(navigator.userAgent) && !/Chrome/.test(navigator.userAgent)); // no iPhone e no iPad, um idioma por vez na memória
function carregar(par, [modelo, lex, ...voc]) {
  if (pares.has(par)) return;
  for (const [k, m] of pares) if (k !== 'en-pt' && par !== 'en-pt' && pares.size > (POUCO ? 1 : 2)) { m.delete(); pares.delete(k); postMessage({ t: 'saiu', par: k }); }
  const l = new mod.AlignedMemoryList(); const a = memoria(modelo, 256), b = memoria(lex, 64); voc.forEach(v => l.push_back(memoria(v, 64)));
  pares.set(par, new mod.TranslationModel(CONF, a, b, l, null)); um([pares.get(par)], '.'); // abre já o modelo, um de cada vez, o que gasta menos memória
}
function um(ms, s) {
  const e = new mod.VectorString(), o = new mod.VectorResponseOptions(); e.push_back(s); o.push_back({ alignment: false, html: false, qualityScores: false });
  const r = ms.length > 1 ? serv.translateViaPivoting(...ms, e, o) : serv.translate(ms[0], e, o), t = r.get(0).getTranslatedText(); e.delete(); o.delete(); r.delete(); return t;
}
const traduzir = (mt, s) => um(mt ? [pares.get(mt), pares.get('en-pt')] : [pares.get('en-pt')], s);

/* Os números não podem mudar na tradução: se um só divergiu, volta o que foi dito */
const nums = s => (s.match(/\d[\d.,\u00a0\u202f ]*\d|\d/g) || []).map(n => [n.trim(), n.replace(/\D/g, '')]).filter(n => n[1].length > 2);
function conferir(s, t) {
  const a = nums(s), b = nums(t), fa = a.filter(x => !b.some(y => y[1] === x[1])), fb = b.filter(x => !a.some(y => y[1] === x[1]));
  return fa.length === 1 && fb.length === 1 && a.length === b.length ? t.replace(fb[0][0], fa[0][1].length > 4 ? Number(fa[0][1]).toLocaleString('pt-BR') : fa[0][1]) : t;
}
/* O modelo mistura as duas margens do Atlântico: aqui fica a escrita do Brasil */
const AUX = 'estou|estás|está|estamos|estão|estava|estávamos|estavam|esteve|estiveram|estar|esteja|estejam|continua|continuam|continuamos|anda|andam|ficou|ficaram';
const TROCAS = [[/\b([Aa])cç/g, '$1ç'], [/([Dd])irecç/g, '$1ireç'], [/([Pp])rotecç/g, '$1roteç'], [/([Ss])elecç/g, '$1eleç'], [/([Cc])olecç/g, '$1oleç'], [/([Cc])orrecç/g, '$1orreç'], [/([Rr])edacç/g, '$1edaç'], [/([Ff])racç/g, '$1raç'], [/([Rr])eacç/g, '$1eaç'], [/([Oo])bjec(t)/g, '$1bje$2'], [/([Pp])rojec(t)/g, '$1roje$2'], [/\b([Aa])ctu/g, '$1tu'], [/\b([Aa])ctiv/g, '$1tiv'], [/\b([Aa])cto(s?)\b/g, '$1to$2'], [/\b([Aa])ctor/g, '$1tor'], [/([Dd])irect(o|a)/g, '$1iret$2'], [/([Ee])xact/g, '$1xat'], [/([Óó])ptim/g, '$1tim'], [/([Ee])lectr/g, '$1letr'], [/([Aa])rquitect/g, '$1rquitet'],
  [/ónic/g, 'ônic'], [/ómic/g, 'ômic'], [/énio\b/g, 'ênio'], [/ónio\b/g, 'ônio'], [/émic/g, 'êmic'], [/énci/g, 'ênci'], [/\b([Bb])ebé/g, '$1ebê'], [/\b([Gg])énero/g, '$1ênero'], [/\b([Ff])enómeno/g, '$1enômeno'], [/\b([Gg])énio/g, '$1ênio'],
  [/\b([Ff])acto(s?)\b/g, '$1ato$2'], [/\b([Cc])ontacto/g, '$1ontato'], [/\b([Ee])quipa(s?)\b/g, '$1quipe$2'], [/\bautocarro/g, 'ônibus'], [/\bAutocarro/g, 'Ônibus'], [/\btelemóveis\b/g, 'celulares'], [/\btelemóvel\b/g, 'celular'], [/\butilizador(es)?\b/g, (_m, p) => p ? 'usuários' : 'usuário'], [/\bcomboio(s?)\b/g, 'trem$1'], [/trems\b/g, 'trens'], [/\becrã(s?)\b/g, 'tela$1'], [/\bficheiro/g, 'arquivo'], [/\b([Rr])egisto/g, '$1egistro'], [/\b([Pp])lanear/g, '$1lanejar'], [/\b([Dd])esporto/g, '$1esporte'], [/\b([Mm])ilh(ão|ões) de euros/g, '$1ilh$2 de euros'], [/\b([Mm])il milhões/g, 'bilhões'], [/\b([Mm])oscovo/gi, 'Moscou'], [/\bIrão\b/g, 'Irã'], [/\bTeerão\b/g, 'Teerã'], [/\bVietname\b/g, 'Vietnã'], [/\bPolónia/g, 'Polônia'], [/\bRoménia/g, 'Romênia'], [/\bArménia/g, 'Armênia'], [/\bEslovénia/g, 'Eslovênia'], [/\bEstónia/g, 'Estônia'], [/\bLetónia/g, 'Letônia'], [/\bMadrid\b/g, 'Madri'], [/\bAmesterdão/g, 'Amsterdã'], [/\bQuénia/g, 'Quênia'],
  [new RegExp(`\\b(${AUX}) a (se |me |nos |lhe )?(?!(?:par|mar|bar|lar|ar|altar|lugar)\\b)([a-zà-ú]*)(a|e|i)r(-(?:se|nos|me|lhe))?\\b`, 'gi'), (_m, x, cl, r, v, enc) => `${x} ${cl || ''}${r}${v}ndo${enc || ''}`]];
const brasil = t => TROCAS.reduce((s, [a, b]) => s.replace(a, b), t).replace(/\s+([,.;:!?])/g, '$1').trim();

onmessage = ({ data: d }) => { vai = vai.then(async () => {
  try {
    if (d.t === 'init') { await iniciar(d.wasm); postMessage({ t: 'pronto' }); }
    else if (d.t === 'par') { carregar(d.par, d.bufs); postMessage({ t: 'carregado', par: d.par }); }
    else if (d.t === 'traduz') { if (!pares.has('en-pt') || (d.mt && !pares.has(d.mt))) return postMessage({ t: 'traduzido', id: d.id, falta: true }); postMessage({ t: 'traduzido', id: d.id, pt: brasil(conferir(d.s, traduzir(d.mt, d.s))) }); }
  } catch (e) { postMessage({ t: 'erro', id: d.id, m: String(e && e.message || e) }); }
}); };
