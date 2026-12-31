// Compasso: jukebox. A estante escolhe, o mecanismo troca o disco e o player oficial toca.
import { criarMecanismo } from './mecanismo.js';
const $ = id => document.getElementById(id);
const semAcento = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const cod = n => String(n).padStart(4, '0'), mmss = s => { s = Math.max(0, Math.round(s || 0)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const GENEROS = ['Rock brasileiro', 'Rock internacional', 'MPB'];
const FAIXAS = CATALOGO.faixas.map((f, i) => { const a = CATALOGO.artistas[f[1]]; return { n: i + 1, g: f[0], a, t: f[2], d: f[3], ids: f.slice(4), fonte: 'yt', busca: semAcento(f[2] + ' ' + a) }; });
const guarda = { ler(k, v) { try { const x = localStorage.getItem('compasso.' + k); return x === null ? v : JSON.parse(x); } catch { return v; } }, por(k, v) { try { localStorage.setItem('compasso.' + k, JSON.stringify(v)); } catch {} } };
const NO_APP = !!window.compasso, IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent));
const TOQUE = matchMedia('(pointer: coarse)').matches;
const ICONES = { ja: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>', gd: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-7.5-4.6-9.6-9.2C.9 8.400 2.900 4.500 6.700 4.500c2 0 3.700 1 5.300 2.900 1.600-1.900 3.300-2.900 5.300-2.900 3.800 0 5.800 3.900 4.300 7.300C19.500 16.400 12 21 12 21z"/></svg>', tira: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.400 5 5 6.400 10.600 12 5 17.600 6.400 19 12 13.400 17.600 19 19 17.600 13.400 12 19 6.400 17.600 5 12 10.600z"/></svg>' };

let fila = [], atual = null, estado = 'parado', vez = 0, vigia = 0, aba = guarda.ler('aba', 0), digitado = '', tDigito = 0, mostra = [], mostrados = 0, recentes = [];
let sortear = guarda.ler('sortear', true), guardadas = new Set(guarda.ler('guardadas', [])), listas = guarda.ler('listas', []);

// ---------- mecanismo ----------
let mec;
try { mec = criarMecanismo($('mecanismo'), { som: (n, a) => Sons.tocar(n, a), calmo: matchMedia('(prefers-reduced-motion: reduce)').matches, fino: location.search.includes('fino'), foto: { fundo: 'pecas/interior.webp', luz: 'pecas/interior.hdr', pronto: () => $('caixa').classList.add('foto') } }); }
catch (e) { console.warn('Sem gráficos 3D:', e); $('caixa').classList.add('foto'); const espera = () => new Promise(r => setTimeout(() => r(true), 400)); mec = { trocar: espera, recolher: espera, girar() {}, progresso() {}, rotulo() {}, luz() {}, medir() {} }; }
window.__juke = { mec, get estado() { return estado; }, get atual() { return atual; }, get fila() { return fila; }, FAIXAS };

// ---------- avisos e ficha ----------
let tAviso = 0;
function aviso(txt, seg = 3.2) { const a = $('aviso'); a.textContent = txt; a.classList.add('vis'); clearTimeout(tAviso); tAviso = setTimeout(() => a.classList.remove('vis'), seg * 1000); }
function pintar() {
  const tocando = estado === 'tocando';
  document.body.classList.toggle('descansando', !tocando);
  $('b-tocar').textContent = tocando ? 'Pausar' : 'Tocar'; $('b-tocar').setAttribute('aria-pressed', tocando);
  $('b-sortear').setAttribute('aria-pressed', sortear);
  if (digitado) { $('f-num').textContent = digitado.padEnd(4, '·'); $('f-tit').textContent = 'Seleção'; $('f-art').textContent = 'Aperte TOCA ou complete os quatro números'; $('f-tempo').textContent = ''; }
  else if (atual) { $('f-num').textContent = atual.n ? cod(atual.n) : ''; $('f-tit').textContent = atual.t; $('f-art').textContent = estado === 'trocando' ? 'Trocando o disco…' : estado === 'esperando' ? atual.a + ' · aguardando o ' + (atual.fonte === 'sp' ? 'Spotify' : 'YouTube') : atual.a; if (!tocando && estado !== 'pausado') $('f-tempo').textContent = ''; }
  else { $('f-num').textContent = ''; $('f-tit').textContent = 'Escolha um disco'; $('f-art').textContent = 'Digite o número ou toque numa ficha da estante'; $('f-tempo').textContent = ''; }
  document.title = atual ? `${atual.t} | Compasso` : 'Compasso'; if ($('barra')) $('barra').textContent = document.title;
  const y = $('a-ytm'), s = $('a-sp');
  if (atual) { const q = encodeURIComponent(atual.semTitulo ? atual.t : atual.a + ' ' + atual.t);
    y.hidden = s.hidden = false; y.href = atual.fonte === 'yt' ? 'https://music.youtube.com/watch?v=' + atual.ids[atual.tent || 0] : 'https://music.youtube.com/search?q=' + q;
    s.href = atual.fonte === 'sp' ? 'https://open.spotify.com/' + atual.uri.split(':').slice(1).join('/') : 'https://open.spotify.com/search/' + q; } else y.hidden = s.hidden = true;
  for (const el of document.querySelectorAll('.tira.tocando')) el.classList.remove('tocando');
  if (atual?.n) document.querySelector(`.tira[data-n="${atual.n}"]`)?.classList.add('tocando');
  if ('mediaSession' in navigator && atual) { try { navigator.mediaSession.metadata = new MediaMetadata({ title: atual.t, artist: atual.a, album: 'Compasso' }); } catch {} }
  const f = document.querySelector('.aba[data-a="5"] small'); if (f) f.textContent = fila.length || '';
}

// ---------- tocar ----------
function destravar(sim) { $('destravar').hidden = !sim; }
async function tocarFaixa(f) {
  const meu = ++vez; clearTimeout(vigia); destravar(false); atual = f; f.tent = 0; estado = 'trocando'; pintar(); Tocador.parar();
  if (f.n) { recentes.push(f.n); if (recentes.length > 60) recentes.shift(); }
  const carga = f.fonte === 'sp' ? Tocador.spCarregar(f.uri) : Tocador.ytCarregar(f.ids[0]); carga.catch(() => {});
  const ok = await mec.trocar({ codigo: f.n || (f.t.length * 7 + 3), codigoTexto: f.n ? cod(f.n) : '', titulo: f.t, artista: f.a, genero: f.g ?? 3, selo: f.fonte === 'sp' ? 'SPOTIFY' : 'ESTÉREO' });
  if (!ok || meu !== vez) return;
  try { await carga; } catch { if (meu === vez) { aviso('Sem ligação com o ' + (f.fonte === 'sp' ? 'Spotify' : 'YouTube') + '. Confira a internet e toque de novo.', 6); estado = 'pausado'; pintar(); } return; }
  if (meu !== vez) return;
  estado = 'esperando'; pintar(); Tocador.tocar(); if (TOQUE) vigia = setTimeout(() => { if (meu === vez && estado !== 'tocando') destravar(true); }, 6000);
}
function sorteio() {
  const base = aba <= 2 ? FAIXAS.filter(f => f.g === aba) : aba === 3 && guardadas.size > 3 ? FAIXAS.filter(f => guardadas.has(f.n)) : FAIXAS;
  for (let i = 0; i < 30; i++) { const f = base[Math.random() * base.length | 0]; if (!recentes.includes(f.n) && !f.fora) return f; }
  return base[Math.random() * base.length | 0];
}
function proxima(porFim) { const f = fila.shift() || (sortear || !porFim ? sorteio() : null); if (f) tocarFaixa(f); else parar(); if (aba === 5) montarLista(); }
function parar() { vez++; clearTimeout(vigia); destravar(false); Tocador.parar(); mec.recolher(); atual = null; estado = 'parado'; pintar(); }
function alternar() { if (!atual) return proxima(false); if (estado === 'tocando') Tocador.pausar(); else if (estado !== 'trocando') Tocador.tocar(); }
function escolher(f, ja) {
  if (!atual || ja) { tocarFaixa(f); document.body.classList.remove('estante-aberta'); }
  else { fila.push(f); aviso(`Na fila (${fila.length}): ${f.t}`); pintar(); if (aba === 5) montarLista(); }
}
Tocador.ao('tocando', () => {
  if (!atual) return; clearTimeout(vigia); destravar(false); estado = 'tocando'; mec.girar(true);
  if (atual.semTitulo) { const d = Tocador.dados(); if (d.titulo) { atual.t = d.titulo; atual.a = (d.autor || 'YouTube').replace(/ - Topic$/, ''); atual.semTitulo = false; mec.rotulo({ titulo: atual.t, artista: atual.a, genero: 3 }); } }
  pintar();
});
Tocador.ao('pausado', () => { clearTimeout(vigia); if (estado === 'tocando') { estado = 'pausado'; mec.girar(false); pintar(); } });
Tocador.ao('fim', () => { if (atual && (estado === 'tocando' || estado === 'pausado')) proxima(true); });
Tocador.ao('erro', c => {
  if (!atual || atual.fonte !== 'yt') return; const f = atual;
  if (c === 153) return aviso('O YouTube recusou este aparelho como player. Abra a música pelo botão do YouTube Music.', 7);
  if ((f.tent || 0) + 1 < f.ids.length) { f.tent = (f.tent || 0) + 1; Tocador.ytCarregar(f.ids[f.tent]).then(() => Tocador.tocar()); pintar(); return; }
  f.fora = true; aviso(`“${f.t}” não está disponível agora. Passo ao próximo disco.`, 4.5); const meu = vez; setTimeout(() => { if (meu === vez) proxima(false); }, 1600);
});
setInterval(() => { if (estado !== 'tocando' || !atual) return; const { pos, dur } = Tocador.tempo(); if (dur > 0) { mec.progresso(pos / dur); if (!digitado) $('f-tempo').textContent = mmss(pos) + ' / ' + mmss(dur); } }, 500);

// ---------- teclado da máquina ----------
const TECLAS = [['1', 193, 780, 60], ['2', 261, 780, 60], ['3', 329, 780, 60], ['4', 397, 780, 60], ['5', 465, 780, 60], ['LIMPA', 549, 780, 96], ['6', 193, 832, 60], ['7', 261, 832, 60], ['8', 329, 832, 60], ['9', 397, 832, 60], ['0', 465, 832, 60], ['TOCA', 549, 832, 96]];
function tecla(k) {
  Sons.tocar('tecla'); clearTimeout(tDigito);
  if (k === 'LIMPA') digitado = '';
  else if (k === 'TOCA') { if (digitado) return confirmar(); alternar(); }
  else if (digitado.length < 4) { digitado += k; if (digitado.length === 4) tDigito = setTimeout(confirmar, 700); }
  $('n-visor').textContent = digitado.padEnd(4, '_').split('').join(' '); pintar();
}
function confirmar() {
  clearTimeout(tDigito); const n = parseInt(digitado, 10); digitado = ''; $('n-visor').textContent = '_ _ _ _'; $('numeros').hidden = true;
  if (n >= 1 && n <= FAIXAS.length) escolher(FAIXAS[n - 1]); else aviso(`Não há disco ${n || 0}. Os números vão de 0001 a ${FAIXAS.length}.`);
  pintar();
}
{ const t = $('teclado');
  for (const [k, x, y, w] of TECLAS) { const b = document.createElement('button'); b.type = 'button'; b.textContent = k; b.setAttribute('aria-label', k === 'LIMPA' ? 'Limpar a seleção' : k === 'TOCA' ? 'Tocar ou pausar' : 'Número ' + k);
    b.style.cssText = `left:${(x - w / 2) / 7.6}%;top:${(y - 21) / 12.2}%;width:${w / 7.6}%;height:${42 / 12.2}%`; b.onclick = () => tecla(k); t.append(b); }
  const tudo = document.createElement('button'); tudo.type = 'button'; tudo.className = 'tudo'; tudo.setAttribute('aria-label', 'Digitar o número do disco'); tudo.style.cssText = 'left:20.3%;top:61.2%;width:59.4%;height:9.6%'; tudo.onclick = () => { $('numeros').hidden = false; }; t.append(tudo);
  const nt = $('n-teclas'); for (const k of ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'LIMPA', '0', 'TOCA']) { const b = document.createElement('button'); b.type = 'button'; b.textContent = k === 'LIMPA' ? 'Limpa' : k === 'TOCA' ? 'Toca' : k; if (k.length > 1) b.className = 'v'; b.onclick = () => tecla(k); nt.append(b); }
  $('numeros').onclick = e => { if (e.target === $('numeros')) { $('numeros').hidden = true; digitado = ''; pintar(); } };
}

