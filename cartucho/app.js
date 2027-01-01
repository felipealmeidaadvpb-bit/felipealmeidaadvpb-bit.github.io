'use strict';
(() => {
  const $ = (id) => document.getElementById(id);
  const CONSOLES = [
    { id: 'a26', nome: 'Atari 2600', core: 'atari2600', ext: ['a26'], cor: '#f08a3c' },
    { id: 'a78', nome: 'Atari 7800', core: 'atari7800', ext: ['a78'], cor: '#f08a3c' },
    { id: 'lynx', nome: 'Atari Lynx', core: 'lynx', ext: ['lnx'], cor: '#f08a3c' },
    { id: 'sms', nome: 'Master System e Game Gear', curto: 'Master System', core: 'genesis_plus_gx', ext: ['sms', 'gg', 'sg'], cor: '#6fa8ff' },
    { id: 'md', nome: 'Mega Drive', core: 'segaMD', ext: ['md', 'gen', 'smd'], cor: '#6fa8ff' },
    { id: 'nes', nome: 'Nintendo 8 bits', core: 'nes', ext: ['nes'], cor: '#ff7a6a' },
    { id: 'snes', nome: 'Super Nintendo', core: 'snes', ext: ['sfc', 'smc'], cor: '#b79cff' },
    { id: 'n64', nome: 'Nintendo 64', core: 'n64', ext: ['z64', 'n64', 'v64'], cor: '#7fd67f' },
    { id: 'psx', nome: 'PlayStation', core: 'psx', ext: ['exe', 'chd', 'pbp'], cor: '#c9c9d2' },
    { id: 'gb', nome: 'Game Boy', core: 'gb', ext: ['gb', 'gbc'], cor: '#a8c64e' },
    { id: 'gba', nome: 'Game Boy Advance', core: 'gba', ext: ['gba'], cor: '#8f9dff' },
    { id: 'pce', nome: 'PC Engine', core: 'pce', ext: ['pce'], cor: '#ffb86b' },
    { id: 'col', nome: 'ColecoVision', core: 'coleco', ext: ['col'], cor: '#e8b33a' },
    { id: 'ws', nome: 'WonderSwan', core: 'ws', ext: ['ws', 'wsc'], cor: '#7fd6c9' },
    { id: 'c8', nome: 'CHIP-8', tipo: 'c8', ext: [], cor: '#e8b33a' },
    { id: 'w4', nome: 'WASM-4', tipo: 'w4', ext: [], cor: '#86c06c' },
  ];
  const CON = Object.fromEntries(CONSOLES.map((c) => [c.id, c]));
  const EXT = {}; CONSOLES.forEach((c) => c.ext.forEach((e) => { EXT[e] = c.id; }));
  const limpa = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const JOGOS = (typeof CATALOGO !== 'undefined' ? CATALOGO.jogos : []).map((j, i) => ({ k: j[5], p: j[0], t: j[1], a: j[2], l: j[3], f: j[4], h: j[5], e: j[6], busca: limpa(j[1] + ' ' + j[2]) }));
  const porChave = new Map(JOGOS.map((j) => [j.k, j]));
  const guarda = { ler(c, p) { try { return JSON.parse(localStorage.getItem('cartucho.' + c)) ?? p; } catch (e) { return p; } }, por(c, v) { try { localStorage.setItem('cartucho.' + c, JSON.stringify(v)); } catch (e) {} } };
  let guardados = new Set(guarda.ler('guardados', []));
  let meus = [];
  let aba = 'todos', termo = '', atual = null, estado = 'parado', vez = 0, mostrados = 0, lista = [];
  const corpo = document.body, quadro = $('jogo');
  // No iPhone e no iPad a chave de silêncio cala os jogos, a menos que a página se declare um tocador
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { /* aparelho sem esse ajuste */ }
  // Em tela de toque (telefone e tablet) o jogo ocupa a tela inteira, com os botões sobre ela; o iPad também, porque nele não há teclado
  const portatil = () => matchMedia('(pointer: coarse)').matches && (navigator.maxTouchPoints > 0 || innerWidth <= 860 || innerHeight <= 520);

  /* ---------- banco local dos jogos do usuário ---------- */
  const banco = () => new Promise((ok, erro) => { const r = indexedDB.open('cartucho', 1); r.onupgradeneeded = () => r.result.createObjectStore('meus', { keyPath: 'k' }); r.onsuccess = () => ok(r.result); r.onerror = () => erro(r.error); });
  const noBanco = async (modo, f) => { const b = await banco(); return new Promise((ok, erro) => { const t = b.transaction('meus', modo); const r = f(t.objectStore('meus')); t.oncomplete = () => ok(r && r.result); t.onerror = () => erro(t.error); }); };
  const lerMeus = async () => { try { meus = ((await noBanco('readonly', (s) => s.getAll())) || []).map((m) => ({ ...m, meu: true, busca: limpa(m.t) })).sort((a, b) => b.q - a.q); } catch (e) { meus = []; } };

  /* ---------- sons do encaixe ---------- */
  let ac;
  const som = (tipo) => {
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume();
      const t = ac.currentTime, n = ac.sampleRate * .09, b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (n * (tipo === 'encaixe' ? .10 : .22)));
      const s = ac.createBufferSource(); s.buffer = b; const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = tipo === 'encaixe' ? 1700 : 900; const g = ac.createGain(); g.gain.value = tipo === 'encaixe' ? .5 : .28;
      s.connect(f); f.connect(g); g.connect(ac.destination); s.start(t);
      if (tipo === 'encaixe') { const o = ac.createOscillator(), og = ac.createGain(); o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(55, t + .09); og.gain.setValueAtTime(.35, t); og.gain.exponentialRampToValueAtTime(.001, t + .12); o.connect(og); og.connect(ac.destination); o.start(t); o.stop(t + .13); }
    } catch (e) {}
  };

  /* ---------- estante ---------- */
  const capa = (j) => (j.meu ? null : `capas/${j.h}.webp`);
  const quantos = (id) => (id === 'todos' ? JOGOS.length : id === 'guardados' ? JOGOS.filter((j) => guardados.has(j.k)).length + meus.filter((j) => guardados.has(j.k)).length : id === 'meus' ? meus.length : JOGOS.filter((j) => j.p === id).length);
  function abas() {
    const el = $('abas'); el.textContent = '';
    const itens = [['todos', 'Todos']].concat(CONSOLES.filter((c) => JOGOS.some((j) => j.p === c.id)).map((c) => [c.id, c.curto || c.nome]), [['guardados', 'Guardados'], ['meus', 'Meus jogos']]);
    for (const [id, nome] of itens) {
      const b = document.createElement('button'); b.type = 'button'; b.dataset.aba = id; b.setAttribute('aria-pressed', String(id === aba));
      b.append(nome); const n = document.createElement('b'); n.textContent = quantos(id); b.append(n);
      b.onclick = () => { aba = id; abas(); listar(); $('grade').scrollTop = 0; };
      el.append(b);
    }
  }
  function cartao(j) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'jogo'; b.setAttribute('role', 'listitem'); b.dataset.k = j.k; b.style.setProperty('--cor', CON[j.p].cor);
    if (guardados.has(j.k)) b.classList.add('guardado'); if (atual && atual.k === j.k) b.classList.add('tocando');
    const c = capa(j), cx = document.createElement('span'); cx.className = 'cart';
    const sem = () => { const s = document.createElement('span'); s.className = 'sem'; s.textContent = j.t.slice(0, 2).toUpperCase(); return s; };
    if (c) { const im = document.createElement('img'); im.loading = 'lazy'; im.decoding = 'async'; im.alt = ''; im.src = c; im.onerror = () => im.replaceWith(sem()); cx.append(im); } else cx.append(sem());
    b.append(cx);
    const n = document.createElement('span'); n.className = 'nome'; n.textContent = j.t; const d = document.createElement('span'); d.className = 'de'; d.textContent = CON[j.p].curto || CON[j.p].nome;
    b.append(n, d); b.onclick = () => abrirFicha(j); return b;
  }
  function mais() { const g = $('grade'), fim = Math.min(lista.length, mostrados + 72), f = document.createDocumentFragment(); for (; mostrados < fim; mostrados++) f.append(cartao(lista[mostrados])); g.append(f); if (mostrados < lista.length) { const s = document.createElement('i'); s.id = 'sentinela'; g.append(s); olheiro.observe(s); } }
  const olheiro = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { const s = $('sentinela'); if (s) { olheiro.unobserve(s); s.remove(); } mais(); } }, { rootMargin: '600px' });
  function listar() {
    const t = limpa(termo.trim());
    let base = aba === 'meus' ? meus : aba === 'guardados' ? JOGOS.concat(meus).filter((j) => guardados.has(j.k)) : aba === 'todos' ? JOGOS : JOGOS.filter((j) => j.p === aba);
    lista = t ? base.filter((j) => t.split(/\s+/).every((p) => j.busca.includes(p))) : base;
    $('grade').textContent = ''; mostrados = 0; mais();
    const v = $('vazio'); v.hidden = lista.length > 0;
    if (!lista.length) v.textContent = t ? `Nenhum jogo com “${termo.trim()}” nesta aba.` : aba === 'meus' ? 'Nenhum jogo seu ainda. Use o botão Abrir um jogo meu para trazer um arquivo.' : aba === 'guardados' ? 'Nenhum jogo guardado. Abra a ficha de um jogo e escolha Guardar.' : 'Nenhum jogo nesta aba.';
  }
  function conta() { const n = new Set(JOGOS.map((j) => j.p)).size; $('conta').textContent = `${JOGOS.length.toLocaleString('pt-BR')} jogos livres de ${n} ${n === 1 ? 'sistema' : 'sistemas'}`; }

  /* ---------- ficha do jogo ---------- */
  let naFicha = null;
  function abrirFicha(j) {
    naFicha = j; const c = capa(j); $('f-capa').hidden = !c; if (c) $('f-capa').src = c;
    $('f-console').textContent = CON[j.p].nome; $('f-titulo').textContent = j.t; $('f-autor').textContent = j.meu ? 'Arquivo seu, guardado neste aparelho.' : (j.a ? 'de ' + j.a : '');
    $('f-lic').parentElement.hidden = !!j.meu; $('f-lic').textContent = j.l || '';
    const a = $('f-fonte'); a.textContent = j.f ? j.f.replace(/^https?:\/\//, '') : ''; a.href = j.f || '#';
    $('f-guarda').textContent = guardados.has(j.k) ? 'Tirar dos guardados' : 'Guardar'; $('f-apaga').hidden = !j.meu;
    $('ficha').showModal();
  }
  $('f-fonte').onclick = (e) => { if (window.cartucho && window.cartucho.abrir) { e.preventDefault(); window.cartucho.abrir($('f-fonte').href); } };
  $('f-joga').onclick = () => { const j = naFicha; $('ficha').close(); jogar(j); };
  $('f-guarda').onclick = () => { const j = naFicha; if (guardados.has(j.k)) guardados.delete(j.k); else guardados.add(j.k); guarda.por('guardados', [...guardados]); $('f-guarda').textContent = guardados.has(j.k) ? 'Tirar dos guardados' : 'Guardar'; abas(); if (aba === 'guardados') listar(); else document.querySelectorAll('.jogo').forEach((b) => { if (b.dataset.k === j.k) b.classList.toggle('guardado', guardados.has(j.k)); }); };
  $('f-apaga').onclick = async () => { const j = naFicha; if (atual && atual.k === j.k) tirar(); await noBanco('readwrite', (s) => s.delete(j.k)); guardados.delete(j.k); guarda.por('guardados', [...guardados]); await lerMeus(); $('ficha').close(); abas(); listar(); avisar('Jogo apagado deste aparelho.'); };

  /* ---------- o aparelho: cartucho entra, TV liga ---------- */
  const espera = (ms) => new Promise((r) => setTimeout(r, ms));
  let urlTemp = null;
  async function jogar(j) {
    const minha = ++vez;
    if (estado !== 'parado') { tirar(true); await espera(360); if (minha !== vez) return; }
    atual = j; estado = 'entrando'; guarda.por('ultimo', j.k);
    const c = capa(j); const r = $('cart-rotulo'); r.hidden = !c; if (c) r.src = c;
    $('agora').textContent = 'Encaixando ' + j.t + '…';
    document.querySelectorAll('.jogo.tocando').forEach((b) => b.classList.remove('tocando')); document.querySelectorAll('.jogo').forEach((b) => { if (b.dataset.k === j.k) b.classList.add('tocando'); });
    if (scrollY > 40) scrollTo({ top: 0, behavior: 'smooth' });
    corpo.classList.add('cart-fora'); await espera(560); if (minha !== vez) return;
    corpo.classList.replace('cart-fora', 'cart-dentro'); await espera(300); som('encaixe'); await espera(240); if (minha !== vez) return;
    corpo.classList.add('ligado', 'ligando'); som('liga');
    let u;
    if (j.meu) { const reg = await noBanco('readonly', (s) => s.get(j.k)); if (minha !== vez) return; if (!reg) { avisar('Este arquivo não está mais guardado neste aparelho.'); tirar(); return; } urlTemp = URL.createObjectURL(reg.b); u = urlTemp; }
    else u = new URL(`jogos/${j.p}/${j.h}.${j.e}`, location.href).href;
    const con = CON[j.p], modoPortatil = portatil();
    (modoPortatil ? $('portatil') : $('tubo')).prepend(quadro); $('portatil').hidden = !modoPortatil;
    quadro.hidden = false; $('p-nome').textContent = j.t;
    quadro.src = con.tipo === 'w4' ? 'w4/index.html?url=' + encodeURIComponent(u) : con.tipo === 'c8' ? 'c8/index.html?p=' + encodeURIComponent(j.h) : 'jogo.html?' + new URLSearchParams({ c: con.core, u, n: j.meu ? j.n : j.t, id: j.k, f: modoPortatil ? '0' : '1' }).toString();
    corpo.classList.toggle('riscas', !!con.tipo && !modoPortatil);
    estado = 'jogando'; $('agora').textContent = `${j.t}, no ${CON[j.p].nome}`;
    for (const id of ['b-cheia', 'b-reinicia', 'b-tira']) $(id).disabled = false;
    setTimeout(() => corpo.classList.remove('ligando'), 700);
    setTimeout(() => { try { quadro.contentWindow.focus(); } catch (e) {} }, 900);
  }
  function tirar(rapido) {
    if (!rapido) vez++;
    quadro.src = 'about:blank'; quadro.hidden = true; $('portatil').hidden = true; $('tubo').prepend(quadro);
    if (urlTemp) { URL.revokeObjectURL(urlTemp); urlTemp = null; }
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    corpo.classList.remove('ligado', 'ligando', 'cart-dentro', 'riscas'); corpo.classList.add('cart-fora'); som('tira');
    setTimeout(() => { if (estado === 'parado') corpo.classList.remove('cart-fora'); }, 420);
    estado = 'parado'; atual = null; $('agora').textContent = 'Escolha um cartucho na estante.';
    document.querySelectorAll('.jogo.tocando').forEach((b) => b.classList.remove('tocando'));
    for (const id of ['b-cheia', 'b-reinicia', 'b-tira']) $(id).disabled = true;
  }
  $('b-tira').onclick = () => tirar(); $('b-sair').onclick = () => tirar();
  $('b-reinicia').onclick = () => { if (atual && CON[atual.p].tipo) { quadro.src = quadro.src; return; } try { quadro.contentWindow.postMessage({ cartucho: 'reinicia' }, location.origin); quadro.contentWindow.focus(); } catch (e) {} };
  $('b-cheia').onclick = () => { const f = quadro.requestFullscreen || quadro.webkitRequestFullscreen; if (f) Promise.resolve(f.call(quadro)).catch(() => avisar('Este navegador não deixou abrir em tela cheia.')); try { quadro.contentWindow.focus(); } catch (e) {} };
  $('tubo').addEventListener('pointerdown', () => { if (estado === 'jogando') try { quadro.contentWindow.focus(); } catch (e) {} });
  $('b-ajuda').onclick = () => $('ajuda').showModal();
  addEventListener('message', (e) => { if (e.origin !== location.origin || !e.data || !e.data.cartucho) return; if (e.data.cartucho === 'rodando') try { quadro.contentWindow.focus(); } catch (er) {} });

  /* ---------- jogo do usuário ---------- */
  let pendente = null;
  $('b-meu').onclick = () => { $('m-qual').hidden = true; $('m-erro').hidden = true; pendente = null; $('meu').showModal(); };
  $('m-escolhe').onclick = () => $('m-arq').click();
  $('m-arq').onchange = () => {
    const f = $('m-arq').files[0]; $('m-arq').value = ''; if (!f) return;
    $('m-erro').hidden = true;
    if (f.size > 700 * 1024 * 1024) { $('m-erro').textContent = 'Este arquivo passa de 700 MB e não cabe na memória do navegador.'; $('m-erro').hidden = false; return; }
    const e = (f.name.split('.').pop() || '').toLowerCase(); pendente = f;
    if (EXT[e]) return guardarMeu(EXT[e]);
    const s = $('m-console'); s.textContent = ''; for (const c of CONSOLES.filter((c) => c.core)) { const o = document.createElement('option'); o.value = c.id; o.textContent = c.nome; s.append(o); }
    $('m-nome').textContent = f.name; $('m-qual').hidden = false;
  };
  $('m-ok').onclick = () => guardarMeu($('m-console').value);
  async function guardarMeu(p) {
    const f = pendente; if (!f) return;
    const reg = { k: 'meu-' + Date.now().toString(36), p, t: f.name.replace(/\.[^.]+$/, ''), n: f.name, q: Date.now(), b: f };
    try { await noBanco('readwrite', (s) => s.put(reg)); } catch (e) { $('m-erro').textContent = 'Não houve espaço para guardar este arquivo no aparelho.'; $('m-erro').hidden = false; return; }
    pendente = null; await lerMeus(); $('meu').close(); aba = 'meus'; abas(); listar(); jogar(meus.find((m) => m.k === reg.k));
  }

  /* ---------- miudezas ---------- */
  let tAviso; function avisar(t) { const a = $('aviso'); a.textContent = t; a.hidden = false; clearTimeout(tAviso); tAviso = setTimeout(() => { a.hidden = true; }, 4200); }
  let tBusca; $('q').addEventListener('input', () => { clearTimeout(tBusca); tBusca = setTimeout(() => { termo = $('q').value; listar(); }, 140); });
  for (const d of document.querySelectorAll('dialog')) d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && estado === 'jogando' && !document.querySelector('dialog[open]') && !$('portatil').hidden) tirar(); });
  window.__cartucho = { get estado() { return estado; }, get atual() { return atual; }, JOGOS, jogar, tirar, quadro };

  if (window.cartucho) corpo.classList.add('app');
  (async () => { await lerMeus(); conta(); abas(); listar(); })();
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
