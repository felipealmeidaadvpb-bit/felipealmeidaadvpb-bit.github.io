'use strict';
/* No iPhone e no iPad o som precisa sair direto do tocador do sistema: é o que o mantém no ar
   com a tela bloqueada. Por isso não há controle de tom, e o volume fica nos botões do aparelho. */
const Som = (() => {
  const a = new Audio(); a.preload = 'none'; a.setAttribute('playsinline', '');
  let hls = null, vez = 0, ativo = false, aoCair = () => {}, espera = 0, chiadoLigado = true;
  const nativoHls = !!a.canPlayType('application/vnd.apple.mpegurl');
  const ehHls = u => /\.m3u8(\?|$)/i.test(u);
  let carregaHls = null;
  const pedirHls = () => carregaHls ||= new Promise((ok, falha) => { const s = document.createElement('script'); s.src = 'assets/hls.min.js'; s.onload = ok; s.onerror = falha; document.head.append(s); });

  function largar() {
    clearTimeout(espera); ativo = false;
    if (hls) { hls.destroy(); hls = null; }
    a.pause(); if (a.getAttribute('src')) { a.removeAttribute('src'); a.load(); }
  }
  function tentar(url, comHls, minha) {
    return new Promise((ok, falha) => {
      const sair = (f, v) => { clearTimeout(p); a.removeEventListener('playing', bom); a.removeEventListener('error', mau); f(v); };
      const bom = () => sair(ok), mau = () => sair(falha, new Error('sem sinal'));
      const p = setTimeout(mau, 14000);
      a.addEventListener('playing', bom); a.addEventListener('error', mau);
      if (comHls && !nativoHls) pedirHls().then(() => {
        if (minha !== vez) return mau();
        hls = new Hls(); hls.on(Hls.Events.ERROR, (_e, x) => { if (x.fatal) mau(); }); hls.loadSource(url); hls.attachMedia(a); a.play().catch(() => {});
      }, mau);
      else { a.src = url; a.play().catch(e => { if (e.name === 'NotAllowedError') sair(falha, e); }); }
    });
  }
  async function tocar(e) {
    const minha = ++vez; largar();
    // O endereço é entregue ao tocador a cada partida, dentro do próprio toque na tela: o iPhone exige
    for (const url of new Set([e.url, e.original])) {
      if (!/^https:/.test(url || '')) continue;
      try { await tentar(url, e.hls || ehHls(url), minha); if (minha !== vez) throw new Error('trocada'); ativo = true; return; }
      catch (x) { if (minha !== vez) throw new Error('trocada'); largar(); if (x.name === 'NotAllowedError') throw x; }
    }
    throw new Error('sem sinal');
  }
  const caiu = () => { clearTimeout(espera); if (ativo) { ativo = false; aoCair(); } };
  a.addEventListener('ended', caiu); a.addEventListener('error', caiu);
  a.addEventListener('waiting', () => { clearTimeout(espera); espera = setTimeout(caiu, 15000); });
  a.addEventListener('playing', () => clearTimeout(espera));

  /* Chiado: só existe enquanto a agulha se move */
  let ctx, ganho, dorme;
  function chiar(n) {
    if (!chiadoLigado) n = 0;
    if (!ctx) {
      if (!n) return;
      const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
      ctx = new C(); const q = ctx.sampleRate * 2, buf = ctx.createBuffer(1, q, ctx.sampleRate), d = buf.getChannelData(0); let b = 0;
      for (let i = 0; i < q; i++) { b = .86 * b + .3 * (Math.random() * 2 - 1); d[i] = b + (Math.random() < .00012 ? (Math.random() * 2 - 1) * 2.4 : 0); }
      const f = ctx.createBufferSource(); f.buffer = buf; f.loop = true; const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1500; bp.Q.value = .45;
      ganho = ctx.createGain(); ganho.gain.value = 0; f.connect(bp); bp.connect(ganho); ganho.connect(ctx.destination); f.start();
    }
    clearTimeout(dorme);
    if (n) ctx.resume?.().catch?.(() => {}); else dorme = setTimeout(() => ctx.suspend?.().catch?.(() => {}), 600);
    ganho.gain.cancelScheduledValues(ctx.currentTime); ganho.gain.setTargetAtTime(n * .09, ctx.currentTime, n ? .04 : .1);
  }
  return {
    tocar, chiar, parar() { vez++; chiar(0); largar(); }, chiado(s) { chiadoLigado = s; if (!s) chiar(0); },
    calar(s) { a.muted = s; }, get tocando() { return ativo; }, aoCair(f) { aoCair = f; }, elemento: a,
  };
})();
