'use strict';
const $ = id => document.getElementById(id), raiz = document.documentElement;
const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
const espera = (f, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => f(...a), ms); }; };
const plano = s => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const regioes = new Intl.DisplayNames('pt-BR', { type: 'region' });
const nomePais = cc => { try { return regioes.of(cc); } catch { return cc; } };
const num = n => n.toLocaleString('pt-BR');
const naJanela = /cinescopio-janela/.test(navigator.userAgent) || !!window.cinescopio;
const noIos = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const daApple = /Apple/.test(navigator.vendor), VERSAO = '1.3.0';
if (naJanela) raiz.classList.add('janela');

/* ---------- Canais ---------- */
const LISTA = CANAIS.map((c, i) => ({ n: i + 1, id: c[0], nome: c[1], cc: c[2], as: c[3], h: c[4], u: c[5], busca: plano(c[1] + ' ' + nomePais(c[2])) }));
const POR_ID = new Map(LISTA.map(c => [c.id, c]));
let S = { canal: 'TVBrasil.br', guardados: [], volume: .8, hd: true, zoom: false, linhas: false, maxima: false, legendas: true };
try { S = { ...S, ...JSON.parse(localStorage.getItem('cinescopio') || '{}') }; } catch { /* primeira vez */ }
S.guardados = S.guardados.filter(id => POR_ID.has(id));
const gravar = espera(() => { try { localStorage.setItem('cinescopio', JSON.stringify(S)); } catch { /* sem espaço */ } }, 200);

let ligada = false, canal = POR_ID.get(S.canal) || LISTA[0], situacao = 'desligada', mudos = new Set();
const video = $('video');

/* ---------- Transmissão ---------- */
let hls = null, vez = 0, quedas = 0, vigia = 0;
const hlsPode = window.Hls && Hls.isSupported(), hlsProprio = hlsPode && !daApple, movel = matchMedia('(pointer:coarse)').matches && Math.min(screen.width, screen.height) < 600;
/* No iPhone e no iPad o tocador do aparelho não entrega o som; para legendar, o sinal passa pelo tocador da página */
const peloHls = c => hlsPode && (!daApple || (S.legendas && Legendas.pista(c).split(' ')[0] !== 'pt'));
function largar() {
  clearTimeout(vigia); if (hls) { hls.destroy(); hls = null; }
  video.pause(); if (video.getAttribute('src')) { video.removeAttribute('src'); video.load(); }
}
function tentar(url, minha, comHls = hlsProprio) {
  return new Promise((ok, falha) => {
    const sair = (f, v) => { clearTimeout(p); video.removeEventListener('playing', bom); video.removeEventListener('error', mau); f(v); };
    const bom = () => sair(ok), mau = () => sair(falha, new Error('sem sinal')), p = setTimeout(mau, 16000);
    video.addEventListener('playing', bom); video.addEventListener('error', mau);
    const tocar = () => video.play().catch(e => { if (e.name === 'NotAllowedError') sair(falha, e); });
    Legendas.canal(comHls ? canal : null);
    if (comHls) {
      let refeito = false;
      // Começa supondo boa conexão e nunca limita a definição ao tamanho da janela
      // No telefone a imagem acompanha o tamanho da tela (a tecla Máxima libera a mais alta) e parte supondo rede móvel: sobra banda e memória para a legenda
      hls = new Hls({ capLevelToPlayerSize: movel && !S.maxima, abrEwmaDefaultEstimate: movel ? 3e6 : 8e6, abrEwmaDefaultEstimateMax: 2e7, maxBufferLength: 24, backBufferLength: 12, liveSyncDurationCount: S.legendas ? 4 : 3, manifestLoadingMaxRetry: 1, levelLoadingMaxRetry: 2 });
      hls.on(Hls.Events.ERROR, (_e, x) => {
        if (!x.fatal || minha !== vez) return;
        if (x.type === Hls.ErrorTypes.MEDIA_ERROR && !refeito) { refeito = true; hls.recoverMediaError(); return; }
        motivoHls = `${x.details || x.type}`; mau(); if (situacao === 'no ar') caiu();
      });
      hls.on(Hls.Events.MANIFEST_PARSED, () => { definir(); tocar(); });
      hls.on(Hls.Events.BUFFER_APPENDING, (_e, d) => { if (minha === vez) Legendas.som(d); });
      hls.loadSource(url); hls.attachMedia(video); if (daApple) tocar(); // dentro do toque, senão o iPhone recusa o som
    } else { if (daApple) video.disableRemotePlayback = false; video.src = url; tocar(); }
  });
}
/* Se nenhum endereço guardado responder, procura outro na lista pública, que é renovada todos os dias */
let recentes = null, motivoHls = '';
async function outros(c) {
  recentes ||= fetch('https://iptv-org.github.io/api/streams.json').then(r => r.json()).then(l => { const m = new Map(); for (const s of l) if (s.channel && !s.user_agent && !s.referrer && /^https:.*\.m3u8/.test(s.url)) (m.get(s.channel) || m.set(s.channel, []).get(s.channel)).push(s.url); return m; }).catch(() => { recentes = null; return new Map(); });
  return ((await recentes).get(c.id) || []).filter(u => !c.u.includes(u)).slice(0, 3);
}
async function sintonizar(c, dir = 0, saltos = 0, volta = false) {
  const minha = ++vez; largar(); canal = c; fala = null; motivoHls = '';
   S.canal = c.id; gravar(); situacao = 'buscando'; if (!volta) quedas = 0;
  chuvisco(true); $('barras').hidden = true; legenda(''); pintar(); if (!volta) osd(); chiar(volta ? 0 : .5);
  const passa = async lista => { for (const [u, h] of lista.flatMap(u => peloHls(c) && daApple ? [[u, true], [u, false]] : [[u, hlsProprio]])) { try { await tentar(u, minha, h); if (minha !== vez) return 'trocada'; return 'ok'; } catch (x) { if (minha !== vez) return 'trocada'; largar(); if (x.name === 'NotAllowedError') return 'negado'; } } };
  let r = await passa(c.u); if (r === 'trocada') return;
  if (!r && !dir) { const l = await outros(c); if (minha !== vez) return; r = await passa(l); if (r === 'trocada') return; }
  chiar(0);
  if (r === 'negado') { situacao = 'negado'; legenda('Toque em Ligar para liberar a imagem e o som.'); return pintar(); }
  if (!r) {
    if (volta && ++quedas < 4) return setTimeout(() => { if (minha === vez) sintonizar(c, 0, 0, true); }, 2500 * quedas);
    mudos.add(c.id); marcar();
    if (dir && saltos < 8) return passar(dir, saltos + 1);
    situacao = 'sem sinal'; legenda('SEM SINAL. O canal pode estar fora do ar ou fechado para o Brasil. Aperte Canal +.'); return pintar();
  }
  situacao = 'no ar'; mudos.delete(c.id); quedas = 0; chuvisco(false); pintar(); marcar(); osd();
  setTimeout(() => { if (minha === vez && situacao === 'no ar') { $('barras').hidden = video.videoWidth > 0; osdInfo(); pintar(); } }, 2500);
}
function caiu() { if (situacao === 'no ar' && ligada) sintonizar(canal, 0, 0, true); }
video.addEventListener('ended', caiu); video.addEventListener('error', () => { if (video.getAttribute('src')) caiu(); });
video.addEventListener('waiting', () => { clearTimeout(vigia); vigia = setTimeout(caiu, 18000); });
video.addEventListener('playing', () => clearTimeout(vigia));
video.addEventListener('resize', () => { osdInfo(); pintar(); });

