"use strict";
const $ = id => document.getElementById(id);
const el = (t, c, txt) => { const e = document.createElement(t); if (c) e.className = c; if (txt != null) e.textContent = txt; return e; };
const num = n => n.toLocaleString('pt-BR');
const regioes = new Intl.DisplayNames('pt-BR', { type: 'region' });
const nomePais = cc => { try { return cc ? regioes.of(cc) : ''; } catch { return cc; } };
const espera = (f, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => f(...a), ms); }; };
const noIos = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const naTelaInicial = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;

/* ---------- Estado: fica no próprio aparelho ---------- */
const CHAVE = 'meridiano';
let guardado = {}; try { guardado = JSON.parse(localStorage.getItem(CHAVE)) || {}; } catch { /* primeira vez */ }
const S = { chiado: true, salvas: [], ultima: null, faixa: 'mundo', pais: '', dica: false, ...guardado };
if (!Array.isArray(S.salvas)) S.salvas = [];
const gravar = espera(() => { try { localStorage.setItem(CHAVE, JSON.stringify(S)); } catch { /* sem espaço ou navegação privada */ } }, 200);

/* ---------- Diretório público de emissoras: radio-browser.info ---------- */
const SERVIDORES = ['de1.api.radio-browser.info', 'fi1.api.radio-browser.info', 'all.api.radio-browser.info'];
let servidor = 0;
async function api(caminho, params) {
  const q = new URLSearchParams(params || {}).toString(); let erro;
  for (let t = 0; t < SERVIDORES.length; t++) {
    const s = SERVIDORES[(servidor + t) % SERVIDORES.length], corte = new AbortController(), p = setTimeout(() => corte.abort(), 20000);
    try { const r = await fetch(`https://${s}/json/${caminho}${q ? '?' + q : ''}`, { signal: corte.signal }); if (!r.ok) throw new Error('HTTP ' + r.status); const j = await r.json(); servidor = (servidor + t) % SERVIDORES.length; return j; }
    catch (e) { erro = e; } finally { clearTimeout(p); }
  }
  throw erro;
}
function limparNome(n) {
  n = (n || '').replace(/[\s\u0000-\u001f]+/g, ' ')
    .replace(/[\[(][^\])]*\b(aac\+?|mp3|ogg|flac|opus|hls|\d+\s?kbps|\d+\s?kb\/s|\d+k|zy[a-z]?\s?\d+)\b[^\])]*[\])]/gi, '')
    .replace(/^[\s\-_.*#|:~=>+]+|[\s\-_|:~=<]+$/g, '').replace(/ {2,}/g, ' ');
  return n;
}
function ler(s) {
  return { id: s.stationuuid, nome: limparNome(s.name) || 'Emissora sem nome', url: s.url_resolved || s.url, original: s.url, hls: !!s.hls, cc: s.countrycode || '', estado: (s.state || '').trim(),
    idioma: (s.language || '').split(',')[0].trim(), codec: s.codec === 'UNKNOWN' ? '' : (s.codec || '').split(',')[0], kbps: s.bitrate || 0, site: s.homepage || '', cliques: s.clickcount || 0 };
}
function unir(...listas) {
  const vistos = new Set(), saida = [];
  for (const e of listas.flat(Infinity)) {
    const chave = (e.nome + e.cc).toLowerCase().replace(/[^\p{L}\p{N}]/gu, '') || e.id;
    if (!/^https?:/.test(e.url) || vistos.has(chave) || vistos.has(e.url)) continue;
    vistos.add(chave); vistos.add(e.url); saida.push(e);
  }
  return saida;
}
const porAudiencia = l => l.sort((a, b) => b.cliques - a.cliques);
/* Alterna os países, para que cada escala reúna o maior número deles */
function alternar(l) {
  const g = new Map();
  for (const e of l) (g.get(e.cc) || g.set(e.cc, []).get(e.cc)).push(e);
  g.delete('');
  const grupos = [...g.values()], saida = [];
  for (let i = 0; saida.length < l.length && grupos.some(x => x[i]); i++) for (const x of grupos) if (x[i]) saida.push(x[i]);
  return saida;
}
// O Safari só toca, em página segura, emissoras com endereço seguro (https)
const pedir = async p => (await api('stations/search', { order: 'clickcount', reverse: 'true', hidebroken: 'true', is_https: 'true', ...p })).map(ler).filter(e => /^https:/.test(e.url) && !/^(FLV|OGG)$/.test(noIos ? e.codec : ''));

let paises = [];
const paisesProntos = api('countrycodes', { hidebroken: 'true' }).then(l => {
  paises = l.filter(p => /^[A-Z]{2}$/.test(p.name)).map(p => ({ cc: p.name, n: p.stationcount, nome: nomePais(p.name) })).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  for (const p of paises) { const o = el('option', '', p.nome); o.value = p.cc; $('pais').append(o); }
  $('pais').value = S.pais;
}).catch(() => {});

let fonte = { lista: [], fim: true }, vezFonte = 0, topo = null;
async function abrirFonte() {
  const vez = ++vezFonte, texto = $('busca').value.trim(), genero = GENEROS.find(g => g[0] === $('genero').value), faixa = S.faixa, pais = S.pais;
  pag = 0; atualIdx = -1; visiveis = LOTE; $('escala').scrollTop = 0;
  if (faixa === 'guardadas') {
    const t = texto.toLowerCase();
    fonte = { lista: S.salvas.filter(e => !t || (e.nome + ' ' + e.estado + ' ' + nomePais(e.cc)).toLowerCase().includes(t)), fim: true };
    return mostrar(S.salvas.length ? 'Nenhuma emissora guardada com esse nome.' : 'Nada guardado ainda.\nSintonize uma emissora e toque em Guardar.');
  }
  fonte = { lista: [], fim: true }; mostrar('Procurando emissoras…');
  try {
    const base = pais ? { countrycode: pais } : {}, regiao = CONTINENTES[faixa], filtra = l => regiao && !pais ? l.filter(e => regiao.has(e.cc)) : l;
    let nova;
    if (texto || genero) {
      const tags = genero ? genero.slice(1) : [null], pedidos = [], limite = regiao ? 2000 : 500;
      for (const tag of tags) {
        const p = { ...base, limit: limite, ...(tag && { tag }) };
        if (texto) for (const t of new Set([texto, texto.normalize('NFD').replace(/\p{M}/gu, '')])) { pedidos.push(pedir({ ...p, name: t })); if (t.length > 2) pedidos.push(pedir({ ...p, state: t })); }
        else pedidos.push(pedir(p));
      }
      const r = await Promise.allSettled(pedidos); if (r.every(x => x.status === 'rejected')) throw r[0].reason;
      nova = { lista: unir(porAudiencia(filtra(r.flatMap(x => x.value || [])))), fim: true };
    } else if (pais) {
      nova = { lista: [], fim: false, desloca: 0 };
      let andamento = null;
      nova.mais = () => andamento ||= (async () => {
        const l = await pedir({ ...base, limit: 200, offset: nova.desloca }); nova.desloca += 200;
        if (l.length < 150) nova.fim = true;
        nova.lista = unir(nova.lista, l);
      })().finally(() => { andamento = null; });
      await nova.mais();
    } else if (regiao) {
      await paisesProntos;
      const alvos = paises.filter(p => regiao.has(p.cc)).sort((a, b) => b.n - a.n).slice(0, 30), r = [];
      for (let i = 0; i < alvos.length; i += 6) r.push(...await Promise.allSettled(alvos.slice(i, i + 6).map(p => pedir({ countrycode: p.cc, limit: 40 }))));
      if (!r.length || r.every(x => x.status === 'rejected')) throw new Error('sem resposta');
      nova = { lista: alternar(unir(r.map(x => x.value || []).sort((a, b) => (b[0]?.cliques || 0) - (a[0]?.cliques || 0)))), fim: true };
    } else {
      topo ||= await pedir({ limit: 1500 });
      nova = { lista: alternar(unir(topo)), fim: true };
    }
    if (vez !== vezFonte) return;
    fonte = nova;
    mostrar(texto ? `Nenhuma emissora encontrada para “${texto}”.\nTente outro nome ou a faixa Mundo.` : 'Nenhuma emissora com esses filtros.');
  } catch (e) {
    if (vez !== vezFonte) return;
    console.error(e); mostrar('A lista de emissoras não respondeu.\nVerifique a conexão com a internet.', true);
  }
}

/* ---------- Mostrador ----------
   No iPad, os nomes ficam em diagonal, com agulha vertical e escalas.
   No iPhone, a escala corre de cima para baixo e a agulha fica na horizontal. */
const LOTE = 60, LINHA = 52;
let emLista = false, visiveis = LOTE, pag = 0, porPag = 36, linhas = 6, colW = 160, pos = -.6, naPag = [], atualIdx = -1, atual = S.ultima, mudas = new Set();
const agulha = el('div'); agulha.id = 'agulha'; agulha.setAttribute('aria-hidden', 'true');
function medir() {
  emLista = innerWidth < 700 || innerHeight < 500;
  document.documentElement.classList.toggle('lista', emLista);
  const alvo = emLista ? $('vidro') : $('esquerda');
  if ($('fichas').parentNode !== alvo) emLista ? alvo.insertBefore($('fichas'), $('escala')) : alvo.append($('fichas'));
  if (emLista) { pag = 0; porPag = 1e9; return; }
  const w = $('escala').clientWidth - 6, h = $('escala').clientHeight;
  linhas = Math.max(3, Math.floor(h / 47));
  const c = Math.max(2, Math.floor(w / 160 - (linhas - 1) / linhas));
  colW = w / (c + (linhas - 1) / linhas); porPag = c * linhas;
}
const xDe = p => 3 + p / linhas * colW;
function mostrar(vazio, repetir) {
  medir();
  naPag = emLista ? fonte.lista.slice(0, visiveis) : fonte.lista.slice(pag * porPag, (pag + 1) * porPag);
  const caixa = $('emissoras'), alt = $('escala').clientHeight / linhas;
  caixa.replaceChildren(...naPag.map((e, i) => {
    const b = el('button', 'em'); b.type = 'button';
    b.append(el('b', '', e.nome), el('small', '', S.pais && e.estado ? e.estado : nomePais(e.cc) || 'Origem não informada'));
    b.style.cssText = emLista ? '' : `left:${xDe(i)}px;top:${(i % linhas) * alt + 2}px;width:${colW - 7}px;height:${Math.min(alt - 4, 46)}px`;
    b.onclick = () => irPara(pag * (emLista ? 0 : porPag) + i);
    return b;
  }), agulha);
  atualIdx = atual ? fonte.lista.findIndex(e => e.id === atual.id) : -1;
  marcar();
  const a = $('aviso'); a.hidden = !!naPag.length; a.replaceChildren(naPag.length ? '' : vazio || '');
  if (repetir) { const b = el('button', 'tentar', 'Tentar de novo'); b.type = 'button'; b.onclick = () => { topo = null; abrirFonte(); }; a.append(b); }
  $('conta').textContent = !naPag.length ? '' : emLista ? `${num(fonte.lista.length)}${fonte.fim ? '' : ' ou mais'} emissora${fonte.lista.length === 1 ? '' : 's'}` : `Emissoras ${num(pag * porPag + 1)} a ${num(pag * porPag + naPag.length)}${fonte.fim ? ' de ' + num(fonte.lista.length) : ''}`;
  $('voltar').disabled = !pag; $('avancar').disabled = !temProxima(); $('paginas').hidden = emLista || !naPag.length;
  const noLocal = atualIdx - (emLista ? 0 : pag * porPag), aqui = atualIdx >= 0 && noLocal >= 0 && noLocal < naPag.length;
  porAgulha(aqui ? noLocal : -.02); agulha.classList.toggle('repouso', !aqui);
}
function marcar() {
  const ids = new Set(S.salvas.map(e => e.id));
  [...$('emissoras').querySelectorAll('.em')].forEach((b, i) => {
    const e = naPag[i], c = !!atual && e.id === atual.id;
    b.classList.toggle('atual', c); if (c) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current');
    b.classList.toggle('guardada', ids.has(e.id)); b.classList.toggle('muda', mudas.has(e.id));
  });
}
async function crescer() {
  if (visiveis >= fonte.lista.length && !fonte.fim) { const f = fonte; try { await f.mais(); } catch { return false; } if (f !== fonte) return false; }
  if (visiveis >= fonte.lista.length) return false;
  visiveis += LOTE; const t = $('escala').scrollTop; mostrar(); $('escala').scrollTop = t; return true;
}
let crescendo = false;
$('escala').addEventListener('scroll', async () => {
  const s = $('escala'); if (!emLista || crescendo || s.scrollTop + s.clientHeight < s.scrollHeight - 500) return;
  crescendo = true; await crescer(); crescendo = false;
}, { passive: true });
const temProxima = () => !emLista && ((pag + 1) * porPag < fonte.lista.length || (!fonte.fim && fonte.lista.length > 0));
async function virar(d) {
  if (emLista) return d > 0 ? crescer() : false;
  if (d < 0 && !pag) return false;
  if (d > 0) {
    if ((pag + 2) * porPag > fonte.lista.length && !fonte.fim) { const f = fonte; try { await f.mais(); } catch { /* fica com o que já veio */ } if (f !== fonte) return false; }
    if ((pag + 1) * porPag >= fonte.lista.length) { mostrar(); return false; }
  }
  pag += d; mostrar(); return true;
}
function porAgulha(p, mao) {
  pos = p; agulha.classList.remove('repouso'); agulha.classList.toggle('mao', !!mao);
  agulha.style.transform = emLista ? `translateY(${p * LINHA}px)` : `translateX(${xDe(p)}px)`;
  dialSintonia?.gira(p * 30);
  if (emLista && p >= 0) { const s = $('escala'), y = p * LINHA; if (y < s.scrollTop + 4) s.scrollTop = y - 4; else if (y + LINHA > s.scrollTop + s.clientHeight) s.scrollTop = y + LINHA - s.clientHeight + 6; }
}
$('voltar').onclick = () => virar(-1); $('avancar').onclick = () => virar(1);
let larg = 0, altu = 0;
new ResizeObserver(espera(() => {
  const w = $('gabinete').clientWidth, h = $('escala').clientHeight; if (w === larg && Math.abs(h - altu) < 24) return; larg = w; altu = h;
  const primeiro = emLista ? 0 : pag * porPag; medir(); if (!emLista) pag = Math.floor(primeiro / porPag);
  if (fonte.lista.length) mostrar(); desenharGlobo();
}, 120)).observe($('escala'));

/* Botão Sintonia: a agulha corre livre, com chiado, e assenta na emissora mais próxima */
let assenta = 0, virando = false;
async function girar(d) {
  if (!naPag.length || virando) return;
  let p = pos + d;
  if (p > naPag.length - .5) { virando = true; const n = naPag.length, ok = (emLista || temProxima()) && await virar(1); virando = false; p = ok ? (emLista ? p : 0) : n - .5; }
  else if (p < -.5) { if (!emLista && pag) { await virar(-1); p = naPag.length - 1; } else p = -.5; }
  porAgulha(p, true);
  const desvio = p - Math.round(p);
  Som.calar(true); Som.chiar(.25 + Math.abs(desvio) * 1.5); sinal = .5 - Math.abs(desvio) * .8;
}
/* Chamada ao soltar o botão, ainda dentro do gesto, para que o iPhone aceite iniciar o som */
function assentar() {
  if (!naPag.length) return;
  const i = Math.max(0, Math.min(naPag.length - 1, Math.round(pos)));
  Som.calar(false);
  if (naPag[i].id === atual?.id && Som.tocando) { porAgulha(i); Som.chiar(0); sinal = .92; } else irPara((emLista ? 0 : pag * porPag) + i);
}

/* ---------- Sintonia ---------- */
let situacao = 'parado', sinal = 0, vezSint = 0, quedas = 0, falhasSeguidas = 0;
function visor() {
  const e = atual, lig = ['tocando', 'buscando', 'caiu'].includes(situacao);
  $('nome').textContent = e ? e.nome : 'Escolha uma emissora';
  $('lugar').textContent = e ? [[e.estado, nomePais(e.cc)].filter(Boolean).join(', '), IDIOMAS[e.idioma] && 'em ' + IDIOMAS[e.idioma]].filter(Boolean).join(', ') : emLista ? 'Toque em um nome da lista.' : 'Toque em um nome ou gire o botão Sintonia.';
  $('musica').textContent = { parado: e ? 'Desligado. Toque em Ligar.' : '', buscando: 'Sintonizando…', caiu: 'O sinal caiu. Sintonizando de novo…', mudo: 'Sem sinal agora. Toque em Próxima.', negado: 'Toque em Ligar para liberar o som.',
    recusa: 'O som não sai pelo ícone. Abra este endereço no Safari.', tocando: 'No ar' + (e?.codec ? `, ${e.codec}${e.kbps ? ' ' + e.kbps + ' kbps' : ''}` : '') }[situacao];
  $('guardar').disabled = !e; const s = $('site'); s.hidden = !e || !/^https?:\/\//.test(e.site); if (!s.hidden) s.href = e.site;
  const g = !!e && S.salvas.some(x => x.id === e.id);
  $('guardar').textContent = g ? 'Guardada' : 'Guardar'; $('guardar').classList.toggle('sim', g); $('guardar').setAttribute('aria-pressed', g);
  $('ligar').setAttribute('aria-pressed', lig); $('ligar').lastElementChild.textContent = lig ? 'Desligar' : 'Ligar';
  document.documentElement.style.setProperty('--luz', lig ? 1 : .62);
  document.title = situacao === 'tocando' ? `${e.nome} | Meridiano` : 'Meridiano';
  if ('mediaSession' in navigator) {
    navigator.mediaSession.metadata = e && window.MediaMetadata ? new MediaMetadata({ title: e.nome, artist: nomePais(e.cc), album: 'Meridiano', artwork: [{ src: new URL('assets/icone-512.png', location.href).href, sizes: '512x512', type: 'image/png' }] }) : null;
    navigator.mediaSession.playbackState = lig ? 'playing' : 'paused';
  }
}
function irPara(i, dir = 0, saltos = 0) {
  const e = fonte.lista[i]; if (!e) return;
  atualIdx = i;
  if (emLista) { if (i >= visiveis) { visiveis = i + LOTE; atual = e; mostrar(); } else porAgulha(i); }
  else if (Math.floor(i / porPag) !== pag) { pag = Math.floor(i / porPag); atual = e; mostrar(); } else porAgulha(i - pag * porPag);
  return sintonizar(e, dir, saltos);
}
async function sintonizar(e, dir = 0, saltos = 0, volta = false) {
  const vez = ++vezSint; clearTimeout(assenta); if (!volta) quedas = 0;
  const som = Som.tocar(e); // antes de tudo, dentro do toque na tela
  atual = e; S.ultima = e; gravar(); situacao = volta ? 'caiu' : 'buscando'; sinal = .2;
  visor(); marcar(); pintarTeclas(); Som.chiar(0);
  try {
    await som; if (vez !== vezSint) return;
    situacao = 'tocando'; sinal = .92; falhasSeguidas = 0; mudas.delete(e.id); visor(); marcar();
    if (!volta) api('url/' + e.id).catch(() => {});
    setTimeout(() => { if (vez === vezSint) quedas = 0; }, 60000);
  } catch (x) {
    if (vez !== vezSint) return;
    if (x.name === 'NotAllowedError') { situacao = 'negado'; sinal = .04; return visor(); }
    if (volta && ++quedas < 5) return setTimeout(() => { if (vez === vezSint) sintonizar(e, 0, 0, true); }, 2000 * quedas);
    mudas.add(e.id); marcar(); falhasSeguidas++;
    if (dir && saltos < 6) return passar(dir, saltos + 1);
    situacao = noIos && naTelaInicial && falhasSeguidas > 3 ? 'recusa' : 'mudo'; sinal = .04; visor();
  }
}
Som.aoCair(() => { if (situacao === 'tocando' && atual) sintonizar(atual, 0, 0, true); });
function passar(dir, saltos = 0) {
  if (!fonte.lista.length) return;
  let i = atualIdx < 0 ? (dir > 0 ? (emLista ? 0 : pag * porPag) : (emLista ? 0 : pag * porPag + naPag.length - 1)) : atualIdx + dir;
  if (!fonte.fim && i > fonte.lista.length - 20) fonte.mais().catch(() => {});
  if (i >= fonte.lista.length) i = 0; if (i < 0) i = fonte.lista.length - 1;
  return irPara(i, dir, saltos);
}
function desligar() { vezSint++; Som.parar(); Som.calar(false); situacao = 'parado'; sinal = 0; visor(); }
function alternarForca() {
  if (['tocando', 'buscando', 'caiu'].includes(situacao)) return desligar();
  Som.calar(false); if (atual) sintonizar(atual); else if (fonte.lista.length) irPara(emLista ? 0 : pag * porPag, 1);
}
$('ligar').onclick = alternarForca; $('anterior').onclick = () => passar(-1); $('proxima').onclick = () => passar(1);
if ('mediaSession' in navigator) for (const [a, f] of [['play', () => atual && sintonizar(atual)], ['pause', desligar], ['stop', desligar], ['previoustrack', () => passar(-1)], ['nexttrack', () => passar(1)]]) try { navigator.mediaSession.setActionHandler(a, f); } catch { /* ação não oferecida */ }

/* ---------- Memórias ---------- */
function mudouSalvas() { gravar(); visor(); pintarTeclas(); if (S.faixa === 'guardadas') { const t = $('escala').scrollTop; abrirFonte(); $('escala').scrollTop = t; } else marcar(); }
$('guardar').onclick = () => { const i = S.salvas.findIndex(x => x.id === atual.id); if (i >= 0) S.salvas.splice(i, 1); else S.salvas.push(atual); mudouSalvas(); };
function porNaTecla(i) { const j = S.salvas.findIndex(x => x.id === atual.id); if (j >= 0) S.salvas.splice(j, 1); S.salvas.splice(Math.min(i, S.salvas.length), 0, atual); mudouSalvas(); }
function pintarTeclas() {
  [...$('teclas').children].forEach((b, i) => {
    const e = S.salvas[i]; b.className = 'tecla' + (e ? '' : ' vazia') + (e && atual?.id === e.id ? ' funda' : '');
    b.firstChild.textContent = e ? e.nome : 'Livre'; b.setAttribute('aria-label', e ? `Memória ${i + 1}: ${e.nome}` : `Memória ${i + 1}, livre`);
  });
}
function apertar(i) {
  const e = S.salvas[i];
  if (!e) { if (atual && !S.salvas.some(x => x.id === atual.id)) porNaTecla(S.salvas.length); return; }
  const k = fonte.lista.findIndex(x => x.id === e.id);
  if (k >= 0) irPara(k); else { atualIdx = -1; porAgulha(-.02); agulha.classList.add('repouso'); sintonizar(e); }
}
for (let i = 0; i < 8; i++) {
  const b = el('button', 'tecla'); b.type = 'button'; b.append(el('span')); let t = 0, feito = false;
  b.onpointerdown = () => { feito = false; if (!atual || !S.salvas[i] || S.salvas[i].id === atual.id) return; b.classList.add('segura'); t = setTimeout(() => { feito = true; b.classList.remove('segura'); porNaTecla(i); }, 800); };
  b.onpointerup = b.onpointerleave = b.onpointercancel = () => { clearTimeout(t); b.classList.remove('segura'); };
  b.onclick = () => { if (!feito) apertar(i); feito = false; }; b.oncontextmenu = e => e.preventDefault();
  $('teclas').append(b);
}

/* ---------- Botões giratórios ---------- */
const NS = 'http://www.w3.org/2000/svg';
let nDial = 0;
function corpoDial(t, estrias, marcas, arco) {
  const id = 'd' + nDial++, c = t / 2, r = c - (marcas ? 11 : 5);
  let d = ''; const n = estrias * 2;
  for (let i = 0; i < n; i++) { const a = i / n * 2 * Math.PI, b = (i + 1) / n * 2 * Math.PI, ra = i % 2 ? r : r - 2.6, rb = i % 2 ? r - 2.6 : r, m = (a + b) / 2; const P = (q, k) => `${(c + Math.sin(k) * q).toFixed(2)} ${(c - Math.cos(k) * q).toFixed(2)}`; d += (i ? '' : `M${P(ra, a)}`) + `Q${P((ra + rb) / 2 + (i % 2 ? .9 : -.9), m)} ${P(rb, b)}`; }
  let riscos = '';
  for (let i = 0; i < estrias; i++) riscos += `<path d="M${c} ${c - r + 2.5}V${c - r * .74}" transform="rotate(${i * 360 / estrias} ${c} ${c})"/>`;
  let tq = '';
  for (let i = 0; i < marcas; i++) tq += `<path d="M${c} 1V${i % ((marcas - 1) / 2) ? 5.5 : 7.5}" transform="rotate(${-arco + i * 2 * arco / (marcas - 1)} ${c} ${c})"/>`;
  return `<svg xmlns="${NS}" width="${t}" height="${t}" viewBox="0 0 ${t} ${t}"><defs>
  <radialGradient id="${id}a" cx=".36" cy=".28" r=".85"><stop offset="0" stop-color="#8a4a2e"/><stop offset=".38" stop-color="#4b2010"/><stop offset=".8" stop-color="#240c04"/><stop offset="1" stop-color="#120502"/></radialGradient>
  <linearGradient id="${id}b" x1=".2" y1="0" x2=".7" y2="1"><stop offset="0" stop-color="#fff0c0"/><stop offset=".42" stop-color="#c0954c"/><stop offset=".6" stop-color="#7a5622"/><stop offset="1" stop-color="#dcb76c"/></linearGradient>
  <linearGradient id="${id}c" x1=".25" y1="0" x2=".6" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".42"/><stop offset=".35" stop-color="#fff" stop-opacity=".04"/><stop offset="1" stop-color="#000" stop-opacity=".35"/></linearGradient></defs>
  <g stroke="#d9b56c" stroke-width="1.6" stroke-linecap="round">${tq}</g>
  <ellipse cx="${c}" cy="${c + r * .12}" rx="${r * 1.02}" ry="${r}" fill="#000" opacity=".55" style="filter:blur(4px)"/>
  <g class="gira" style="transform-origin:${c}px ${c}px"><path d="${d}Z" fill="url(#${id}a)"/><g stroke="#000" stroke-opacity=".5" stroke-width="1.5">${riscos}</g></g>
  <circle cx="${c}" cy="${c}" r="${r * .76}" fill="url(#${id}a)"/><circle cx="${c}" cy="${c}" r="${r * .76}" fill="url(#${id}c)" stroke="#120502" stroke-width="1"/>
  <circle cx="${c}" cy="${c}" r="${r * .45}" fill="url(#${id}b)" stroke="#2a1406" stroke-width="1.2"/>
  <circle cx="${c}" cy="${c}" r="${r * .37}" fill="#4b2010" stroke="#8a6326" stroke-width=".7"/>
  <g class="gira" style="transform-origin:${c}px ${c}px"><path d="M${c} ${c - r * .72}V${c - r * .49}" stroke="#f6e2b0" stroke-width="3.4" stroke-linecap="round"/></g></svg>`;
}
function dial(onde, { rotulo, tam, estrias = 22, marcas = 0, arco = 135, min = 0, max = 1, passo = .05, valor = 0, texto, mudar, livre, soltar }) {
  const caixa = $(onde), d = el('div', 'dial'), saida = el('output');
  d.innerHTML = corpoDial(tam, estrias, marcas, arco); d.tabIndex = 0; d.setAttribute('role', 'slider'); d.setAttribute('aria-label', rotulo);
  caixa.append(d, el('p', '', rotulo), saida);
  const partes = d.querySelectorAll('.gira'), gira = g => partes.forEach(p => { p.style.transform = `rotate(${g}deg)`; });
  let v = valor, bruto = 0;
  const por = (n, avisa) => {
    n = Math.max(min, Math.min(max, n)); const q = Math.round(n / passo) * passo; const mudou = Math.abs(q - v) > 1e-6; v = q;
    gira(-arco + (v - min) / (max - min) * 2 * arco); saida.textContent = texto(v);
    d.setAttribute('aria-valuemin', min); d.setAttribute('aria-valuemax', max); d.setAttribute('aria-valuenow', +v.toFixed(2)); d.setAttribute('aria-valuetext', texto(v));
    if (mudou && avisa) mudar(v);
  };
  const mover = (graus, cliques) => { if (livre) return livre(graus != null ? graus / 30 : cliques); if (graus != null) { bruto += graus / (2 * arco) * (max - min); por(bruto, true); bruto = Math.max(min, Math.min(max, bruto)); } else por(v + cliques * passo, true); };
  let ang = null;
  const angulo = e => { const r = d.getBoundingClientRect(); return Math.atan2(e.clientY - r.top - r.height / 2, e.clientX - r.left - r.width / 2) * 180 / Math.PI; };
  d.onpointerdown = e => { d.setPointerCapture(e.pointerId); ang = angulo(e); bruto = v; };
  d.onpointermove = e => { if (ang == null) return; const a = angulo(e); let g = a - ang; if (g > 180) g -= 360; if (g < -180) g += 360; ang = a; if (g) { andou = true; mover(g); } };
  let andou = false, para = 0;
  d.onpointerup = () => { if (ang != null && andou) soltar?.(); ang = null; andou = false; }; d.onpointercancel = () => { if (andou) soltar?.(); ang = null; andou = false; };
  d.addEventListener('wheel', e => { e.preventDefault(); mover(null, livre ? -Math.sign(e.deltaY) * .34 : -Math.sign(e.deltaY)); if (soltar) { clearTimeout(para); para = setTimeout(soltar, 380); } }, { passive: false });
  d.onkeydown = e => { const s = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key]; if (s) { e.preventDefault(); e.stopPropagation(); mover(null, s); if (soltar) { clearTimeout(para); para = setTimeout(soltar, 380); } } };
  if (!livre) por(v); else saida.textContent = texto();
  return { por, gira, escreve: t => { saida.textContent = t; } };
}
const FAIXA = () => Math.max(0, FAIXAS.findIndex(f => f[0] === S.faixa));
const trocarFaixaLogo = espera(k => trocarFaixa(k), 300);
const dFaixa = dial('b-faixa', { rotulo: 'Faixa', tam: 92, marcas: 8, max: 7, passo: 1, valor: FAIXA(), texto: v => FAIXAS[Math.round(v)][1], mudar: v => trocarFaixaLogo(FAIXAS[Math.round(v)][0]) });
const PRAZOS = [[0, 'nunca'], [15, '15 min'], [30, '30 min'], [60, '1 hora'], [120, '2 horas']];
let sono = 0;
function dormir(i) { clearTimeout(sono); $('dormir').value = i; dDormir.por(i); const m = PRAZOS[i][0]; if (m) { const fim = Date.now() + m * 60000; const olha = () => { if (Date.now() >= fim) { desligar(); dormir(0); } else sono = setTimeout(olha, Math.min(30000, fim - Date.now())); }; olha(); } }
PRAZOS.forEach((p, i) => { const o = el('option', '', p[1]); o.value = i; $('dormir').append(o); });
const dDormir = dial('b-dormir', { rotulo: 'Desligar em', tam: 92, marcas: 5, max: 4, passo: 1, valor: 0, texto: v => PRAZOS[Math.round(v)][1], mudar: v => dormir(Math.round(v)) });
$('dormir').onchange = () => dormir(+$('dormir').value);
var dialSintonia = dial('b-sintonia', { rotulo: 'Sintonia', tam: 112, estrias: 30, texto: () => 'gire para correr a agulha', livre: girar, soltar: assentar });

