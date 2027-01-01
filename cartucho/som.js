/* Som no iPhone e no iPad. Lá o som só começa dentro de um toque, e a chave de silêncio do aparelho cala os jogos.
   Este roteiro entra antes do emulador: guarda cada saída de som que o jogo cria e a acorda a cada toque, tecla ou clique;
   e pede ao aparelho que trate o som como o de um tocador, que não obedece à chave de silêncio. */
(function () {
  'use strict';
  var saidas = [];
  ['AudioContext', 'webkitAudioContext'].forEach(function (nome) {
    var C = window[nome]; if (!C || C.cartucho) return;
    var N = function (opc) { var c = arguments.length ? new C(opc) : new C(); saidas.push(c); return c; };
    N.prototype = C.prototype; N.cartucho = true;
    try { Object.setPrototypeOf(N, C); window[nome] = N; } catch (e) { /* segue com a original */ }
  });
  function acordar() { for (var i = 0; i < saidas.length; i++) { var s = saidas[i]; if (s.state === 'suspended' || s.state === 'interrupted') { try { var p = s.resume(); if (p && p.catch) p.catch(function () {}); } catch (e) { /* tenta no toque seguinte */ } } } }
  ['touchend', 'pointerup', 'mouseup', 'click', 'keydown'].forEach(function (t) { window.addEventListener(t, acordar, true); });
  document.addEventListener('visibilitychange', function () { if (!document.hidden) acordar(); });
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { /* aparelho sem esse ajuste */ }
  window.cartuchoSom = { acordar: acordar, estados: function () { return saidas.map(function (s) { return s.state; }); } };
})();