/* Canal + e Canal − percorrem o que o guia mostra e saltam o que não responde */
function passar(dir, saltos = 0) {
  const l = roda(); if (!l.length) return; let i = l.indexOf(canal);
  if (i < 0) i = dir > 0 ? l.findIndex(c => c.n > canal.n) - 1 : l.findLastIndex?.(c => c.n < canal.n) + 1;
  return sintonizar(l[(i + dir + l.length) % l.length], dir, saltos);
}
const roda = () => (visao === 'canais' || visao === 'guardados') && filtrados.length ? filtrados : LISTA.filter(c => !S.hd || c.h >= 720);

function definir() {
  if (!hls) return; const n = hls.levels.map((l, i) => [l.height || 0, l.bitrate || 0, i]).sort((a, b) => b[0] - a[0] || b[1] - a[1]);
  hls.currentLevel = hls.nextLevel = S.maxima && n.length ? n[0][2] : -1;
}

/* ---------- Ligar e desligar ---------- */
function animar(c, ms) { raiz.classList.remove('ligando', 'apagando'); void $('tela').offsetWidth; raiz.classList.add(c); setTimeout(() => raiz.classList.remove(c), ms); }
function forca() {
  if (situacao === 'negado') { return sintonizar(canal); }
  if (ligada) {
    ligada = false; vez++; animar('apagando', 540); situacao = 'desligada'; Legendas.canal(null); chiar(0); setTimeout(() => { if (!ligada) { largar(); chuvisco(false); } }, 200);
    raiz.classList.add('desligada'); abrirGuia(false); $('osd').hidden = $('barras').hidden = true; legenda(''); pintar();
  } else { ligada = true; raiz.classList.remove('desligada'); animar('ligando', 610); sintonizar(canal); }
}
function escolher(c) { if (!ligada) { ligada = true; raiz.classList.remove('desligada'); animar('ligando', 610); } if (!emPe) abrirGuia(false); sintonizar(c); }

