// Quem toca de verdade: o player oficial do YouTube ou o do Spotify, dentro da "tela". A jukebox só comanda e acompanha.
const Tocador = (() => {
  const ouvintes = {}, avisar = (ev, x) => (ouvintes[ev] || []).forEach(f => f(x));
  let yt = null, ytProm = null, sp = null, spProm = null, modo = null, vol = 80, spE = { pos: 0, dur: 0, pausado: true }, spFim = false;
  const $ = id => document.getElementById(id);
  function script(src) { return new Promise((ok, falha) => { const s = document.createElement('script'); s.src = src; s.async = true; s.onload = ok; s.onerror = () => { s.remove(); falha(new Error('rede')); }; document.head.append(s); }); }
  function mostrar(m) { modo = m; $('yt').hidden = m !== 'yt'; $('sp').hidden = m !== 'sp'; $('tela-vazia').hidden = !!m; }
  function prepararYT() {
    return ytProm ||= new Promise((ok, falha) => {
      const montar = () => { yt = new YT.Player('yt', { width: '100%', height: '100%', playerVars: { playsinline: 1, rel: 0, fs: 0, iv_load_policy: 3, enablejsapi: 1, origin: location.origin },
        events: { onReady: () => { try { yt.setVolume(vol); } catch {} ok(yt); }, onStateChange: e => avisar({ 0: 'fim', 1: 'tocando', 2: 'pausado', 3: 'carregando', 5: 'pronto' }[e.data] || 'outro'), onError: e => avisar('erro', e.data) } }); };
      if (window.YT && YT.Player) montar(); else { window.onYouTubeIframeAPIReady = montar; script('https://www.youtube.com/iframe_api').catch(falha); }
      setTimeout(() => falha(new Error('tempo')), 25000);
    }).catch(e => { ytProm = null; throw e; });
  }
  function prepararSP(uri) {
    return spProm ||= new Promise((ok, falha) => {
      window.onSpotifyIframeApiReady = api => {
        const alto = $('tela').clientHeight >= 352 ? 352 : 152;
        api.createController($('sp-dentro'), { uri, width: '100%', height: alto }, c => {
          sp = c; sp.uriAtual = uri;
          c.addListener('playback_update', e => { const d = e.data || {}; spE = { pos: (d.position || 0) / 1000, dur: (d.duration || 0) / 1000, pausado: !!d.isPaused };
            if (!d.isPaused) { spFim = false; avisar('tocando'); } else if (d.duration && d.position >= d.duration - 900 && !spFim) { spFim = true; avisar('fim'); } else avisar('pausado'); });
          c.addListener('ready', () => ok(c)); setTimeout(() => ok(c), 6000);
        });
      };
      script('https://open.spotify.com/embed/iframe-api/v1').catch(falha); setTimeout(() => falha(new Error('tempo')), 25000);
    }).catch(e => { spProm = null; throw e; });
  }
  return {
    ao(ev, f) { (ouvintes[ev] ||= []).push(f); },
    get modo() { return modo; },
    async ytCarregar(id) { await prepararYT(); if (sp) try { sp.pause(); } catch {} mostrar('yt'); yt.cueVideoById(id); },
    async spCarregar(uri) { if (yt) try { yt.stopVideo(); } catch {} mostrar('sp'); spFim = false; spE = { pos: 0, dur: 0, pausado: true }; const c = await prepararSP(uri); if (c.uriAtual !== uri) { c.loadUri(uri); c.uriAtual = uri; } },
    /** Identificadores dos vídeos de uma lista pública do YouTube ou do YouTube Music. */
    async lista(id) {
      await prepararYT(); mostrar('yt');
      return new Promise(ok => { let feito = false; const fim = () => { if (feito) return; feito = true; let l = []; try { l = yt.getPlaylist() || []; } catch {} ok(l); };
        (ouvintes.pronto ||= []).push(function uma() { ouvintes.pronto.splice(ouvintes.pronto.indexOf(uma), 1); setTimeout(fim, 150); });
        (ouvintes.erro ||= []).push(function uma() { ouvintes.erro.splice(ouvintes.erro.indexOf(uma), 1); fim(); });
        yt.cuePlaylist({ listType: 'playlist', list: id }); setTimeout(fim, 12000); });
    },
    tocar() { try { if (modo === 'yt') yt.playVideo(); else if (modo === 'sp') (spE.pos > 0 ? sp.resume() : sp.play()); } catch {} },
    pausar() { try { if (modo === 'yt') yt.pauseVideo(); else if (modo === 'sp') sp.pause(); } catch {} },
    parar() { try { if (modo === 'yt' && yt) yt.stopVideo(); else if (modo === 'sp' && sp) sp.pause(); } catch {} },
    volume(v) { vol = v; try { if (yt) { yt.unMute(); yt.setVolume(v); } } catch {} },
    tempo() { try { if (modo === 'yt') return { pos: yt.getCurrentTime() || 0, dur: yt.getDuration() || 0 }; } catch {} return modo === 'sp' ? spE : { pos: 0, dur: 0 }; },
    dados() { try { const d = yt.getVideoData(); return { titulo: d.title, autor: d.author, id: d.video_id }; } catch { return {}; } },
    esvaziar() { mostrar(null); },
  };
})();