/* ---------- Faixas e buscas ---------- */
for (const [k, n] of FAIXAS) { const b = el('button', '', n); b.type = 'button'; b.dataset.k = k; b.onclick = () => trocarFaixa(k); $('faixas').append(b); }
for (const g of GENEROS) $('genero').append(el('option', '', g[0]));
function pintarFaixa() { for (const b of $('faixas').children) { const s = b.dataset.k === S.faixa; b.setAttribute('aria-pressed', s); if (s && emLista) $('faixas').scrollTo({ left: b.offsetLeft - $('faixas').clientWidth / 2 + b.offsetWidth / 2, behavior: 'smooth' }); } dFaixa.por(FAIXA()); }
function trocarFaixa(k) { S.faixa = k; S.pais = k === 'brasil' ? 'BR' : ''; $('pais').value = S.pais; gravar(); pintarFaixa(); abrirFonte(); }
$('pais').onchange = () => { S.pais = $('pais').value; S.faixa = S.pais === 'BR' ? 'brasil' : 'mundo'; gravar(); pintarFaixa(); abrirFonte(); };
$('genero').onchange = () => { if (S.faixa === 'guardadas') { S.faixa = 'mundo'; pintarFaixa(); } abrirFonte(); };
$('busca').oninput = espera(abrirFonte, 500);
$('fichas').onsubmit = e => { e.preventDefault(); $('busca').blur(); abrirFonte(); };
$('procurar').onclick = () => {
  const s = $('fichas').classList.toggle('aberta'); $('procurar').setAttribute('aria-expanded', s); $('procurar').textContent = s ? 'Fechar' : 'Procurar';
  if (!s && ($('busca').value || $('genero').value)) { $('busca').value = ''; $('genero').value = ''; abrirFonte(); }
};
$('chiado').checked = S.chiado; Som.chiado(S.chiado); $('chiado').onchange = () => { S.chiado = $('chiado').checked; Som.chiado(S.chiado); gravar(); };