/* ---------- Letreiros ---------- */
let someOsd = 0;
function osdInfo() { const a = video.videoHeight; $('osd-info').textContent = situacao === 'no ar' && a ? `${nomePais(canal.cc)}, ${a} linhas${a >= 720 ? ' HD' : ''}` : nomePais(canal.cc); }
/* O que se sabe do idioma falado e do andamento da legenda */
let fala = null, faltando = null, megas = 0;
function falaInfo() {
  const e = fala; let t = ''; if (ligada && S.legendas && situacao !== 'sem sinal') {
    const p = canal && Legendas.pista(canal).split(' ')[0];
    if (e?.l) { const n = Legendas.nome(e.l); t = e.l === 'pt' ? 'Áudio em português' : !e.tem ? `Áudio em ${n}, sem legenda` : e.erro ? e.motivo === 'memória insuficiente' ? `Áudio em ${n}: falta memória para a legenda` : `Áudio em ${n}: ${e.motivo || 'legenda falhou'}, nova tentativa em instantes` : faltando != null ? `Áudio em ${n}, preparando ${faltando}%${megas ? ` de ${megas} MB` : ''}` : `Áudio em ${n}, legendado`; }
    else if (e?.erro) t = `Legendas: ${e.motivo || 'indisponíveis'}`;
    else if (situacao === 'no ar' && !hls && daApple && p && p !== 'pt') t = hlsPode ? 'Canal sem legenda neste aparelho' : 'Legenda pede iOS 17.1 ou mais novo';
    else if (e?.fase === 'sem-fala') t = 'Sem fala no momento';
    else if (e?.fase) t = e.pista && e.pista !== 'pt' ? `Idioma previsto: ${Legendas.nome(e.pista)}` : e.fase === 'identificando' ? 'Identificando o idioma' : '';
  }
  $('osd-fala').textContent = t;
}
let eraErro = false, eraFase = '';
function falaMudou(e, p, novo, mb) {
  fala = e; faltando = p; megas = mb || 0; falaInfo(); const erro = !!e?.erro, fase = e?.l ? '' : e?.fase || '', chama = novo || (erro && !eraErro) || (fase === 'sem-fala' && eraFase !== fase); eraErro = erro; eraFase = fase;
  if (chama && ligada) osd(); else if (ligada && p != null && situacao === 'no ar') { $('osd').hidden = false; clearTimeout(someOsd); someOsd = setTimeout(() => { $('osd').hidden = true; }, 5000); }
  if (!$('relato').hidden) relatar();
}
function osd() { $('osd-num').textContent = canal.n; $('osd-nome').textContent = canal.nome; osdInfo(); falaInfo(); $('osd').hidden = !ligada; clearTimeout(someOsd); someOsd = setTimeout(() => { if (situacao === 'no ar') $('osd').hidden = true; }, 5000); }
function legenda(t) { const l = $('legenda'); l.hidden = !t; l.replaceChildren(t ? el('span', '', t) : ''); }
function pintar() {
  const t = ligada ? String(canal.n) : ''; $('led').textContent = $('led2').textContent = t || '--';
  $('luz-hd').classList.toggle('sim', situacao === 'no ar' && video.videoHeight >= 720);
  $('ligar').setAttribute('aria-pressed', ligada); $('ligar').textContent = ligada ? 'Desligar' : 'Ligar';
  const g = S.guardados.includes(canal.id); $('guardar').setAttribute('aria-pressed', g); $('guardar').textContent = g ? 'Guardado' : 'Guardar';
  document.title = situacao === 'no ar' ? `${canal.nome} | Cinescópio` : 'Cinescópio'; $('barra').firstChild.textContent = document.title;
  [...$('programas').children].forEach((b, i) => { const c = POR_ID.get(S.guardados[i]); b.className = 'prog' + (c ? '' : ' vazia') + (ligada && c === canal ? ' funda' : ''); b.firstChild.textContent = c ? c.nome : 'Livre'; b.setAttribute('aria-label', c ? `${i + 1}: ${c.nome}` : `Tecla ${i + 1}, livre`); });
  if ('mediaSession' in navigator && window.MediaMetadata) { navigator.mediaSession.metadata = ligada ? new MediaMetadata({ title: canal.nome, artist: nomePais(canal.cc), album: 'Cinescópio' }) : null; }
}
if ('mediaSession' in navigator) for (const [a, f] of [['play', () => ligada ? video.play() : forca()], ['pause', () => ligada && forca()], ['previoustrack', () => ligada && passar(-1)], ['nexttrack', () => ligada && passar(1)]]) try { navigator.mediaSession.setActionHandler(a, f); } catch { /* não oferecida */ }

