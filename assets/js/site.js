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
    // A lista aparece aos poucos: 12 julgados por vez, com um botão para ver os seguintes
    var PASSO = 12, limite = /^#julgado-/.test(location.hash) ? Infinity : PASSO;
    var mais = document.createElement("p");
    mais.className = "mais-julgados";
    var botaoMais = document.createElement("button");
    botaoMais.type = "button";
    botaoMais.className = "btn btn-linha";
    mais.appendChild(botaoMais);
    lista.insertAdjacentElement("afterend", mais);
    botaoMais.addEventListener("click", function () {
      var antes = limite;
      limite += PASSO;
      aplicar();
      var proximo = cartoes.filter(function (c) { return !c.hidden; })[antes];
      if (proximo) { var a = proximo.querySelector("a"); if (a) a.focus({ preventScroll: true }); }
    });
    var semAcento = function (s) { return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase(); };

    function aplicar() {
      var visiveis = 0;
      cartoes.forEach(function (c) {
        var ok = (estado.tribunal === "todos" || c.dataset.tribunal === estado.tribunal) &&
                 (estado.materia === "todas" || c.dataset.materia === estado.materia) &&
                 (!estado.texto || semAcento(c.textContent).indexOf(estado.texto) !== -1);
        if (ok) visiveis++;
        c.hidden = !ok || visiveis > limite;
        if (!c.hidden) c.classList.add("visivel");
      });
      var total = visiveis === 1 ? "1 julgado" : visiveis + " julgados";
      if (contagem) contagem.textContent = visiveis > limite ? "Mostrando " + limite + " de " + total : total;
      mais.hidden = visiveis <= limite;
      botaoMais.textContent = "Mostrar mais " + Math.min(PASSO, visiveis - limite) + " (restam " + (visiveis - limite) + ")";
      if (vazio) vazio.hidden = visiveis !== 0;
    }

    document.querySelectorAll("[data-filtro]").forEach(function (botao) {
      botao.addEventListener("click", function () {
        var grupo = botao.dataset.filtro;
        estado[grupo] = botao.dataset.valor;
        limite = PASSO;
        document.querySelectorAll('[data-filtro="' + grupo + '"]').forEach(function (b) {
          b.setAttribute("aria-pressed", b === botao ? "true" : "false");
        });
        aplicar();
      });
    });
    if (busca) busca.addEventListener("input", function () { estado.texto = semAcento(busca.value.trim()); limite = PASSO; aplicar(); });
    aplicar();
  }

  // Compartilhar julgados, precedentes e novidades por WhatsApp, e-mail, Facebook, Instagram, X e Threads.
  // A mensagem leva a autoria e o link da fonte original e, ao fim, a identificação deste site.
  (function () {
    var texto = function (el) { return el ? el.textContent.replace(/\s+/g, " ").trim() : ""; };
    var semPonto = function (s) { return s.replace(/[.\s]+$/, ""); };
    var corta = function (s, n) {
      if (n <= 0) return "";
      if (s.length <= n) return s;
      var c = s.slice(0, n), fim = c.lastIndexOf(" ");
      return (fim > n * 0.6 ? c.slice(0, fim) : c).replace(/[\s,;:.]+$/, "") + "…";
    };
    var ancora = function (s) {
      return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
        .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60).replace(/-+$/, "");
    };

    var roteiro = document.currentScript && document.currentScript.src;
    var RAIZ = roteiro ? new URL("../../", roteiro).href : location.origin + "/";
    var NOME = texto(document.querySelector(".rodape .marca-site span")) || texto(document.querySelector(".marca-site span"));
    var RAMO = semPonto(texto(document.querySelector(".rodape .rodape-nota")));
    var naJur = !!document.querySelector("[data-lista-jur]");
    var usados = {};

    var ICONES = {
      whatsapp: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20l1.3-3.9A8 8 0 1 1 8.2 19z"/><path d="M9.3 8.6c-.4 3 2.3 5.9 5.3 6l1-1.5-1.8-1-1 .7c-.8-.4-1.5-1.1-1.9-1.9l.7-1-1-1.8z"/></svg>',
      email: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5.5" width="18" height="13" rx="2"/><path d="M3.5 7.5l8.5 6 8.5-6"/></svg>',
      facebook: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 21v-8h2.6l.4-3H14V8.4c0-.9.4-1.4 1.5-1.4H17V4.2c-.5-.1-1.3-.2-2.2-.2C12.5 4 11 5.4 11 7.9V10H8.5v3H11v8"/></svg>',
      instagram: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="3.9"/><circle cx="17.1" cy="6.9" r=".6" fill="currentColor"/></svg>',
      x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.5 4.5l15 15M19.5 4.5l-15 15"/></svg>',
      threads: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3.3"/><path d="M15.3 8.7v4.6a2.3 2.3 0 0 0 4.6 0V12a7.9 7.9 0 1 0-3.2 6.3"/></svg>'
    };

    function identificar(el, prefixo, chave) {
      var id = prefixo + "-" + ancora(chave);
      if (usados[id]) return "";
      usados[id] = true;
      if (!el.id) el.id = id;
      return el.id;
    }

    // linhas: [{ t: texto, forte: título, resumo: pode ser encurtado }]; "" separa parágrafos
    function montar(linhas, limite, zap, quebra) {
      return linhas.map(function (l) {
        if (typeof l === "string") return l;
        var t = l.resumo ? corta(l.t, limite) : l.t;
        return l.forte && zap && t ? "*" + t + "*" : t;
      }).filter(function (l, i, a) { return l !== "" || (i > 0 && a[i - 1] !== ""); }).join(quebra);
    }

    // Aviso breve ao pé da tela (texto copiado para colar na rede social)
    var aviso;
    function avisar(mensagem) {
      if (!aviso) {
        aviso = document.createElement("p");
        aviso.className = "partilha-aviso";
        aviso.setAttribute("role", "status");
        document.body.appendChild(aviso);
      }
      aviso.textContent = mensagem;
      aviso.classList.add("visivel");
      clearTimeout(aviso.relogio);
      aviso.relogio = setTimeout(function () { aviso.classList.remove("visivel"); }, 6000);
    }
    function copiar(conteudo, rede) {
      var certo = function () { avisar("Texto copiado. Cole na sua publicação no " + rede + "."); };
      var antigo = function () {
        var campo = document.createElement("textarea");
        campo.value = conteudo;
        campo.setAttribute("readonly", "");
        campo.style.cssText = "position:fixed;top:0;left:0;opacity:0";
        document.body.appendChild(campo);
        campo.select();
        try { if (document.execCommand("copy")) certo(); } catch (e) { /* sem cópia: o link continua valendo */ }
        campo.remove();
      };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(conteudo).then(certo, antigo);
      else antigo();
    }

    function barra(item) {
      var assinatura = "Compartilhado a partir do site de " + NOME + (RAMO ? " (" + RAMO + ")" : "") + ".";
      var linhas = item.linhas.concat(["", "—", assinatura, "Veja no site: " + item.link]);
      var limites = [600, 400, 250, 120, 0], zap = "", correio = "", i;
      for (i = 0; i < limites.length; i++) {
        zap = "https://wa.me/?text=" + encodeURIComponent(montar(linhas, limites[i], true, "\n"));
        if (zap.length <= 3500) break;
      }
      for (i = 0; i < limites.length; i++) {
        correio = "mailto:?subject=" + encodeURIComponent(item.assunto) + "&body=" + encodeURIComponent(montar(linhas, limites[i], false, "\r\n"));
        if (correio.length <= 1900) break;
      }
      // X: 280 caracteres, e cada link conta 23. Threads: 500 caracteres.
      var fonteX = "\n" + item.rotuloFonte + ": ", viaX = "\nVia site de " + NOME + ":";
      var textoX = corta(item.curto, 280 - 2 * 23 - fonteX.length - viaX.length - 4) + fonteX + item.fonte + viaX;
      var xis = "https://x.com/intent/tweet?text=" + encodeURIComponent(textoX) + "&url=" + encodeURIComponent(item.link);
      var fimThreads = "\n" + item.rotuloFonte + ": " + item.fonte + "\n\n" + assinatura;
      var threads = "https://www.threads.com/intent/post?text=" +
        encodeURIComponent(corta(item.curto, 500 - fimThreads.length - item.link.length - 6) + fimThreads) + "&url=" + encodeURIComponent(item.link);
      var face = "https://www.facebook.com/sharer/sharer.php?u=" + encodeURIComponent(item.link);
      var inteiro = montar(linhas, 600, false, "\n");

      var caixa = document.createElement("p");
      caixa.className = "partilha";
      var rotulo = document.createElement("span");
      rotulo.className = "partilha-rotulo";
      rotulo.textContent = "Compartilhar";
      caixa.appendChild(rotulo);
      // [chave, nome, endereço, abre em nova aba, copia o texto para colar]
      [["whatsapp", "WhatsApp", zap, true, false], ["email", "e-mail", correio, false, false],
       ["facebook", "Facebook", face, true, true], ["instagram", "Instagram", "https://www.instagram.com/", true, true],
       ["x", "X", xis, true, false], ["threads", "Threads", threads, true, false]].forEach(function (b) {
        var a = document.createElement("a");
        a.className = "partilha-botao " + b[0];
        a.href = b[2];
        if (b[3]) { a.target = "_blank"; a.rel = "noopener"; }
        a.innerHTML = ICONES[b[0]];
        a.title = (b[0] === "email" ? "Enviar por " : "Compartilhar no ") + b[1] + (b[4] ? " (o texto é copiado para você colar)" : "");
        a.setAttribute("aria-label", a.title + ": " + item.titulo);
        a.addEventListener("click", function () {
          if (b[4]) copiar(inteiro, b[1]);
          // medição de visitas, quando ligada: registra por qual rede o item foi compartilhado
          if (window.goatcounter && window.goatcounter.count) window.goatcounter.count({ path: "compartilhar-" + b[0], title: item.titulo, event: true });
        });
        caixa.appendChild(a);
      });
      return caixa;
    }

    // Julgados (página inicial e página de jurisprudência)
    document.querySelectorAll(".cartao-jur").forEach(function (c) {
      var fonte = c.querySelector(".jur-fonte");
      if (!fonte) return;
      var tribunal = c.dataset.tribunal || texto(c.querySelector(".etiqueta"));
      var numero = texto(c.querySelector(".jur-numero"));
      var propria = c.querySelector("h3 a[href]");
      var tema = texto(c.querySelector("h3")) || texto(document.querySelector("h1"));
      var id = ancora(numero) ? "julgado-" + ancora(numero) : "";
      if (naJur) id = identificar(c, "julgado", numero);
      // cada julgado tem página própria; sem ela, o link aponta para o item dentro da lista
      var endereco = propria ? propria.href : c.classList.contains("julgado") ? location.href.split("#")[0] : RAIZ + "jurisprudencia/" + (id ? "#" + id : "");
      var rotulo = [tribunal, numero].filter(Boolean).join(" — ");
      c.appendChild(barra({
        titulo: rotulo,
        assunto: rotulo + (tema ? ": " + semPonto(tema) : ""),
        curto: rotulo + (tema ? ": " + semPonto(tema) : ""), fonte: fonte.href, rotuloFonte: "Fonte oficial",
        link: endereco,
        linhas: [{ t: tema, forte: true }, rotulo, texto(c.querySelector(".jur-ficha")), "",
          { t: texto(c.querySelector(".jur-resumo")), resumo: true }, "", "Fonte oficial: " + fonte.href]
      }));
    });

    // Precedentes de referência
    document.querySelectorAll(".precedentes .tema-bloco").forEach(function (bloco) {
      var tribunal = texto(bloco.querySelector(".etiqueta"));
      bloco.querySelectorAll(".norma").forEach(function (n) {
        var fonte = n.querySelector("a[href]");
        if (!fonte) return;
        var numero = texto(n.querySelector("b"));
        var quando = texto(n.querySelector(".quando"));
        var descricao = n.querySelector("span");
        var tema = texto(descricao);
        if (quando && tema.slice(-quando.length) === quando) tema = tema.slice(0, -quando.length).trim();
        var id = identificar(n, "precedente", tribunal + " " + numero);
        var rotulo = [tribunal, numero].filter(Boolean).join(" — ");
        n.appendChild(barra({
          titulo: rotulo,
          assunto: rotulo + (tema ? ": " + semPonto(tema) : ""),
          curto: rotulo + (tema ? ": " + semPonto(tema) : ""), fonte: fonte.href, rotuloFonte: "Fonte oficial",
          link: RAIZ + "jurisprudencia/" + (id ? "#" + id : "#precedentes"),
          linhas: [{ t: rotulo, forte: true }, tema, quando, "", "Fonte oficial: " + fonte.href]
        }));
      });
    });

    // Novidades (página inicial, arquivo e página própria de cada uma)
    document.querySelectorAll(".nova").forEach(function (n) {
      var propria = n.querySelector("h3 a[href]");
      var original = n.querySelector(".nova-fonte") || propria;
      var titulo = texto(propria) || texto(document.querySelector("h1"));
      if (!original || !titulo) return;
      var meta = n.querySelector(".meta");
      var veiculo = texto(meta && meta.querySelector("b"));
      var data = meta ? texto(meta).slice(veiculo.length).trim() : "";
      var comentario = texto(n.querySelector("div > p"));
      var id = n.classList.contains("nova-inteira") ? "" : identificar(n, "novidade", titulo);
      // cada novidade tem página própria; sem ela, o link aponta para o item dentro da lista
      var endereco = propria && propria !== original ? propria.href
        : n.classList.contains("nova-inteira") ? location.href.split("#")[0] : RAIZ + (id ? "#" + id : "#novidades");
      var autoria = [veiculo ? "Fonte: " + veiculo : "", data].filter(Boolean).join(", ");
      n.querySelector("div").appendChild(barra({
        titulo: titulo,
        assunto: titulo + (veiculo ? " (" + veiculo + ")" : ""),
        curto: titulo + (veiculo ? " (" + veiculo + ")" : ""), fonte: original.href, rotuloFonte: "Publicação original",
        link: endereco,
        linhas: [{ t: titulo, forte: true }, autoria ? autoria + "." : "", "Publicação original: " + original.href, "",
          comentario ? { t: "Comentário de " + NOME + ": " + comentario, resumo: true } : ""]
      }));
    });

    // Quem chega por um link compartilhado é levado ao item, que fica em destaque por instantes
    function irAoItem() {
      var id = decodeURIComponent(location.hash.slice(1));
      if (!/^(julgado|precedente|novidade)-/.test(id)) return;
      var alvo = document.getElementById(id);
      if (!alvo) return;
      alvo.hidden = false;
      alvo.classList.add("visivel", "destaque");
      // repete depois que as fontes e as imagens assentam, porque a altura da página muda
      var levar = function () { alvo.scrollIntoView({ block: "start", behavior: "instant" }); };
      levar();
      if (document.readyState !== "complete") window.addEventListener("load", levar, { once: true });
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(levar);
      setTimeout(function () { alvo.classList.remove("destaque"); }, 5000);
    }
    irAoItem();
    window.addEventListener("hashchange", irAoItem);
  })();
})();
