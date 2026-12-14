(function () {
  "use strict";

  // Barra de navegação: fica sólida depois de rolar (ou sempre, nas páginas internas)
  var nav = document.querySelector(".nav");
  if (nav && !nav.hasAttribute("data-fixa")) {
    var marcar = function () { nav.classList.toggle("solida", window.scrollY > 40); };
    marcar();
    window.addEventListener("scroll", marcar, { passive: true });
  }

  // Menu do celular
  var menu = document.getElementById("menu");
  var abrir = document.querySelector("[data-abre-menu]");
  var fechar = document.querySelector("[data-fecha-menu]");
  function alternar(aberto) {
    if (!menu) return;
    menu.classList.toggle("aberto", aberto);
    document.body.style.overflow = aberto ? "hidden" : "";
    if (abrir) abrir.setAttribute("aria-expanded", aberto ? "true" : "false");
    if (aberto && fechar) fechar.focus();
    if (!aberto && abrir) abrir.focus();
  }
  if (abrir) abrir.addEventListener("click", function () { alternar(true); });
  if (fechar) fechar.addEventListener("click", function () { alternar(false); });
  if (menu) {
    menu.addEventListener("click", function (e) { if (e.target.closest("a")) alternar(false); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && menu.classList.contains("aberto")) alternar(false); });
  }

  // Entrada suave dos blocos ao rolar
  var alvos = document.querySelectorAll("[data-surge]");
  if ("IntersectionObserver" in window && alvos.length) {
    var obs = new IntersectionObserver(function (entradas) {
      entradas.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add("visivel"); obs.unobserve(en.target); }
      });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
    alvos.forEach(function (el) { obs.observe(el); });
  } else {
    alvos.forEach(function (el) { el.classList.add("visivel"); });
  }

  // Filtros da página de jurisprudência
  var lista = document.querySelector("[data-lista-jur]");
  if (lista) {
    var cartoes = Array.prototype.slice.call(lista.querySelectorAll(".cartao-jur"));
    var contagem = document.querySelector("[data-contagem]");
    var vazio = document.querySelector("[data-vazio]");
    var busca = document.querySelector("[data-busca]");
    var estado = { tribunal: "todos", materia: "todas", texto: "" };
    var semAcento = function (s) { return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase(); };

    function aplicar() {
      var visiveis = 0;
      cartoes.forEach(function (c) {
        var ok = (estado.tribunal === "todos" || c.dataset.tribunal === estado.tribunal) &&
                 (estado.materia === "todas" || c.dataset.materia === estado.materia) &&
                 (!estado.texto || semAcento(c.textContent).indexOf(estado.texto) !== -1);
        c.hidden = !ok;
        if (ok) visiveis++;
      });
      if (contagem) contagem.textContent = visiveis === 1 ? "1 julgado" : visiveis + " julgados";
      if (vazio) vazio.hidden = visiveis !== 0;
    }

    document.querySelectorAll("[data-filtro]").forEach(function (botao) {
      botao.addEventListener("click", function () {
        var grupo = botao.dataset.filtro;
        estado[grupo] = botao.dataset.valor;
        document.querySelectorAll('[data-filtro="' + grupo + '"]').forEach(function (b) {
          b.setAttribute("aria-pressed", b === botao ? "true" : "false");
        });
        aplicar();
      });
    });
    if (busca) busca.addEventListener("input", function () { estado.texto = semAcento(busca.value.trim()); aplicar(); });
    aplicar();
  }
})();