/* ---------- Chuvisco e chiado ---------- */
const cv = $('chuvisco'), cx = cv.getContext('2d'), quadro = cx.createImageData(cv.width, cv.height), px = new Uint32Array(quadro.data.buffer); let chovendo = false, tq = 0;
function gota(t) {
  if (!chovendo || document.hidden) return; requestAnimationFrame(gota); if (t - tq < 38) return; tq = t;
  const faixa = (t / 9) % (cv.height * 1.6), L = cv.width; let r = (t * 7919) >>> 0 || 1;
  for (let i = 0; i < px.length; i++) { r ^= r << 13; r ^= r >>> 17; r ^= r << 5; let v = r & 255; v = v * v >> 8; const y = i / L | 0; if (Math.abs(y - faixa) < 9) v = Math.min(255, v + 46); px[i] = 0xff000000 | v << 16 | v << 8 | v; }
  cx.putImageData(quadro, 0, 0);
}
function chuvisco(s) { cv.hidden = !s; if (s && !chovendo) { chovendo = true; requestAnimationFrame(gota); } chovendo = s; }
document.addEventListener('visibilitychange', () => { if (!document.hidden && chovendo) requestAnimationFrame(gota); });
let actx, ganho, dorme;
function chiar(n) {
  if (!actx) {
    if (!n) return; const C = window.AudioContext || window.webkitAudioContext; if (!C) return; actx = new C();
    const q = actx.sampleRate * 2, b = actx.createBuffer(1, q, actx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < q; i++) d[i] = Math.random() * 2 - 1;
    const f = actx.createBufferSource(); f.buffer = b; f.loop = true; const p = actx.createBiquadFilter(); p.type = 'highpass'; p.frequency.value = 700; ganho = actx.createGain(); ganho.gain.value = 0; f.connect(p); p.connect(ganho); ganho.connect(actx.destination); f.start();
  }
  clearTimeout(dorme); if (n) actx.resume?.().catch?.(() => {}); else dorme = setTimeout(() => actx.suspend?.().catch?.(() => {}), 500);
  ganho.gain.cancelScheduledValues(actx.currentTime); ganho.gain.setTargetAtTime(n * .05 * (noIos ? 1 : S.volume), actx.currentTime, .04);
  if (n) ganho.gain.setTargetAtTime(0, actx.currentTime + .9, .25); // logo se cala, para não cansar
}