// ---------- estante ----------
const ABAS = [...GENEROS, 'Guardadas', 'Minhas listas', 'Fila'];
function montarAbas() {
  $('abas').replaceChildren(...ABAS.map((nome, i) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'aba'; b.dataset.a = i; b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', i === aba && !$('procurar').value);
    const n = i <= 2 ? FAIXAS.filter(f => f.g === i).length : i === 3 ? guardadas.size : i === 4 ? listas.length : fila.length; b.innerHTML = `${nome}<small>${n || ''}</small>`; b.onclick = () => { aba = i; guarda.por('aba', i); $('procurar').value = ''; montarAbas(); montarLista(); }; return b; }));
}
function tira(f, i) {
  const d = document.createElement('div'); d.className = 'tira'; d.setAttribute('role', 'listitem'); d.tabIndex = 0; d.dataset.g = f.g ?? 3; if (f.n) d.dataset.n = f.n; if (i !== undefined) d.dataset.i = i;
  const g = f.n ? `<button type="button" class="gd" aria-pressed="${guardadas.has(f.n)}" aria-label="Guardar ${f.t}">${ICONES.gd}</button>` : `<button type="button" class="tr" aria-label="Tirar ${f.t}">${ICONES.tira}</button>`;
  d.innerHTML = `<b>${f.n ? cod(f.n) : f.marca || '♪'}</b><span><strong></strong><small></small></span><i>${f.d ? mmss(f.d) : ''}</i><button type="button" class="ja" aria-label="Tocar agora ${f.t}">${ICONES.ja}</button>${g}`;
  d.querySelector('strong').textContent = f.t; d.querySelector('small').textContent = f.a; if (atual && atual === f) d.classList.add('tocando'); return d;
}
function maisLinhas() {
  const l = $('lista'), fr = document.createDocumentFragment(), agrupar = aba <= 2 && !$('procurar').value; let ant = mostrados ? mostra[mostrados - 1].a : null;
  for (const f of mostra.slice(mostrados, mostrados + 70)) { if (agrupar && f.a !== ant) { const h = document.createElement('p'); h.className = 'artista'; h.textContent = f.a; fr.append(h); ant = f.a; } fr.append(tira(f, mostra.indexOf(f))); }
  mostrados = Math.min(mostra.length, mostrados + 70); l.append(fr);
}
function montarLista() {
  const q = semAcento($('procurar').value.trim()), l = $('lista'); l.replaceChildren(); mostrados = 0; $('colar').hidden = !(aba === 4 && !q); let vazio = '';
  if (q) { const p = q.split(/\s+/); mostra = FAIXAS.filter(f => p.every(x => f.busca.includes(x) || cod(f.n).includes(x))).slice(0, 400); vazio = 'Nada encontrado no catálogo. Use “Abrir no YouTube Music” ou cole um link em Minhas listas.'; }
  else if (aba <= 2) mostra = FAIXAS.filter(f => f.g === aba);
  else if (aba === 3) { mostra = FAIXAS.filter(f => guardadas.has(f.n)); vazio = 'Toque no coração de uma ficha para guardar o disco aqui.'; }
  else if (aba === 4) { mostra = listas.map(x => ({ ...x, t: x.nome, a: x.tipo === 'sp' ? 'Spotify' : x.tipo === 'yt-lista' ? 'Lista do YouTube Music' : 'YouTube Music', marca: x.tipo === 'sp' ? 'SP' : 'YT', g: 3, lista: x })); vazio = ''; }
  else { mostra = fila; vazio = 'A fila está vazia. Com “Sortear” ligado, a jukebox escolhe o próximo disco.'; }
  if (!mostra.length && vazio) { const p = document.createElement('p'); p.className = 'vazio'; p.textContent = vazio; l.append(p); } else maisLinhas();
  l.scrollTop = 0; pintar();
}
$('lista').addEventListener('scroll', () => { const l = $('lista'); if (mostrados < mostra.length && l.scrollTop + l.clientHeight > l.scrollHeight - 600) maisLinhas(); }, { passive: true });
function acaoDaTira(e) {
  const d = e.target.closest('.tira'); if (!d) return; const f = mostra[+d.dataset.i]; if (!f) return; const b = e.target.closest('button');
  if (b?.classList.contains('gd')) { guardadas.has(f.n) ? guardadas.delete(f.n) : guardadas.add(f.n); guarda.por('guardadas', [...guardadas]); b.setAttribute('aria-pressed', guardadas.has(f.n)); montarAbas(); if (aba === 3 && !$('procurar').value) montarLista(); return; }
  if (b?.classList.contains('tr')) { if (f.lista) { listas = listas.filter(x => x !== f.lista); guarda.por('listas', listas); } else fila.splice(fila.indexOf(f), 1); montarAbas(); montarLista(); return; }
  if (f.lista) return abrirLista(f.lista);
  if (aba === 5 && !$('procurar').value) { fila.splice(fila.indexOf(f), 1); tocarFaixa(f); montarLista(); return; }
  escolher(f, !!b?.classList.contains('ja'));
}
$('lista').addEventListener('click', acaoDaTira);
$('lista').addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.classList.contains('tira')) { e.preventDefault(); acaoDaTira(e); } });
let tBusca = 0; $('procurar').addEventListener('input', () => { clearTimeout(tBusca); tBusca = setTimeout(() => { montarAbas(); montarLista(); }, 140); });

