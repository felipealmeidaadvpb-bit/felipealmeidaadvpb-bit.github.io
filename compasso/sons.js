// Ruídos do mecanismo, feitos na hora: nada é gravado.
const Sons = (() => {
  let ctx = null, ligado = true, saida = null;
  function pronto() { if (!ligado) return null; try { ctx ||= new (window.AudioContext || window.webkitAudioContext)(); if (ctx.state === 'suspended') ctx.resume(); if (!saida) { saida = ctx.createGain(); saida.gain.value = 0.5; saida.connect(ctx.destination); } return ctx; } catch { return null; } }
  function ruido(seg) { const b = ctx.createBuffer(1, ctx.sampleRate * seg, ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; const s = ctx.createBufferSource(); s.buffer = b; return s; }
  function env(g, t, a, d, pico) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(pico, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
  function estalo(t, f = 900, pico = 0.5, d = 0.05) { const s = ruido(0.12), fl = ctx.createBiquadFilter(), g = ctx.createGain(); fl.type = 'bandpass'; fl.frequency.value = f; fl.Q.value = 2.5; env(g, t, 0.002, d, pico); s.connect(fl).connect(g).connect(saida); s.start(t); s.stop(t + 0.15); }
  function zumbido(t, seg, f0, f1, pico) { const o = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain(), fl = ctx.createBiquadFilter(); o.type = 'sawtooth'; o2.type = 'square'; o.frequency.setValueAtTime(f0, t); o.frequency.linearRampToValueAtTime(f1, t + seg); o2.frequency.setValueAtTime(f0 * 2.02, t); o2.frequency.linearRampToValueAtTime(f1 * 2.02, t + seg); fl.type = 'lowpass'; fl.frequency.value = 900; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(pico, t + 0.08); g.gain.setValueAtTime(pico, t + Math.max(0.1, seg - 0.1)); g.gain.linearRampToValueAtTime(0.0001, t + seg); o.connect(fl); o2.connect(fl); fl.connect(g).connect(saida); o.start(t); o2.start(t); o.stop(t + seg + 0.02); o2.stop(t + seg + 0.02); }
  const tipos = {
    bandeja(t) { zumbido(t, 0.75, 70, 96, 0.05); estalo(t, 500, 0.35); estalo(t + 0.78, 320, 0.6, 0.08); },
    motor(t, seg = 1) { zumbido(t, Math.max(0.3, seg), 54, 62, 0.045); },
    pouso(t) { estalo(t, 220, 0.45, 0.09); },
    braco(t) { estalo(t, 1500, 0.18, 0.03); zumbido(t, 0.5, 120, 128, 0.02); },
    agulha(t) { estalo(t, 140, 0.7, 0.12); for (let i = 0; i < 14; i++) estalo(t + 0.08 + Math.random() * 1.1, 2500 + Math.random() * 3500, 0.05 + Math.random() * 0.09, 0.012); },
    tecla(t) { estalo(t, 1900, 0.25, 0.02); },
  };
  return {
    tocar(nome, arg) { const c = pronto(); if (!c || !tipos[nome]) return; try { tipos[nome](c.currentTime + 0.01, arg); } catch {} },
    ligar(v) { ligado = v; }, get ligado() { return ligado; },
  };
})();