/* ---------- Guia em teletexto ---------- */
let visao = 'canais', filtroPais = '', filtroAssunto = -1, filtrados = [], mostrados = 0;
const TITULOS = { canais: 'Canais', paises: 'Países', assuntos: 'Assuntos', guardados: 'Guardados' };
function filtrar() {
  const q = plano($('busca').value.trim());
  let l = visao === 'guardados' ? S.guardados.map(i => POR_ID.get(i)) : LISTA;
  if (visao === 'canais') { if (filtroPais) l = l.filter(c => c.cc === filtroPais); if (filtroAssunto >= 0) l = l.filter(c => c.as.includes(filtroAssunto)); }
  if (q) l = /^\d+$/.test(q) ? l.filter(c => String(c.n).startsWith(q)) : l.filter(c => q.split(/\s+/).every(p => c.busca.includes(p)));
  const antes = l.length; if (S.hd && visao !== 'guardados') l = l.filter(c => c.h >= 720);
  filtrados = l; return antes - l.length;
}
function linha(c) {
  const b = el('button', (c === canal && ligada ? 'atual ' : '') + (mudos.has(c.id) ? 'muda ' : '') + (S.guardados.includes(c.id) ? 'gd' : '')); b.type = 'button'; b.dataset.id = c.id;
  b.append(el('span', 'n', c.n), el('span', 't', c.nome), el('span', 'p', c.cc), el('span', 'q', c.h || '')); b.setAttribute('aria-label', `${c.n}, ${c.nome}, ${nomePais(c.cc)}${c.h ? `, ${c.h} linhas` : ''}`);
  b.onclick = () => escolher(c); return b;
}
function mais() { const f = document.createDocumentFragment(); for (const c of filtrados.slice(mostrados, mostrados + 120)) f.append(linha(c)); mostrados = Math.min(filtrados.length, mostrados + 120); $('g-lista').append(f); }
function guia(topo = true) {
  const g = $('g-lista'), rol = g.scrollTop; g.replaceChildren(); mostrados = 0;
  for (const b of $('g-cores').children) b.setAttribute('aria-pressed', b.dataset.v === visao);
  $('g-pag').textContent = 'P' + { canais: 100, paises: 200, assuntos: 300, guardados: 400 }[visao];
  $('g-hd').hidden = visao === 'guardados'; $('so-hd').checked = S.hd; $('g-hd').lastChild.textContent = S.hd ? 'Só HD' : 'Todos';
  const busca = $('busca').value.trim(), fora = filtrar(); let titulo = TITULOS[visao];
  if (visao === 'canais' || visao === 'guardados') {
    if (visao === 'canais' && (filtroPais || filtroAssunto >= 0)) titulo = [filtroPais && nomePais(filtroPais), filtroAssunto >= 0 && ASSUNTOS[filtroAssunto]].filter(Boolean).join(', ');
    $('g-nome').textContent = `${titulo} (${num(filtrados.length)})`;
    mais();
    if (!filtrados.length) g.append(el('p', '', visao === 'guardados' && !busca ? 'Nada guardado ainda.\nEscolha um canal e aperte Guardar.' : 'Nenhum canal encontrado.' + (fora ? `\nHá ${num(fora)} fora da alta definição: toque em "Só HD".` : '')));
  } else {
    const q = plano(busca), base = S.hd ? LISTA.filter(c => c.h >= 720) : LISTA, conta = new Map();
    for (const c of base) for (const k of visao === 'paises' ? [c.cc] : c.as) conta.set(k, (conta.get(k) || 0) + 1);
    const it = [...conta].map(([k, n]) => [k, visao === 'paises' ? nomePais(k) : ASSUNTOS[k], n]).filter(x => plano(x[1]).includes(q)).sort((a, b) => a[1].localeCompare(b[1], 'pt-BR'));
    $('g-nome').textContent = `${titulo} (${it.length})`;
    if (!q) it.unshift([null, visao === 'paises' ? 'Todos os países' : 'Todos os assuntos', base.length]);
    for (const [k, t, n] of it) { const b = el('button'); b.type = 'button'; b.append(el('span', 't', t), el('span', 'q', n)); b.onclick = () => { if (visao === 'paises') filtroPais = k || ''; else filtroAssunto = k ?? -1; $('busca').value = ''; visao = 'canais'; guia(); }; g.append(b); }
  }
  g.scrollTop = topo ? 0 : rol;
  if (topo && visao === 'canais' && ligada && !busca) { const i = filtrados.indexOf(canal); if (i >= 0) { while (mostrados <= i) mais(); g.querySelector('.atual')?.scrollIntoView({ block: 'center' }); } }
}
function marcar() { for (const b of $('g-lista').querySelectorAll('[data-id]')) { const id = b.dataset.id; b.classList.toggle('atual', ligada && id === canal.id); b.classList.toggle('muda', mudos.has(id)); b.classList.toggle('gd', S.guardados.includes(id)); } }
$('g-lista').addEventListener('scroll', () => { const g = $('g-lista'); if ((visao === 'canais' || visao === 'guardados') && mostrados < filtrados.length && g.scrollTop + g.clientHeight > g.scrollHeight - 700) mais(); }, { passive: true });
for (const b of $('g-cores').children) b.onclick = () => { const v = b.dataset.v; if (v === 'canais' && visao === 'canais') { filtroPais = ''; filtroAssunto = -1; } visao = v; $('busca').value = ''; guia(); };
$('so-hd').onchange = () => { S.hd = $('so-hd').checked; gravar(); guia(); };
$('busca').oninput = espera(() => { if ($('busca').value && visao === 'canais') { filtroPais = ''; filtroAssunto = -1; } guia(); }, 180);
$('busca').onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') { $('busca').blur(); if (filtrados.length && (visao === 'canais' || visao === 'guardados')) escolher(filtrados[0]); } else if (e.key === 'Escape') { if ($('busca').value) { $('busca').value = ''; guia(); } else abrirGuia(false); } };
function abrirGuia(s) { if (emPe) s = true; $('guia').hidden = !s; $('b-guia').setAttribute('aria-pressed', s); if (s) guia(); else if (!emPe) $('busca').blur(); }
$('b-guia').onclick = () => abrirGuia($('guia').hidden);
const relogio = () => { const d = new Date(); $('g-hora').textContent = d.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: 'short' }).replace(/\.|de /g, '').replace(',', '') + ' ' + d.toLocaleTimeString('pt-BR'); };
setInterval(relogio, 1000); relogio();

/* ---------- Teclas de programa ---------- */
for (let i = 0; i < 12; i++) {
  const b = el('button', 'prog'); b.type = 'button'; b.append(el('span')); let t = 0, feito = false;
  b.onpointerdown = () => { feito = false; if (!S.guardados[i] || S.guardados[i] === canal.id) return; b.classList.add('segura'); t = setTimeout(() => { feito = true; por(i); }, 800); };
  b.onpointerup = b.onpointerleave = b.onpointercancel = () => { clearTimeout(t); b.classList.remove('segura'); };
  b.onclick = () => { if (!feito) { const c = POR_ID.get(S.guardados[i]); if (c) escolher(c); else if (ligada && !S.guardados.includes(canal.id)) por(i); } feito = false; };
  b.oncontextmenu = e => e.preventDefault(); b.title = 'Aperte para sintonizar. Segure para guardar aqui o canal no ar.'; $('programas').append(b);
}
function por(i) { S.guardados = S.guardados.filter(x => x !== canal.id); S.guardados.splice(Math.min(i, S.guardados.length), 0, canal.id); mudou(); }
function mudou() { gravar(); pintar(); if (!$('guia').hidden) { if (visao === 'guardados') guia(false); else marcar(); } }
$('guardar').onclick = () => { const i = S.guardados.indexOf(canal.id); if (i >= 0) S.guardados.splice(i, 1); else S.guardados.push(canal.id); mudou(); };