// ---------- Spotify e YouTube Music: links do usuário ----------
function lerLink(txt) {
  let u; try { u = new URL(txt.trim()); } catch { return null; } const h = u.hostname.replace(/^www\.|^m\./, '');
  if (h === 'open.spotify.com') { const m = u.pathname.match(/\/(track|album|playlist|artist|episode|show)\/([A-Za-z0-9]+)/); return m ? { tipo: 'sp', uri: `spotify:${m[1]}:${m[2]}`, url: `https://open.spotify.com/${m[1]}/${m[2]}`, nome: { track: 'Música', album: 'Álbum', playlist: 'Lista', artist: 'Artista', episode: 'Episódio', show: 'Programa' }[m[1]] + ' do Spotify' } : null; }
  if (h === 'youtu.be') { const id = u.pathname.slice(1, 12); return id.length === 11 ? { tipo: 'yt-video', ids: [id], url: 'https://www.youtube.com/watch?v=' + id, nome: 'Música do YouTube' } : null; }
  if (/(^|\.)youtube\.com$/.test(h)) { const l = u.searchParams.get('list'), v = u.searchParams.get('v');
    if (l && !/^(RD|WL|LL)/.test(l)) return { tipo: 'yt-lista', lista: l, url: 'https://www.youtube.com/playlist?list=' + l, nome: 'Lista do YouTube Music' };
    if (v && /^[\w-]{11}$/.test(v)) return { tipo: 'yt-video', ids: [v], url: 'https://www.youtube.com/watch?v=' + v, nome: 'Música do YouTube' };
    if (u.pathname.startsWith('/browse/')) return { erro: 'Esse endereço é da página do álbum. No YouTube Music, use Compartilhar e copie o link que ele oferece.' }; }
  return null;
}
$('colar').addEventListener('submit', async e => {
  e.preventDefault(); const x = lerLink($('link').value); if (!x) return aviso('Não reconheci o link. Cole um endereço do YouTube Music, do YouTube ou do Spotify.', 5); if (x.erro) return aviso(x.erro, 7);
  if (listas.some(l => l.url === x.url)) return aviso('Esse link já está nas suas listas.');
  try { const r = await fetch((x.tipo === 'sp' ? 'https://open.spotify.com/oembed?url=' : 'https://www.youtube.com/oembed?format=json&url=') + encodeURIComponent(x.url)); if (r.ok) { const j = await r.json(); if (j.title) x.nome = j.title; } } catch {}
  listas.unshift(x); guarda.por('listas', listas); $('link').value = ''; montarAbas(); montarLista(); aviso('Adicionado. Toque na ficha para tocar.');
});
async function abrirLista(x) {
  if (x.tipo === 'sp') return escolher({ fonte: 'sp', uri: x.uri, t: x.nome, a: 'Spotify', g: 3 }, true);
  if (x.tipo === 'yt-video') return escolher({ fonte: 'yt', ids: x.ids, t: x.nome, a: 'YouTube Music', g: 3, semTitulo: true }, true);
  aviso('Lendo a lista…', 8); const meu = ++vez; Tocador.parar(); const ids = await Tocador.lista(x.lista); if (meu !== vez) return;
  if (!ids.length) return aviso('Não consegui ler a lista. Ela precisa estar pública ou não listada no YouTube.', 7);
  const fs = ids.slice(0, 200).map((id, i) => ({ fonte: 'yt', ids: [id], t: `${x.nome} · faixa ${i + 1}`, a: 'YouTube Music', g: 3, semTitulo: true }));
  fila = fs.slice(1).concat(fila); aviso(`${fs.length} faixas da lista na fila.`); tocarFaixa(fs[0]); montarAbas(); document.body.classList.remove('estante-aberta');
}