document.addEventListener('keydown', e => {
  if (e.target.matches('input[type=search],select,button,.dial') || e.ctrlKey || e.altKey || e.metaKey) return;
  if (e.key === ' ') { e.preventDefault(); alternarForca(); } else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') passar(1); else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') passar(-1); else if (/^[1-8]$/.test(e.key)) apertar(+e.key - 1);
});

/* ---------- Olho mágico: fecha ao sintonizar ---------- */
const tela = $('olho').getContext('2d'); let s0 = 0, brilho = 0;
function olho(t) {
  if (document.hidden) return; requestAnimationFrame(olho);
  brilho += ((situacao !== 'parado' || sinal > 0 ? 1 : 0) - brilho) * .05;
  let alvo = sinal; if (situacao === 'buscando' || situacao === 'caiu') alvo += .12 * Math.sin(t / 130) + .06 * Math.sin(t / 47); else if (situacao === 'tocando' && sinal > .8) alvo += .02 * Math.sin(t / 900);
  s0 += (alvo - s0) * .16;
  const g = tela, c = 104, R = 78, meia = Math.max(.03, (1 - s0) * .95);
  g.clearRect(0, 0, 208, 208);
  let q = g.createLinearGradient(40, 10, 160, 200); q.addColorStop(0, '#fbe5a8'); q.addColorStop(.45, '#a67c38'); q.addColorStop(.7, '#5d4118'); q.addColorStop(1, '#d9b366');
  g.fillStyle = q; g.beginPath(); g.arc(c, c, 101, 0, 7); g.fill();
  g.fillStyle = '#0b0502'; g.beginPath(); g.arc(c, c, 90, 0, 7); g.fill();
  const luz = (a, b, cor, al) => { g.globalAlpha = al * brilho; g.fillStyle = cor; g.beginPath(); g.moveTo(c, c); g.arc(c, c, R, a, b); g.closePath(); g.fill(); };
  const b0 = Math.PI / 2;
  q = g.createRadialGradient(c, c, 20, c, c, R); q.addColorStop(0, '#1c8f52'); q.addColorStop(.45, '#4fe08f'); q.addColorStop(.85, '#8dffbd'); q.addColorStop(1, '#2fae6c');
  luz(b0 + meia, b0 - meia + 2 * Math.PI, q, 1); luz(b0 - meia, b0 + meia, '#0f4a2b', .75);
  g.globalAlpha = 1; q = g.createRadialGradient(c - 8, c - 10, 2, c, c, 30); q.addColorStop(0, '#4a3a30'); q.addColorStop(1, '#0d0705'); g.fillStyle = q; g.beginPath(); g.arc(c, c, 28, 0, 7); g.fill();
  g.fillStyle = 'rgba(255,255,255,.13)'; g.beginPath(); g.ellipse(c - 26, c - 40, 34, 17, -.6, 0, 7); g.fill();
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) requestAnimationFrame(olho); });
requestAnimationFrame(olho);