/* ---------- Botões ---------- */
$('ligar').onclick = forca;
for (const [i, t] of [['menos', 'Canal anterior'], ['mais', 'Próximo canal']]) $(i).setAttribute('aria-label', t);
$('mais').onclick = () => ligada ? passar(1) : forca(); $('menos').onclick = () => ligada ? passar(-1) : forca();
function chaves() { raiz.classList.toggle('zoom', S.zoom); raiz.classList.toggle('linhas', S.linhas); $('zoom').setAttribute('aria-pressed', S.zoom); $('b-linhas').setAttribute('aria-pressed', S.linhas); $('defin').setAttribute('aria-pressed', S.maxima); $('b-leg').setAttribute('aria-pressed', S.legendas); $('leg2').setAttribute('aria-pressed', S.legendas); $('leg3').setAttribute('aria-pressed', S.legendas); }
$('zoom').onclick = () => { S.zoom = !S.zoom; chaves(); gravar(); }; $('b-linhas').onclick = () => { S.linhas = !S.linhas; chaves(); gravar(); };
$('defin').onclick = () => { S.maxima = !S.maxima; chaves(); gravar(); definir(); }; $('defin').hidden = !hlsProprio;
function legendar() { S.legendas = !S.legendas; chaves(); gravar(); Legendas.ligar(S.legendas); if (ligada && situacao === 'no ar') { if (S.legendas || daApple) sintonizar(canal, 0, 0, true).then(osd); else { fala = null; osd(); } } }
/* Conferência das legendas no próprio aparelho: segurar a tecla Legendas por um segundo (ou a letra D) */
function relatar() {
  const l = [['Aparelho', naJanela ? 'aplicativo de computador' : `${daApple ? 'iPhone, iPad ou Mac' : 'Android ou computador'}${movel ? ', tela de telefone' : ''}`], ['Leitura do som', hlsPode ? (window.ManagedMediaSource && !window.MediaSource ? 'possível (iOS 17.1 ou mais novo)' : 'possível') : 'impossível neste aparelho'],
    ['Imagem', situacao + (situacao === 'no ar' ? hls ? ', com leitura do som' : ', pelo tocador do aparelho (sem leitura do som)' : '')], ...(motivoHls && !hls ? [['Motivo', motivoHls]] : []), ...Legendas.relato(), ['Versão', VERSAO]];
  $('relato-linhas').replaceChildren(...l.flatMap(([a, b]) => [el('dt', '', a), el('dd', '', String(b))]));
}
let tRelato = null, segurou = false;
function abrirRelato(s) { $('relato').hidden = !s; clearInterval(tRelato); if (s) { relatar(); tRelato = setInterval(relatar, 1000); } }
$('relato-fecha').onclick = () => abrirRelato(false);
$('relato-copia').onclick = () => { const t = [...$('relato-linhas').children].map((x, i, l) => x.tagName === 'DT' ? `${x.textContent}: ${l[i + 1].textContent}` : '').filter(Boolean).join('\n'); (navigator.clipboard?.writeText(t) || Promise.reject()).then(() => { $('relato-copia').textContent = 'Copiado'; }, () => { $('relato-copia').textContent = 'Não deu para copiar'; }).finally(() => setTimeout(() => { $('relato-copia').textContent = 'Copiar'; }, 1800)); };
for (const b of [$('b-leg'), $('leg2'), $('leg3')]) { let t = null; const larga = () => clearTimeout(t); b.addEventListener('pointerdown', () => { segurou = false; larga(); t = setTimeout(() => { segurou = true; abrirRelato(true); }, 900); }); for (const k of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(k, larga); b.addEventListener('contextmenu', e => e.preventDefault()); }
$('b-leg').onclick = $('leg2').onclick = () => { if (segurou) { segurou = false; return; } legendar(); }; $('b-leg').title = 'Legendas automáticas em português quando o canal fala outro idioma';
$('zoom').title = 'Amplia a imagem até preencher o tubo'; $('b-linhas').title = 'Mostra as linhas de varredura do tubo'; $('defin').title = 'Fixa a definição mais alta do canal, sem ajuste automático'; $('guardar').title = 'Guarda o canal em uma tecla';
function telaCheia() {
  if (document.fullscreenElement) return document.exitFullscreen();
  const t = $('tela'); if (t.requestFullscreen) t.requestFullscreen().catch(() => {}); else if (video.webkitEnterFullscreen && ligada) try { video.webkitEnterFullscreen(); } catch { legenda('A tela cheia abre depois que a imagem entra.'); setTimeout(() => legenda(''), 3000); }
}
$('cheia').onclick = telaCheia; $('tela').ondblclick = e => { if (!e.target.closest('#guia,#toque')) telaCheia(); };
let parado = 0; const mexer = () => { raiz.classList.add('mexeu'); clearTimeout(parado); parado = setTimeout(() => raiz.classList.remove('mexeu'), 3500); if (raiz.classList.contains('so-imagem')) osd(); };
$('tela').addEventListener('click', e => { if (e.target.closest('#guia,#toque')) return; if (!ligada) return forca(); if (situacao === 'negado') return sintonizar(canal); mexer(); osd(); });
$('tela').addEventListener('pointermove', e => { if (e.pointerType === 'mouse' && raiz.classList.contains('so-imagem')) mexer(); });
$('toque').onclick = e => { const a = e.target.dataset.a; if (a) { mexer(); if (a === 'leg') { if (segurou) segurou = false; else legendar(); } else passar(a === 'mais' ? 1 : -1); } };

/* ---------- Botões giratórios ---------- */
const POSES = 8, GOMO = 360 / 40;
/* O corpo é a peça renderizada: R = 44 em uma imagem de 140, em 8 posições do serrilhado, com a luz parada */
function corpo(t, marcas) {
  const c = t / 2, r = c - 10, l = r * 140 / 44; let m = '';
  for (let i = 0; i < marcas; i++) m += `<path d="M${c} 2V${i % 5 ? 6 : 8}" transform="rotate(${-140 + i * 280 / (marcas - 1)} ${c} ${c})"/>`;
  return `<svg class="marcas" width="${t}" height="${t}" viewBox="0 0 ${t} ${t}"><g stroke="#1d1d1d" stroke-width="1.6">${m}</g></svg>
  <i class="corpo" style="width:${l / t * 100}%;height:${l / t * 100}%;left:${(1 - l / t) * 50}%;top:${(1 - l / t) * 50}%"></i>
  <svg class="gira" width="${t}" height="${t}" viewBox="0 0 ${t} ${t}"><path d="M${c} ${c - r * .68}V${c - r * .30}" stroke="#fff" stroke-opacity=".5" stroke-width="${r * .085 + 1}" stroke-linecap="round" transform="translate(.4 .7)"/><path d="M${c} ${c - r * .68}V${c - r * .30}" stroke="#131313" stroke-width="${r * .085}" stroke-linecap="round"/></svg>`;
}
function giro(onde, rotulo, tam, marcas, passo) {
  const d = el('div', 'dial'); d.innerHTML = corpo(tam, marcas); d.style.width = d.style.height = tam + 'px'; d.tabIndex = 0; d.setAttribute('role', 'slider'); d.setAttribute('aria-label', rotulo); d.setAttribute('aria-valuenow', 0); $(onde).append(d, el('div', '', rotulo));
  const risco = d.querySelector('.gira'), pc = d.querySelector('.corpo'); let ang = null, resto = 0;
  const angulo = e => { const r = d.getBoundingClientRect(); return Math.atan2(e.clientY - r.top - r.height / 2, e.clientX - r.left - r.width / 2) * 180 / Math.PI; };
  d.onpointerdown = e => { d.setPointerCapture(e.pointerId); ang = angulo(e); resto = 0; };
  d.onpointermove = e => { if (ang == null) return; const a = angulo(e); let v = a - ang; if (v > 180) v -= 360; if (v < -180) v += 360; ang = a; resto += v; while (Math.abs(resto) >= 28) { passo(Math.sign(resto)); resto -= Math.sign(resto) * 28; } };
  d.onpointerup = d.onpointercancel = () => { ang = null; };
  d.addEventListener('wheel', e => { e.preventDefault(); passo(-Math.sign(e.deltaY)); }, { passive: false });
  d.onkeydown = e => { const s = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[e.key]; if (s) { e.preventDefault(); e.stopPropagation(); passo(s); } };
  return v => { risco.style.transform = `rotate(${v}deg)`; pc.style.backgroundPositionX = Math.floor(((v % GOMO + GOMO) % GOMO) / GOMO * POSES) / (POSES - 1) * 100 + '%'; };
}
/* O seletor de canais corre o número na hora e só sintoniza quando para */
let alvo = null, paraCanal = 0, voltas = 0;
const giraCanal = giro('k-canal', 'Canal', 108, 0, d => {
  const l = roda(); if (!l.length) return; let i = l.indexOf(alvo || canal); if (i < 0) i = 0; alvo = l[(i + d + l.length) % l.length]; giraCanal(voltas += d * 28); $('led').textContent = alvo.n;
  if (ligada) { $('osd-num').textContent = alvo.n; $('osd-nome').textContent = alvo.nome; $('osd-info').textContent = nomePais(alvo.cc); $('osd-fala').textContent = ''; $('osd').hidden = false; }
  clearTimeout(paraCanal); paraCanal = setTimeout(() => { const c = alvo; alvo = null; escolher(c); }, 420);
});
let someVol = 0;
const giraVolume = giro('k-volume', 'Volume', 88, 11, d => volume(S.volume + d * .05));
function volume(v, quieto) {
  S.volume = Math.max(0, Math.min(1, Math.round(v * 20) / 20)); video.volume = S.volume * S.volume; giraVolume(-140 + S.volume * 280); if (quieto) return; gravar();
  const n = Math.round(S.volume * 20); $('osd-vol').textContent = 'VOLUME ' + '|'.repeat(n) + '.'.repeat(20 - n); $('osd-vol').hidden = !ligada; clearTimeout(someVol); someVol = setTimeout(() => { $('osd-vol').hidden = true; }, 1600);
}
$('k-volume').hidden = noIos; // no iPhone e no iPad o volume é o do aparelho

/* ---------- Teclado: números sintonizam, como no controle remoto ---------- */
let digitos = '', tDig = 0;
document.addEventListener('keydown', e => {
  if (e.ctrlKey && e.key.toLowerCase() === 'f') { e.preventDefault(); abrirGuia(true); return $('busca').focus(); }
  if (e.target.matches('input') || e.ctrlKey || e.altKey || e.metaKey) return; const k = e.key;
  if (/^\d$/.test(k)) { digitos = (digitos + k).slice(-4); $('led').textContent = digitos; if (ligada) { $('osd-num').textContent = digitos + '_'; $('osd-nome').textContent = $('osd-info').textContent = $('osd-fala').textContent = ''; $('osd').hidden = false; } clearTimeout(tDig); tDig = setTimeout(() => { const c = LISTA[+digitos - 1]; digitos = ''; if (c) escolher(c); else { pintar(); if (ligada) osd(); } }, 1300); }
  else if (k === 'PageUp' || k === 'ArrowUp' && $('guia').hidden) { e.preventDefault(); $('mais').click(); } else if (k === 'PageDown' || k === 'ArrowDown' && $('guia').hidden) { e.preventDefault(); $('menos').click(); }
  else if (k === 'ArrowRight' || k === '+') volume(S.volume + .05); else if (k === 'ArrowLeft' || k === '-') volume(S.volume - .05);
  else if (k === 'l' || k === 'L') legendar(); else if (k === 'd' || k === 'D') abrirRelato($('relato').hidden); else if (k === 'Escape' && !$('relato').hidden) abrirRelato(false); else if (k === 'g' || k === 'G') abrirGuia($('guia').hidden); else if (k === 'f' || k === 'F' || k === 'F11') { e.preventDefault(); telaCheia(); } else if (k === 'Escape' && !$('guia').hidden) abrirGuia(false);
  else if (k === ' ' && !e.target.matches('button')) { e.preventDefault(); forca(); }
});

/* ---------- Medidas: o tubo é sempre 4 por 3, com cantos abaulados ---------- */
let emPe = null;
function medir() {
  const W = innerWidth, H = innerHeight, cheia = document.fullscreenElement === $('tela'), pe = W / H < .92, deitadoPequeno = !pe && H < 500;
  raiz.classList.toggle('so-imagem', cheia || deitadoPequeno); $('toque').hidden = !(cheia || deitadoPequeno);
  raiz.classList.toggle('retrato', pe); raiz.classList.toggle('medio', pe && W >= 600);
  if (pe !== emPe) { emPe = pe; if (pe) $('tv').insertBefore($('guia'), $('painel')); else $('tela').insertBefore($('guia'), $('linhas')); abrirGuia(pe); }
  let w, h; const v = $('vao');
  if (cheia || deitadoPequeno) { w = W; h = H; $('tela').style.width = $('tela').style.height = ''; }
  else { const mw = v.clientWidth, mh = pe ? H * (W >= 600 ? .41 : H < 640 ? .31 : .345) : v.clientHeight; w = Math.floor(Math.min(mw, mh * 4 / 3)); h = Math.round(w * 3 / 4); $('tela').style.width = w + 'px'; $('tela').style.height = h + 'px'; $('mascara').style.width = w * 1.032 + 'px'; $('mascara').style.height = h * 1.032 + 'px'; }
  raiz.style.setProperty('--tl', Math.min(w, h * 1.78) + 'px'); Legendas.medir(); $('guia').style.setProperty('--gf', (pe ? (W >= 600 ? 21 : Math.max(16, W * .0445)) : Math.max(15, Math.min(24, w * .0245))) + 'px');
}
addEventListener('resize', medir); document.addEventListener('fullscreenchange', medir); new ResizeObserver(medir).observe($('tv'));

/* ---------- Partida ---------- */
Legendas.montar(video, falaMudou, S.legendas); document.fonts?.ready.then(() => Legendas.medir()); raiz.classList.add('desligada'); chaves(); volume(S.volume, true); medir(); pintar(); document.addEventListener('gesturestart', e => e.preventDefault());
if ('serviceWorker' in navigator && isSecureContext && !naJanela && location.protocol.startsWith('http')) { const tinha = !!navigator.serviceWorker.controller; navigator.serviceWorker.addEventListener('controllerchange', () => { if (tinha && !ligada) location.reload(); }); navigator.serviceWorker.register('sw.js').catch(() => {}); }
window.__tv = { get situacao() { return situacao; }, get canal() { return canal; }, video, LISTA, sintonizar, get filtrados() { return filtrados; } };