// ---------- comandos ----------
$('b-tocar').onclick = alternar; $('b-proxima').onclick = () => proxima(false); $('b-parar').onclick = parar;
$('b-sortear').onclick = () => { sortear = !sortear; guarda.por('sortear', sortear); pintar(); aviso(sortear ? 'Sortear ligado: quando a fila acaba, a jukebox escolhe.' : 'Sortear desligado: a jukebox para quando a fila acaba.'); };
$('b-discos').onclick = () => document.body.classList.add('estante-aberta'); $('b-fechar').onclick = () => document.body.classList.remove('estante-aberta');
$('v-som').value = guarda.ler('vol', 80); Tocador.volume(+$('v-som').value); $('v-som').oninput = e => { Tocador.volume(+e.target.value); guarda.por('vol', +e.target.value); };
if (IOS) document.body.classList.add('sem-volume');
for (const a of [$('a-ytm'), $('a-sp')]) a.addEventListener('click', e => { if (estado === 'tocando') Tocador.pausar(); if (NO_APP) { e.preventDefault(); window.compasso.abrir(a.href); } });
addEventListener('keydown', e => {
  if (e.target.matches('input,textarea,select') || e.ctrlKey || e.metaKey || e.altKey) return;
  if (/^\d$/.test(e.key)) tecla(e.key); else if (e.key === 'Enter' && digitado) confirmar(); else if (e.key === 'Backspace' || e.key === 'Escape') { if (digitado) tecla('LIMPA'); $('numeros').hidden = true; }
  else if (e.key === ' ' && !e.target.closest('button,.tira')) { e.preventDefault(); alternar(); } else if (e.key === 'ArrowRight') proxima(false);
});
if ('mediaSession' in navigator) { try { navigator.mediaSession.setActionHandler('nexttrack', () => proxima(false)); navigator.mediaSession.setActionHandler('play', () => Tocador.tocar()); navigator.mediaSession.setActionHandler('pause', () => Tocador.pausar()); } catch {} }

// ---------- medidas ----------
function medir() { const c = $('caixa'); $('teclado').classList.toggle('pequeno', c.clientHeight * 42 / 1220 < (TOQUE ? 32 : 17)); mec.medir(); }
new ResizeObserver(medir).observe($('caixa')); addEventListener('orientationchange', () => setTimeout(medir, 300));
if (NO_APP) { document.documentElement.classList.add('janela'); $('barra').hidden = false; }
else if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
montarAbas(); montarLista(); medir(); pintar();