/* ---------- Globo do alto-falante (iPad) ---------- */
function desenharGlobo() {
  const g = $('globo'); g.replaceChildren(); const t = Math.floor(Math.min(g.clientWidth, g.clientHeight)); if (t < 90) return;
  const c = t / 2, R = c - 4, r = R - Math.max(12, t * .062), e = Math.max(5, t * .03);
  const f = []; for (const k of [.38, .74]) f.push(`<ellipse cx="${c}" cy="${c}" rx="${r * k}" ry="${r}"/>`);
  f.push(`<path d="M${c} ${c - r}V${c + r}"/>`);
  for (const k of [-.62, 0, .62]) { const m = r * Math.sqrt(1 - k * k), y = c + r * k; f.push(`<path d="M${c - m} ${y}Q${c} ${y + r * .1} ${c + m} ${y}"/>`); }
  const trama = f.join('');
  g.innerHTML = `<svg width="${t}" height="${t}" viewBox="0 0 ${t} ${t}"><defs>
  <pattern id="pano" width="96" height="96" patternUnits="userSpaceOnUse"><image href="assets/tecido.png" width="96" height="96"/></pattern>
  <pattern id="nog" width="${t * 2.2}" height="${t * 1.4}" patternUnits="userSpaceOnUse" x="${-t * .6}" y="${-t * .2}"><image href="assets/nogueira.jpg" width="${t * 2.2}" height="${t * 1.4}" preserveAspectRatio="none"/></pattern>
  <radialGradient id="fundo" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#000" stop-opacity=".5"/><stop offset=".3" stop-color="#000" stop-opacity=".16"/><stop offset=".78" stop-color="#000" stop-opacity=".12"/><stop offset="1" stop-color="#000" stop-opacity=".78"/></radialGradient>
  <linearGradient id="aro" x1=".2" y1="0" x2=".75" y2="1"><stop offset="0" stop-color="#ffe9b4"/><stop offset=".4" stop-color="#b98f48"/><stop offset=".62" stop-color="#5d4118"/><stop offset="1" stop-color="#e2bd74"/></linearGradient>
  <linearGradient id="som" x1=".25" y1="0" x2=".7" y2="1"><stop offset="0" stop-color="#ffd9a0" stop-opacity=".45"/><stop offset=".45" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".6"/></linearGradient>
  <clipPath id="boca"><circle cx="${c}" cy="${c}" r="${r + 1}"/></clipPath><filter id="b" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="${e * .5}"/></filter></defs>
  <circle cx="${c}" cy="${c + 5}" r="${R}" fill="#000" opacity=".6" filter="url(#b)"/>
  <circle cx="${c}" cy="${c}" r="${R}" fill="url(#aro)"/><circle cx="${c}" cy="${c}" r="${R - 3}" fill="url(#nog)"/><circle cx="${c}" cy="${c}" r="${R - 3}" fill="url(#som)"/>
  <circle cx="${c}" cy="${c}" r="${r}" fill="url(#pano)"/><circle cx="${c}" cy="${c}" r="${r}" fill="url(#fundo)"/>
  <g clip-path="url(#boca)" fill="none"><g transform="rotate(23.4 ${c} ${c})">
   <g stroke="#000" stroke-opacity=".65" stroke-width="${e}" transform="translate(${e * .3} ${e * .8})" filter="url(#b)">${trama}</g>
   <g stroke="#1b0a03" stroke-width="${e + 2}">${trama}</g><g stroke="#7a4522" stroke-width="${e}">${trama}</g>
   <g stroke="#c08850" stroke-opacity=".75" stroke-width="${e * .22}" transform="translate(${-e * .22} ${-e * .22})">${trama}</g></g></g>
  <circle cx="${c}" cy="${c}" r="${r}" fill="none" stroke="url(#aro)" stroke-width="2.6"/></svg>`;
}

/* ---------- Como pôr o ícone na tela de início ---------- */
if (noIos && !naTelaInicial && !S.dica) {
  $('dica').hidden = false; $('dica').firstChild.textContent = 'Para ter o ícone na tela: Compartilhar, depois Adicionar à Tela de Início.';
  $('dica').lastChild.onclick = () => { S.dica = true; gravar(); $('dica').hidden = true; };
}

/* ---------- Partida ---------- */
if (!FAIXAS.some(f => f[0] === S.faixa)) S.faixa = 'mundo';
S.pais = S.faixa === 'brasil' ? 'BR' : S.faixa === 'mundo' ? S.pais : '';
medir(); pintarFaixa(); pintarTeclas(); visor(); desenharGlobo();
(document.fonts?.ready || Promise.resolve()).then(abrirFonte);
document.addEventListener('gesturestart', e => e.preventDefault());
if ('serviceWorker' in navigator && isSecureContext) navigator.serviceWorker.register('sw.js').catch(() => {});
window.__radio = { get situacao() { return situacao; }, get fonte() { return fonte; }, get atual() { return atual; }, get pos() { return pos; }, get emLista() { return emLista; } };
