/* Gerador do site: transforma o conteúdo (perfil, julgados, textos, legislação, novidades)
   nas páginas HTML públicas. Roda no navegador, dentro da área restrita.
   Uso: Gerador.gerar(dados, opcoes) devolve { paginas: { "caminho/index.html": "<html…>" }, arquivos: { "sitemap.xml": "…" }, resumo }.
   Todo texto vindo do conteúdo passa por E() antes de entrar no HTML. */
(function (global) {
"use strict";

const ENDERECO_PADRAO = "https://felipealmeidaadvpb-bit.github.io/";
/* Perfil do Instagram usado enquanto o campo não for preenchido na área restrita (deixado em branco lá, o link some). */
const INSTAGRAM_PADRAO = "feliperangeldealmeida";
const MESES = ["jan.", "fev.", "mar.", "abr.", "maio", "jun.", "jul.", "ago.", "set.", "out.", "nov.", "dez."];
const MATERIAS = {
  "concessoes-ppp": "Concessões e PPPs",
  "saneamento": "Saneamento básico",
  "licitacoes-contratos": "Licitações e contratos",
  "estatais": "Empresas estatais",
  "controle-externo": "Controle externo",
};
const TRIBUNAIS = { "STF": "Supremo Tribunal Federal", "STJ": "Superior Tribunal de Justiça", "TCU": "Tribunal de Contas da União" };

const ICONES = {
  "parceria": "<circle cx=\"9\" cy=\"12\" r=\"5.5\"/><circle cx=\"15\" cy=\"12\" r=\"5.5\"/>",
  "gota": "<path d=\"M12 3c3.6 4.3 6 7.4 6 10.5a6 6 0 0 1-12 0C6 10.4 8.4 7.3 12 3z\"/><path d=\"M9.3 14.2a2.8 2.8 0 0 0 2.7 2.6\"/>",
  "documento": "<path d=\"M7 3h7l4 4v14H7z\"/><path d=\"M14 3v4h4M10 12h5M10 16h5\"/>",
  "prancheta": "<path d=\"M9 4h6v3H9z\"/><path d=\"M9 5.5H6.5a1 1 0 0 0-1 1V20a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1V6.5a1 1 0 0 0-1-1H15\"/><path d=\"M9 14.5l2 2 4-4.5\"/>",
  "balanca": "<path d=\"M12 4v16M7.5 20h9M5.5 7.5h13\"/><path d=\"M5.5 7.5L3 14a2.7 2.7 0 0 0 5 0zM18.5 7.5L16 14a2.7 2.7 0 0 0 5 0z\"/>",
  "pena": "<path d=\"M12 2.5l5.5 9.5L12 21.5 6.5 12z\"/><path d=\"M12 21.5V12\"/><circle cx=\"12\" cy=\"11\" r=\"1.3\"/>",
  "escudo": "<path d=\"M12 3l7 3v5c0 4.6-3 8.3-7 10-4-1.7-7-5.4-7-10V6z\"/><path d=\"M9 12l2 2 4-4.5\"/>",
  "instituicao": "<path d=\"M4 9.5l8-5 8 5M5.5 9.5V18M9.8 9.5V18M14.2 9.5V18M18.5 9.5V18M3.5 20h17\"/>",
  "formacao": "<path d=\"M3 9.5l9-4 9 4-9 4z\"/><path d=\"M7 11.5V16c2.8 2 7.2 2 10 0v-4.5M21 9.5V14\"/>",
  "seta": "<path d=\"M7 17L17 7M9 7h8v8\"/>",
  "direita": "<path d=\"M5 12h14M13 6l6 6-6 6\"/>",
  "menu": "<path d=\"M4 7h16M4 12h16M4 17h16\"/>",
  "fechar": "<path d=\"M6 6l12 12M18 6L6 18\"/>",
  "carta": "<rect x=\"3\" y=\"5\" width=\"18\" height=\"14\" rx=\"2\"/><path d=\"M3.5 7l8.5 6.5L20.5 7\"/>",
  "livro": "<path d=\"M5 4.5h10a3 3 0 0 1 3 3V20H8a3 3 0 0 1-3-3z\"/><path d=\"M5 17a3 3 0 0 1 3-3h10\"/>",
  "moeda": "<circle cx=\"12\" cy=\"12\" r=\"8.5\"/><path d=\"M14.5 9.3c-.5-1-1.4-1.5-2.6-1.5-1.5 0-2.6.8-2.6 2 0 2.9 5.4 1.5 5.4 4.4 0 1.2-1.1 2-2.7 2-1.3 0-2.3-.6-2.8-1.6M12 6v1.8M12 16.2V18\"/>",
  "lupa": "<circle cx=\"11\" cy=\"11\" r=\"6.5\"/><path d=\"M16 16l4.5 4.5\"/>",
  "folha": "<path d=\"M5 19c0-8 5-13 14-14 0 9-5 14-13 14\"/><path d=\"M5 19c2.5-4.5 6-7.5 10-9.5\"/>",
  "instagram": "<rect x=\"3.5\" y=\"3.5\" width=\"17\" height=\"17\" rx=\"5\"/><circle cx=\"12\" cy=\"12\" r=\"3.9\"/><path d=\"M17.1 6.9h.01\"/>",
  "mapa": "<path d=\"M9 4L3.5 6v14L9 18l6 2 5.5-2V4L15 6z\"/><path d=\"M9 4v14M15 6v14\"/>",
};

/* Sinal das seções: trecho de tubo com um registro (o mesmo símbolo da planta da capa). */
const SINAL = "<svg class=\"sinal\" viewBox=\"0 0 68 12\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.5\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M0 6h24M44 6h24\"/><path d=\"M26 1l16 10V1L26 11z\"/></svg>";

const MARCA = "<svg viewBox=\"0 0 40 40\" fill=\"none\" aria-hidden=\"true\"><circle cx=\"20\" cy=\"20\" r=\"18.5\" stroke=\"#D9B569\" stroke-width=\"1.2\"/><path d=\"M6 20h7M27 20h7\" stroke=\"#A9CDCD\" stroke-width=\"1.4\"/><path d=\"M13 13l14 14V13L13 27z\" stroke=\"#D9B569\" stroke-width=\"1.6\" stroke-linejoin=\"round\"/></svg>";

const PLANTA = "<svg viewBox=\"0 30 760 530\" role=\"img\" aria-labelledby=\"planta-titulo\">\n<title id=\"planta-titulo\">Planta esquemática de um sistema de saneamento: captação no rio, tratamento da água, reservação, rede de distribuição e esgotamento sanitário.</title>\n<defs>\n<linearGradient id=\"some-a\" gradientUnits=\"userSpaceOnUse\" x1=\"0\" y1=\"492\" x2=\"0\" y2=\"558\"><stop offset=\"0\" stop-color=\"#F2FAF9\"/><stop offset=\"1\" stop-color=\"#F2FAF9\" stop-opacity=\"0\"/></linearGradient>\n<linearGradient id=\"some-b\" gradientUnits=\"userSpaceOnUse\" x1=\"0\" y1=\"458\" x2=\"0\" y2=\"530\"><stop offset=\"0\" stop-color=\"#CFE5E3\"/><stop offset=\"1\" stop-color=\"#CFE5E3\" stop-opacity=\"0\"/></linearGradient>\n</defs>\n<path class=\"surge curva\" style=\"--a:.3s\" d=\"M340 190C338 154 368 140 396 143S444 160 442 192S416 228 388 226S342 222 340 190Z\"/>\n<path class=\"surge curva\" style=\"--a:.5s\" d=\"M300 196C296 136 352 104 404 110S484 146 480 200S440 262 384 260S304 252 300 196Z\"/>\n<path class=\"surge\" style=\"--a:.9s\" stroke=\"url(#some-a)\" stroke-width=\"2.2\" stroke-dasharray=\"5 5\" d=\"M113.01 492V558\"/>\n<path class=\"traco latao\" pathLength=\"1\" style=\"--d:.4s;--a:.5s\" d=\"M107 480h12v12h-12z\"/>\n<path class=\"traco tubo\" pathLength=\"1\" style=\"--d:.7s;--a:.7s\" d=\"M113 480V404L172 345H206\"/>\n<text class=\"surge rotulo\" style=\"--a:.9s\" x=\"127\" y=\"452\" aria-hidden=\"true\">Captação</text>\n<path class=\"traco\" pathLength=\"1\" style=\"--d:.6s;--a:1.2s\" d=\"M206 318h80v50h-80z\"/>\n<path class=\"traco\" pathLength=\"1\" style=\"--d:.4s;--a:1.5s\" d=\"M206 343H286M226 343V368M246 343V368M266 343V368\"/>\n<text class=\"surge rotulo\" style=\"--a:1.6s\" x=\"206\" y=\"394\" aria-hidden=\"true\">Tratamento</text>\n<path class=\"traco tubo\" pathLength=\"1\" style=\"--d:.6s;--a:1.6s\" d=\"M286 335H330L392 273V214\"/>\n<path class=\"traco\" pathLength=\"1\" style=\"--d:.6s;--a:2s\" d=\"M364 186a28 28 0 1 0 56 0a28 28 0 1 0-56 0\"/>\n<path class=\"traco latao\" pathLength=\"1\" style=\"--d:.5s;--a:2.15s\" d=\"M373 186a19 19 0 1 0 38 0a19 19 0 1 0-38 0\"/>\n<circle class=\"surge ponto-latao\" style=\"--a:2.5s\" cx=\"392\" cy=\"186\" r=\"2.8\"/>\n<text class=\"surge rotulo\" style=\"--a:2.4s\" x=\"350\" y=\"96\" aria-hidden=\"true\">Reservação</text>\n<path class=\"traco tubo\" pathLength=\"1\" style=\"--d:.45s;--a:2.3s\" d=\"M420 186H472L495.6 209.6\"/>\n<path class=\"surge latao\" style=\"--a:2.7s\" d=\"M451 180L465 192V180L451 192Z\"/>\n<g transform=\"rotate(-7 620 240)\">\n<path class=\"traco rua\" pathLength=\"1\" style=\"--i:0\" d=\"M500 112V400\"/>\n<path class=\"traco rua\" pathLength=\"1\" style=\"--i:1\" d=\"M500 206H752\"/>\n<path class=\"traco rua\" pathLength=\"1\" style=\"--i:2\" d=\"M548 64V400\"/>\n<path class=\"traco rua\" pathLength=\"1\" style=\"--i:3\" d=\"M500 160H752\"/>\n<path class=\"traco rua\" pathLength=\"1\" style=\"--i:4\" d=\"M604 64V400\"/>\n<path class=\"traco rua\" pathLength=\"1\" style=\"--i:5\" d=\"M500 258H752\"/>\n<path class=\"traco rua\" pathLength=\"1\" style=\"--i:6\" d=\"M646 64V112M646 160V400\"/>\n<path class=\"traco rua\" pathLength=\"1\" style=\"--i:7\" d=\"M500 112H752\"/>\n<path class=\"traco rua\" pathLength=\"1\" style=\"--i:8\" d=\"M702 64V400\"/>\n<path class=\"traco rua\" pathLength=\"1\" style=\"--i:9\" d=\"M548 306H752\"/>\n<path class=\"traco rua\" pathLength=\"1\" style=\"--i:10\" d=\"M752 112V352\"/>\n<path class=\"traco rua\" pathLength=\"1\" style=\"--i:11\" d=\"M548 64H702\"/>\n<path class=\"traco rua\" pathLength=\"1\" style=\"--i:12\" d=\"M500 352H752\"/>\n<path class=\"traco rua\" pathLength=\"1\" style=\"--i:13\" d=\"M500 400H702\"/>\n<path class=\"traco rua\" pathLength=\"1\" style=\"--i:14\" d=\"M500 400L702 258\"/>\n<path class=\"traco tubo\" pathLength=\"1\" style=\"--d:1.2s;--a:2.7s\" d=\"M500 194.5V206H702V352H548V206\"/>\n<g class=\"surge\" style=\"--a:3.5s\">\n<circle class=\"ponto\" cx=\"548\" cy=\"206\" r=\"2.6\"/><circle class=\"ponto\" cx=\"604\" cy=\"206\" r=\"2.6\"/><circle class=\"ponto\" cx=\"646\" cy=\"206\" r=\"2.6\"/><circle class=\"ponto\" cx=\"702\" cy=\"206\" r=\"2.6\"/><circle class=\"ponto\" cx=\"702\" cy=\"258\" r=\"2.6\"/><circle class=\"ponto\" cx=\"702\" cy=\"352\" r=\"2.6\"/><circle class=\"ponto\" cx=\"646\" cy=\"352\" r=\"2.6\"/><circle class=\"ponto\" cx=\"604\" cy=\"352\" r=\"2.6\"/><circle class=\"ponto\" cx=\"548\" cy=\"352\" r=\"2.6\"/><circle class=\"ponto\" cx=\"548\" cy=\"258\" r=\"2.6\"/><circle class=\"ponto\" cx=\"548\" cy=\"306\" r=\"2.6\"/>\n</g>\n<g class=\"surge\" style=\"--a:3.65s\"><path class=\"latao\" d=\"M568 200L582 212V200L568 212Z\"/><path class=\"latao\" d=\"M696 298L708 312H696L708 298Z\"/></g>\n<text class=\"surge rotulo\" style=\"--a:3.1s\" x=\"548\" y=\"48\" aria-hidden=\"true\">Distribuição</text>\n<g class=\"surge\" style=\"--a:3.8s\">\n<path class=\"tracejado\" d=\"M604 400V446H648\"/><circle cx=\"660\" cy=\"446\" r=\"12\"/><circle cx=\"690\" cy=\"446\" r=\"12\"/><path d=\"M672 446H678\"/>\n<path stroke=\"url(#some-b)\" stroke-dasharray=\"6 5\" d=\"M690.01 458V530\"/>\n<text class=\"rotulo\" x=\"592\" y=\"441\" text-anchor=\"end\" aria-hidden=\"true\">Esgoto</text>\n</g>\n<path class=\"fluxo\" pathLength=\"1\" style=\"--d:7s;--a:5.6s\" d=\"M500 194.5V206H702V352H548V206\"/>\n</g>\n<path class=\"fluxo\" pathLength=\"1\" style=\"--d:3.5s;--a:4.4s\" d=\"M113 480V404L172 345H206\"/>\n<path class=\"fluxo\" pathLength=\"1\" style=\"--d:3.5s;--a:5s\" d=\"M286 335H330L392 273V214\"/>\n<path class=\"fluxo\" pathLength=\"1\" style=\"--d:3.5s;--a:5.3s\" d=\"M420 186H472L495.6 209.6\"/>\n</svg>";

function E(valor) {
  return String(valor === null || valor === undefined ? "" : valor)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#x27;");
}
function tem(obj, chave) { return Object.prototype.hasOwnProperty.call(obj, chave); }
/* Como dict.get(chave, padrao): o padrão só vale quando a chave não existe. */
function pega(obj, chave, padrao) { return obj && tem(obj, chave) ? obj[chave] : padrao; }
function aparece(item) { return !!pega(item, "publicar", true); }

function dataBr(iso) {
  if (!iso) return "";
  const partes = String(iso).slice(0, 10).split("-");
  if (partes.length !== 3 || !partes.every(x => /^\s*[+-]?\d+\s*$/.test(x))) return iso;
  const [a, m, d] = partes.map(x => parseInt(x, 10));
  if (m < 1 || m > 12) return iso;
  return `${d} ${MESES[m - 1]} ${a}`;
}

const COM_ACENTO = "áàâãäéèêëíìîïóòôõöúùûüçÁÀÂÃÉÊÍÓÔÕÚÇ";
const SEM_ACENTO = "aaaaaeeeeiiiiooooouuuucAAAAEEIOOOUC";
function slug(texto) {
  let s = "";
  for (const letra of String(texto)) {
    const i = COM_ACENTO.indexOf(letra);
    s += i >= 0 ? SEM_ACENTO[i] : letra;
  }
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

function icone(nome) {
  const miolo = tem(ICONES, nome) ? ICONES[nome] : ICONES.documento;
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" ' +
    `stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${miolo}</svg>`;
}

function iconeTema(nome) {
  const n = String(nome).toLowerCase();
  const pares = [["saneamento", "gota"], ["concess", "parceria"], ["parceria", "parceria"], ["licita", "documento"],
    ["estata", "instituicao"], ["tarif", "moeda"], ["regula", "prancheta"], ["regional", "mapa"],
    ["ambient", "folha"], ["hídric", "folha"], ["controle", "lupa"], ["processo", "balanca"], ["constitui", "escudo"]];
  for (const [chave, ic] of pares) if (n.includes(chave)) return ic;
  return "livro";
}

/* Markdown mínimo: títulos (##, ###), listas, citações, negrito, itálico e links. */
function mdHtml(texto) {
  const inline = s => E(s)
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>')
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/\*([^*]+)\*/g, "<em>$1</em>");
  const saida = [];
  for (const bloco of String(texto || "").trim().split(/\n\s*\n/)) {
    const aparado = bloco.trim();
    if (!aparado) continue;
    const linhas = aparado.split(/\r\n|[\n\r\v\f\x1c-\x1e\x85\u2028\u2029]/);
    const p = linhas[0];
    if (p.startsWith("### ")) saida.push(`<h3>${inline(p.slice(4))}</h3>`);
    else if (p.startsWith("## ")) saida.push(`<h2>${inline(p.slice(3))}</h2>`);
    else if (linhas.every(l => /^(- |\* )/.test(l.trimStart())))
      saida.push("<ul>" + linhas.map(l => `<li>${inline(l.trimStart().slice(2))}</li>`).join("") + "</ul>");
    else if (linhas.every(l => /^\s*\d+[.)] /.test(l)))
      saida.push("<ol>" + linhas.map(l => `<li>${inline(l.replace(/^\s*\d+[.)] /, ""))}</li>`).join("") + "</ol>");
    else if (linhas.every(l => l.startsWith(">")))
      saida.push("<blockquote>" + inline(linhas.map(l => l.replace(/^[> ]+/, "")).join(" ")) + "</blockquote>");
    else saida.push("<p>" + inline(linhas.map(l => l.trim()).join(" ")) + "</p>");
  }
  return saida.join("\n");
}

/* Ordena do maior para o menor, mantendo a ordem original entre iguais. */
function decrescente(lista, chave) {
  return lista.slice().sort((a, b) => { const ka = chave(a), kb = chave(b); return ka < kb ? 1 : ka > kb ? -1 : 0; });
}

function gerar(dados, opcoes) {
  opcoes = opcoes || {};
  const ENDERECO = opcoes.endereco || ENDERECO_PADRAO;
  const HOJE = opcoes.hoje || new Date().toLocaleDateString("sv");
  const COM_RESTRITO = opcoes.restrito !== false;

  const PERFIL = dados.perfil || {};
  const JUR = decrescente((dados.jurisprudencia || []).filter(j => aparece(j) && j.url && j.resumo),
    j => j.data_julgamento || j.data_publicacao || "");
  const PUB = dados.publicacoes || { obras: [], textos: [] };
  const OBRAS = (PUB.obras || []).filter(aparece);
  const TEXTOS = (PUB.textos || []).filter(aparece);
  const LEG = (dados.legislacao || []).filter(t => t.normas && t.normas.length);
  const NOVAS = decrescente((dados.novidades || []).filter(aparece), n => pega(n, "data", ""));
  const PRECEDENTES = dados.precedentes || {};
  const PREC = (PRECEDENTES.itens || []).filter(p => aparece(p) && p.url);
  const CORPOS = dados.textos || {};

  const NOME = pega(PERFIL, "nome", "");
  const OAB = pega(PERFIL, "oab", "");
  const EMAIL = pega(PERFIL, "email", "");
  /* Só entram no HTML depois de conferidos: nome de usuário do Instagram e código da conta de medição (GoatCounter). */
  const INSTAGRAM_DITO = pega(PERFIL, "instagram", INSTAGRAM_PADRAO);
  const INSTAGRAM = /^[A-Za-z0-9._]{1,30}$/.test(INSTAGRAM_DITO) ? INSTAGRAM_DITO : "";
  const MEDICAO = /^[a-z0-9-]{1,60}$/.test(pega(PERFIL, "medicao", "")) ? PERFIL.medicao : "";

  /* Endereço da página própria de cada novidade: data e título, sem repetição. */
  const PASTA_NOVA = new Map();
  { const usadas = new Set();
    for (const n of NOVAS) {
      const base = slug(`${pega(n, "data", "")} ${pega(n, "titulo", "")}`).slice(0, 80).replace(/-+$/, "") || "novidade";
      let nome = base, i = 2;
      while (usadas.has(nome)) nome = `${base}-${i++}`;
      usadas.add(nome); PASTA_NOVA.set(n, nome);
    } }

  /* Endereço da página própria de cada julgado: tribunal e número, sem repetição. */
  const PASTA_JUR = new Map();
  { const usadas = new Set();
    for (const j of JUR) {
      const base = slug(`${pega(j, "tribunal", "")} ${pega(j, "classe_numero", "") || pega(j, "tema", "")}`).slice(0, 80).replace(/-+$/, "") || "julgado";
      let nome = base, n = 2;
      while (usadas.has(nome)) nome = `${base}-${n++}`;
      usadas.add(nome); PASTA_JUR.set(j, nome);
    } }

  // ------------------------------------------------------------ moldura
  function linksNav(raiz) {
    const itens = [["Apresentação", `${raiz}#apresentacao`, ""], ["Áreas de atuação", `${raiz}#areas`, ""]];
    if (JUR.length || PREC.length) itens.push(["Jurisprudência", `${raiz}jurisprudencia/`, "jurisprudencia"]);
    if (OBRAS.length || TEXTOS.length) itens.push(["Publicações", `${raiz}publicacoes/`, "publicacoes"]);
    if (LEG.length) itens.push(["Legislação", `${raiz}legislacao/`, "legislacao"]);
    if (NOVAS.length) itens.push(["Novidades", `${raiz}#novidades`, ""]);
    return itens;
  }

  function pagina(titulo, descricao, corpo, raiz, atual, caminho, semIndice) {
    raiz = raiz || ""; atual = atual || ""; caminho = caminho || "";
    const endereco = semIndice ? '<meta name="robots" content="noindex">' : `<link rel="canonical" href="${ENDERECO}${caminho}">`;
    const itens = linksNav(raiz);
    const nav = itens.map(([rot, href, chave]) =>
      `<a href="${href}"${chave && chave === atual ? ' aria-current="page"' : ""}>${E(rot)}</a>`).join("");
    const menu = itens.map(([rot, href]) => `<li><a href="${href}">${E(rot)}</a></li>`).join("");
    const fixa = !atual ? "" : ' solida" data-fixa="';
    const rodapeLinks = menu;
    const restrito = COM_RESTRITO ? `\n    <a class="rodape-restrito" href="${raiz}restrito/" rel="nofollow">Área restrita</a>` : "";
    return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${E(titulo)}</title>
<meta name="description" content="${E(descricao)}">
${endereco}
<meta property="og:title" content="${E(titulo)}">
<meta property="og:description" content="${E(descricao)}">
<meta property="og:type" content="website">
<meta property="og:locale" content="pt_BR">
<meta property="og:url" content="${ENDERECO}${caminho}">
<meta property="og:site_name" content="${E(NOME)}">
<meta property="og:image" content="${ENDERECO}assets/img/cartao.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${E(NOME)}. ${E(pega(PERFIL, "ramo", ""))}.">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#071F26">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='6' fill='%23071F26'/%3E%3Cpath d='M4 16h6M22 16h6' stroke='%23A9CDCD' stroke-width='1.5'/%3E%3Cpath d='M10 10l12 12V10L10 22z' fill='none' stroke='%23D9B569' stroke-width='1.8' stroke-linejoin='round'/%3E%3C/svg%3E">
<link rel="icon" href="${raiz}favicon.ico" sizes="48x48">
<link rel="apple-touch-icon" href="${raiz}apple-touch-icon.png">
<link rel="preload" href="${raiz}assets/fontes/barlow-latin-400-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="${raiz}assets/fontes/besley-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${raiz}assets/css/site.css">
<script>document.documentElement.classList.add("js")</script>
</head>
<body>
<a class="pular" href="#conteudo">Ir para o conteúdo</a>

<header class="nav${fixa}">
  <div class="miolo nav-miolo">
    <a class="marca-site" href="${raiz || "./"}">${MARCA}<span>${E(NOME)}</span></a>
    <nav class="nav-links" aria-label="Principal">${nav}<a class="btn btn-contorno btn-pequeno" href="${raiz}#contato">Contato</a></nav>
    <button class="menu-botao" type="button" data-abre-menu aria-expanded="false" aria-controls="menu"><span class="so-leitor">Abrir menu</span>${icone("menu")}</button>
  </div>
</header>
<div class="menu" id="menu">
  <div class="menu-topo">
    <a class="marca-site" href="${raiz || "./"}">${MARCA}<span>${E(NOME)}</span></a>
    <button class="menu-botao" type="button" data-fecha-menu><span class="so-leitor">Fechar menu</span>${icone("fechar")}</button>
  </div>
  <ul>${menu}<li><a href="${raiz}#contato">Contato</a></li></ul>
</div>

${corpo}

<footer class="rodape">
  <div class="miolo rodape-miolo">
    <div>
      <a class="marca-site" href="${raiz || "./"}">${MARCA}<span>${E(NOME)}</span></a>
      <p class="rodape-nota">${E(pega(PERFIL, "ramo", ""))}. ${E(OAB)}.</p>
      <p class="rodape-nota">Conteúdo de caráter informativo. Não substitui a consulta ao texto oficial das normas e das decisões.</p>
    </div>
    <div>
      <h3>Navegação</h3>
      <ul>${rodapeLinks}</ul>
    </div>
    <div>
      <h3>Contato</h3>
      <ul>
        <li><a href="mailto:${E(EMAIL)}">${E(EMAIL)}</a></li>${INSTAGRAM ? `\n        <li><a href="https://www.instagram.com/${INSTAGRAM}/" target="_blank" rel="noopener">Instagram: @${INSTAGRAM}</a></li>` : ""}
        <li>${E(pega(PERFIL, "cidade", ""))}</li>
      </ul>
    </div>
  </div>
  <div class="miolo rodape-fim">
    <span>© ${HOJE.slice(0, 4)} ${E(NOME)}</span>
    <span>Fotografias ilustrativas geradas com inteligência artificial.</span>${restrito}
  </div>
</footer>
${MEDICAO ? `<script data-goatcounter="https://${MEDICAO}.goatcounter.com/count" async src="https://gc.zgo.at/count.js"></script>\n` : ""}<script src="${raiz}assets/js/site.js" defer></script>
</body>
</html>
`;
  }

  function cabecaSecao(titulo, sub, acao, ident) {
    sub = sub || ""; acao = acao || ""; ident = ident || "";
    const subHtml = sub ? `<p class="sub-secao">${E(sub)}</p>` : "";
    const classe = acao ? "cabeca-secao com-acao" : "cabeca-secao";
    return `<div class="${classe}" data-surge><div>${SINAL}<h2 class="titulo-secao"${ident ? ` id="${ident}"` : ""}>${E(titulo)}</h2>` +
      `${subHtml}</div>${acao}</div>`;
  }

  // ------------------------------------------------------------ blocos
  function fichaJur(j, curto) {
    let ficha = [];
    const quem = j.orgao ? [`<b>${E(j.orgao)}</b>`] : [];
    if (j.relator) quem.push(`rel. ${E(j.relator)}`);
    if (quem.length) ficha.push(quem.join(", "));
    const datas = [];
    if (j.data_julgamento) datas.push(`julgamento em ${dataBr(j.data_julgamento)}`);
    if (j.data_publicacao) datas.push(`publicação em ${dataBr(j.data_publicacao)}`);
    if (datas.length) { const d = datas.join("; "); ficha.push(d.charAt(0).toUpperCase() + d.slice(1).toLowerCase()); }
    if (!curto && j.fonte_lida) ficha.push(`Fonte consultada: ${E(j.fonte_lida)}`);
    return ficha.map(f => f.replace(/\.+$/, "") + ".").join(" ");
  }

  function cartaoJur(j, curto, ordem, raiz) {
    ordem = ordem || 0; raiz = raiz || "";
    const trib = E(pega(j, "tribunal", ""));
    const quando = j.data_julgamento || j.data_publicacao || "";
    const obs = !curto && j.observacao_publica ? `<p class="jur-obs">${E(j.observacao_publica)}</p>` : "";
    return `<article class="cartao-jur" data-tribunal="${trib}" data-materia="${E(pega(j, "materia", ""))}" data-surge style="--ordem:${ordem}">
  <div class="jur-topo"><span class="etiqueta">${trib}</span><span class="jur-data">${dataBr(quando)}</span></div>
  <p class="jur-numero">${E(pega(j, "classe_numero", ""))}</p>
  <h3><a href="${raiz}jurisprudencia/${PASTA_JUR.get(j)}/">${E(pega(j, "tema", ""))}</a></h3>
  <p class="jur-resumo${curto ? " curto" : ""}">${E(j.resumo)}</p>
  <p class="jur-ficha">${fichaJur(j, curto)}</p>${obs}
  <a class="jur-fonte" href="${E(j.url)}" target="_blank" rel="noopener">Ler na fonte oficial ${icone("seta")}</a>
</article>`;
  }

  function blocoObra(o, ordem) {
    ordem = ordem || 0;
    const nota = o.nota ? `<p class="obra-nota">${E(o.nota)}</p>` : "";
    const acao = EMAIL ? `<p class="obra-acao"><a class="btn btn-linha btn-pequeno" href="mailto:${E(EMAIL)}?subject=${E(encodeURIComponent(o.titulo))}">${icone("carta")} Escrever ao autor</a></p>` : "";
    const autor = E(pega(o, "autoria_capa", NOME));
    return `<article class="obra" data-surge style="--ordem:${ordem}">
  <div class="livro"><div class="livro-capa ${E(pega(o, "tom", ""))}"><b>${E(pega(o, "titulo_capa", o.titulo))}</b><span><span class="fio"></span><br><i>${autor}</i></span></div></div>
  <div>
    <p class="obra-tipo">${E(pega(o, "tipo", ""))}${o.ano ? ", " + E(String(o.ano)) : ""}</p>
    <h3>${E(o.titulo)}</h3>
    <p>${E(pega(o, "descricao", ""))}</p>${nota}${acao}
  </div>
</article>`;
  }

  function cartaoTexto(t, raiz, ordem) {
    ordem = ordem || 0;
    const href = `${raiz}publicacoes/${t.slug}/`;
    return `<a class="cartao-texto" href="${href}" data-surge style="--ordem:${ordem}">
  <p class="meta"><b>${E(pega(t, "tipo", "Texto técnico"))}</b>, ${dataBr(pega(t, "data", ""))}</p>
  <h3>${E(t.titulo)}</h3>
  <p>${E(pega(t, "resumo", ""))}</p>
</a>`;
  }

  /* O título leva à página da novidade no site; a publicação original tem link próprio. */
  function blocoNova(n, raiz) {
    raiz = raiz || "";
    return `<li class="nova" data-surge>
  <p class="meta"><b>${E(pega(n, "fonte", ""))}</b><br>${dataBr(pega(n, "data", ""))}</p>
  <div><h3><a href="${raiz}novidades/${PASTA_NOVA.get(n)}/">${E(n.titulo)}</a></h3>${n.comentario ? `<p>${E(n.comentario)}</p>` : ""}<a class="nova-fonte" href="${E(n.url)}" target="_blank" rel="noopener">Ler a publicação original ${icone("seta")}</a></div>
</li>`;
  }

  // ------------------------------------------------------------ página inicial
  function inicio() {
    const p = PERFIL;
    const partes = [];

    let acoes = '<a class="btn btn-latao" href="#areas">Áreas de atuação</a>';
    if (JUR.length) acoes += '<a class="btn btn-contorno" href="#jurisprudencia">Jurisprudência</a>';
    const nomePartes = pega(p, "nome_em_linhas", [NOME]);
    const h1 = nomePartes.map(x => `<span>${E(x)}</span>`).join(" ");
    partes.push(`<header class="capa">
  <div class="capa-foto" aria-hidden="true"></div>
  <div class="capa-veu" aria-hidden="true"></div>
  <figure class="capa-planta">${PLANTA}</figure>
  <div class="miolo capa-texto">
    <p class="selo-oab">${E(OAB)}</p>
    <h1>${h1}</h1>
    <p class="capa-ramo">${E(pega(p, "ramo", ""))}</p>
    <p class="capa-resumo">${E(pega(p, "resumo", ""))}</p>
    <div class="capa-acoes">${acoes}</div>
  </div>
</header>`);

    const selos = pega(p, "selos", []).map(s =>
      `<div class="selo"><span class="selo-icone">${icone(s.icone)}</span><div><p class="selo-titulo">${E(s.titulo)}</p><p>${E(s.texto)}</p></div></div>`).join("");
    partes.push(`<main id="conteudo">\n<div class="miolo selos" data-surge><div class="selos-cartao">${selos}</div></div>`);

    const paragrafos = pega(p, "apresentacao", []);
    const resto = paragrafos.slice(1).map(x => `<p>${E(x)}</p>`).join("");
    partes.push(`<section class="secao" id="apresentacao" aria-labelledby="t-apresentacao">
  <div class="miolo sobre">
    <figure class="moldura" data-surge><img src="assets/img/estacao.jpg" width="1536" height="864" alt="Vista aérea de uma estação de tratamento de água, com decantadores circulares e filtros retangulares" loading="lazy"></figure>
    <div data-surge style="--ordem:2">
      ${SINAL}<h2 class="titulo-secao" id="t-apresentacao">Apresentação</h2>
      <p class="abre">${paragrafos.length ? E(paragrafos[0]) : ""}</p>${resto}
      <a class="btn btn-linha" href="#areas">Ver áreas de atuação ${icone("direita")}</a>
    </div>
  </div>
</section>`);

    const areas = pega(p, "areas", []).map((a, i) =>
      `<li class="cartao-area" data-surge style="--ordem:${i % 3}"><span class="icone">${icone(a.icone)}</span><h3>${E(a.titulo)}</h3><p>${E(a.texto)}</p></li>`).join("");
    partes.push(`<section class="secao escuro" id="areas" aria-labelledby="t-areas">
  <div class="miolo">
    ${cabecaSecao("Áreas de atuação", "", "", "t-areas")}
    <ul class="grade-areas">${areas}</ul>
  </div>
</section>`);

    if (JUR.length) {
      let escolhidos = [];
      const vistos = {};
      const cota = Math.ceil(6 / new Set(JUR.map(j => pega(j, "tribunal", ""))).size);
      for (const j of JUR) {
        const t = pega(j, "tribunal", "");
        if ((vistos[t] || 0) < cota) { escolhidos.push(j); vistos[t] = (vistos[t] || 0) + 1; }
      }
      escolhidos = escolhidos.slice(0, 6);
      const cartoes = escolhidos.map((j, i) => cartaoJur(j, true, i % 3)).join("");
      const tribunais = [...new Set(JUR.map(j => j.tribunal))].sort();
      const comArtigo = tribunais.map(t => `do ${t}`);
      const nomes = comArtigo.slice(0, -1).join(", ") + (comArtigo.length > 1 ? " e " + comArtigo[comArtigo.length - 1] : comArtigo[0]);
      const acao = `<a class="btn btn-linha" href="jurisprudencia/">Ver os ${JUR.length} julgados ${icone("direita")}</a>`;
      partes.push(`<section class="secao" id="jurisprudencia" aria-labelledby="t-jur">
  <div class="miolo">
    ${cabecaSecao("Jurisprudência recente", `Decisões ${nomes} sobre concessões, saneamento e contratações públicas, resumidas a partir das fontes oficiais.`, acao, "t-jur")}
    <div class="grade-jur tres">${cartoes}</div>
  </div>
</section>`);
    }

    if (OBRAS.length || TEXTOS.length) {
      const obras = OBRAS.slice(0, 4).map((o, i) => blocoObra(o, i % 2)).join("");
      const textos = TEXTOS.slice(0, 4).map((t, i) => cartaoTexto(t, "", i % 2)).join("");
      const acao = `<a class="btn btn-linha" href="publicacoes/">Ver todas as publicações ${icone("direita")}</a>`;
      partes.push(`<section class="secao faixa" id="publicacoes" aria-labelledby="t-pub">
  <div class="miolo">
    ${cabecaSecao("Publicações", pega(PUB, "chamada", ""), acao, "t-pub")}
    ${obras ? `<div class="grade-obras">${obras}</div>` : ""}
    ${textos ? `<div class="lista-textos" style="margin-top:2.5rem">${textos}</div>` : ""}
  </div>
</section>`);
    }

    if (LEG.length) {
      let temas = "";
      LEG.slice(0, 8).forEach((t, i) => {
        const tres = t.normas.slice(0, 3).map(n => `<li>${E(n.nome)}</li>`).join("");
        temas += `<a class="cartao-tema" href="legislacao/#${slug(t.tema)}" data-surge style="--ordem:${i % 4}">` +
          `<span class="icone">${icone(t.icone || iconeTema(t.tema))}</span><h3>${E(t.tema)}</h3><ul>${tres}</ul>` +
          `<span class="conta">${t.normas.length} normas</span></a>`;
      });
      partes.push(`<section class="secao branca" id="legislacao" aria-labelledby="t-leg">
  <div class="miolo">
    ${cabecaSecao("Legislação essencial", "As normas mais usadas em cada tema, com link para o texto oficial.", `<a class="btn btn-linha" href="legislacao/">Ver toda a legislação ${icone("direita")}</a>`, "t-leg")}
    <div class="grade-temas">${temas}</div>
  </div>
</section>`);
    }

    if (NOVAS.length) {
      const novas = NOVAS.slice(0, 5).map(n => blocoNova(n)).join("");
      const todas = `<a class="btn btn-linha" href="novidades/">Ver ${NOVAS.length === 1 ? "a novidade" : `as ${NOVAS.length} novidades`} ${icone("direita")}</a>`;
      partes.push(`<section class="secao faixa" id="novidades" aria-labelledby="t-novas">
  <div class="miolo">
    ${cabecaSecao("Novidades", "Notícias da imprensa e dos órgãos do setor, com link para a publicação original.", todas, "t-novas")}
    <ul class="lista-novas">${novas}</ul>
  </div>
</section>`);
    }

    partes.push(`</main>
<section class="contato" id="contato" aria-labelledby="t-contato">
  <div class="contato-foto" aria-hidden="true"></div>
  <div class="contato-veu" aria-hidden="true"></div>
  <div class="miolo contato-corpo">
    <div data-surge>
      ${SINAL}<h2 class="titulo-secao" id="t-contato">Contato</h2>
      <a class="correio" href="mailto:${E(EMAIL)}">${E(EMAIL)}</a>
      <div class="contato-linhas"><span>${E(pega(p, "cidade", ""))}</span><span>${E(OAB)}</span></div>
      <div class="contato-acoes"><a class="btn btn-latao" href="mailto:${E(EMAIL)}">${icone("carta")} Escrever um e-mail</a>${INSTAGRAM ? `<a class="btn btn-contorno" href="https://www.instagram.com/${INSTAGRAM}/" target="_blank" rel="noopener">${icone("instagram")} Instagram</a>` : ""}</div>
    </div>
  </div>
</section>`);

    partes.push(dadosEstruturados());
    return pagina(`${NOME} | ${pega(p, "ramo", "")}`, pega(p, "descricao", ""), partes.join("\n"));
  }

  /* Dados estruturados (schema.org) para os buscadores: quem é o autor e qual é o site. */
  function dadosEstruturados() {
    const pessoa = { "@type": "Person", "@id": `${ENDERECO}#autor`, "name": NOME, "url": ENDERECO, "jobTitle": "Advogado" };
    if (pega(PERFIL, "descricao", "")) pessoa.description = PERFIL.descricao;
    if (EMAIL) pessoa.email = EMAIL;
    if (pega(PERFIL, "cidade", "")) pessoa.address = { "@type": "PostalAddress", "addressLocality": PERFIL.cidade, "addressCountry": "BR" };
    if (INSTAGRAM) pessoa.sameAs = [`https://www.instagram.com/${INSTAGRAM}/`];
    const site = { "@type": "WebSite", "@id": `${ENDERECO}#site`, "name": NOME, "url": ENDERECO, "inLanguage": "pt-BR", "author": { "@id": `${ENDERECO}#autor` } };
    const json = JSON.stringify({ "@context": "https://schema.org", "@graph": [pessoa, site] }).replace(/</g, "\\u003c");
    return `<script type="application/ld+json">${json}</script>`;
  }

  // ------------------------------------------------------------ páginas internas
  function cabecaPagina(titulo, texto, raiz) {
    raiz = raiz || "../";
    return `<header class="cabeca-pagina">
  <div class="miolo">
    <p class="trilha"><a href="${raiz}">Início</a><span aria-hidden="true">/</span><span>${E(titulo)}</span></p>
    <h1>${E(titulo)}</h1>
    <p>${E(texto)}</p>
  </div>
</header>`;
  }

  /* Precedentes de referência: lista enxuta por tribunal, com link para a página oficial. */
  function blocoPrecedentes() {
    if (!PREC.length) return "";
    const ordem = Object.keys(TRIBUNAIS);
    const peso = t => (ordem.includes(t) ? ordem.indexOf(t) : ordem.length);
    const tribunais = [...new Set(PREC.map(p => p.tribunal))].sort((a, b) => peso(a) - peso(b) || (a < b ? -1 : a > b ? 1 : 0));
    let blocos = "";
    for (const trib of tribunais) {
      let linhas = "";
      for (const p of decrescente(PREC.filter(x => x.tribunal === trib), x => pega(x, "data", ""))) {
        const quando = [E(pega(p, "orgao", "")), dataBr(pega(p, "data", ""))].filter(Boolean).join(", ");
        linhas += `<div class="norma"><b>${E(p.classe_numero)}</b><span>${E(String(p.tema).replace(/\.+$/, ""))}. <span class="quando">${quando}.</span></span>` +
          `<a href="${E(p.url)}" target="_blank" rel="noopener">Fonte oficial</a></div>`;
      }
      const cor = tem(TRIBUNAIS, trib) ? `var(--${trib.toLowerCase()})` : "var(--tce)";
      blocos += `<section class="tema-bloco"><h3><span class="etiqueta" style="--cor:${cor}">${E(trib)}</span>${E(tem(TRIBUNAIS, trib) ? TRIBUNAIS[trib] : trib)}</h3>` +
        `<div class="normas">${linhas}</div></section>`;
    }
    const reunido = dataBr(pega(PRECEDENTES, "conferido_em", ""));
    return `<section class="precedentes" id="precedentes" aria-labelledby="t-prec">
      ${cabecaSecao("Precedentes de referência", "Decisões de consulta frequente em concessões, saneamento básico, empresas estatais e controle externo.", "", "t-prec")}
      <p class="aviso">Lista reunida pelo autor${reunido ? ` em ${reunido}` : ""}, a partir das páginas oficiais dos tribunais, para as quais os links apontam. Antes de citar um precedente, leia o inteiro teor.</p>
      ${blocos}
    </section>`;
  }

  function paginaJur() {
    const tribunais = [...new Set(JUR.map(j => j.tribunal))].sort();
    const materias = Object.keys(MATERIAS).filter(m => JUR.some(j => j.materia === m));
    const chipsT = '<button class="chip" type="button" data-filtro="tribunal" data-valor="todos" aria-pressed="true">Todos</button>' +
      tribunais.map(t => `<button class="chip" type="button" data-filtro="tribunal" data-valor="${E(t)}" aria-pressed="false">${E(t)}</button>`).join("");
    const chipsM = '<button class="chip" type="button" data-filtro="materia" data-valor="todas" aria-pressed="true">Todas</button>' +
      materias.map(m => `<button class="chip" type="button" data-filtro="materia" data-valor="${m}" aria-pressed="false">${E(MATERIAS[m])}</button>`).join("");
    const cartoes = JUR.map(j => cartaoJur(j, false, 0, "../")).join("");
    const atalho = PREC.length ? '<p class="atalho"><a href="#precedentes">Ir para os precedentes de referência</a></p>' : "";
    const recentes = JUR.length ? `<p class="aviso">Os resumos foram escritos a partir da fonte oficial indicada em cada item, consultada em ${dataBr(HOJE)}. Antes de citar um julgado, leia o inteiro teor no site do tribunal.</p>
    ${atalho}
    <h2 class="so-leitor">Julgados recentes</h2>
    <div class="filtros">
      <div class="filtro-grupo"><span class="filtro-rotulo">Tribunal</span>${chipsT}</div>
      <div class="filtro-grupo"><span class="filtro-rotulo">Matéria</span>${chipsM}</div>
      <div class="busca-linha"><label class="so-leitor" for="busca">Buscar nos julgados</label><input class="busca" id="busca" type="search" placeholder="Buscar por palavra, número ou relator" data-busca></div>
    </div>
    <p class="contagem" data-contagem aria-live="polite">${JUR.length} julgados</p>
    <div class="grade-jur" data-lista-jur>${cartoes}</div>
    <p class="vazio" data-vazio hidden>Nenhum julgado corresponde a esse filtro.</p>` : "";
    const corpo = cabecaPagina("Jurisprudência", "Decisões recentes dos Tribunais Superiores e do Tribunal de Contas da União sobre concessões, parcerias público-privadas, saneamento básico e contratações públicas.") + `
<main id="conteudo" class="corpo-pagina">
  <div class="miolo">
    ${recentes}
    ${blocoPrecedentes()}
  </div>
</main>`;
    return pagina(`Jurisprudência | ${NOME}`, "Decisões recentes do STF, do STJ e do TCU sobre concessões, PPPs, saneamento básico e contratações públicas, com link para a fonte oficial.", corpo, "../", "jurisprudencia", "jurisprudencia/");
  }

  /* Página própria de cada julgado: tem título e descrição seus, para a busca e para a prévia nas redes. */
  function paginaJulgado(j) {
    const trib = E(pega(j, "tribunal", "")), numero = pega(j, "classe_numero", ""), tema = pega(j, "tema", "");
    const quando = j.data_julgamento || j.data_publicacao || "";
    const rotulo = [pega(j, "tribunal", ""), numero].filter(Boolean).join(" — ");
    const obs = j.observacao_publica ? `<p class="jur-obs">${E(j.observacao_publica)}</p>` : "";
    const resumo = String(j.resumo);
    const descricao = resumo.length > 200 ? resumo.slice(0, 200).replace(/\s+\S*$/, "") + "…" : resumo;
    const corpo = `<header class="cabeca-pagina cabeca-julgado">
  <div class="miolo">
    <p class="trilha"><a href="../../">Início</a><span aria-hidden="true">/</span><a href="../">Jurisprudência</a></p>
    <h1>${E(tema)}</h1>
    <p>${E(rotulo)}</p>
  </div>
</header>
<main id="conteudo" class="corpo-pagina"><div class="miolo">
<article class="cartao-jur julgado" data-tribunal="${trib}" data-materia="${E(pega(j, "materia", ""))}">
  <div class="jur-topo"><span class="etiqueta">${trib}</span><span class="jur-data">${dataBr(quando)}</span></div>
  <p class="jur-numero">${E(numero)}</p>
  <p class="jur-resumo">${E(resumo)}</p>
  <p class="jur-ficha">${fichaJur(j, false)}</p>${obs}
  <a class="jur-fonte" href="${E(j.url)}" target="_blank" rel="noopener">Ler na fonte oficial ${icone("seta")}</a>
</article>
<p class="aviso">Resumo escrito a partir da fonte oficial indicada. Antes de citar o julgado, leia o inteiro teor no site do tribunal.</p>
<p class="atalho"><a href="../">Ver todos os julgados</a></p>
</div></main>`;
    return pagina(`${rotulo}: ${tema} | ${NOME}`, descricao, corpo, "../../", "jurisprudencia", `jurisprudencia/${PASTA_JUR.get(j)}/`);
  }

  /* Arquivo de novidades: todas as publicadas, da mais recente para a mais antiga. */
  function paginaNovas() {
    const corpo = cabecaPagina("Novidades", "Notícias da imprensa e dos órgãos do setor sobre concessões, parcerias público-privadas, saneamento básico e contratações públicas, com link para a publicação original.") + `
<main id="conteudo" class="corpo-pagina"><div class="miolo">
  <h2 class="so-leitor">Todas as novidades</h2>
  <ul class="lista-novas">${NOVAS.map(n => blocoNova(n, "../")).join("")}</ul>
</div></main>`;
    return pagina(`Novidades | ${NOME}`, "Notícias da imprensa e dos órgãos do setor sobre concessões, PPPs, saneamento básico e contratações públicas, com link para a publicação original.", corpo, "../", "novidades", "novidades/");
  }

  /* Página própria de cada novidade: tem título e descrição seus, para a busca e para a prévia nas redes. */
  function paginaNova(n) {
    const fonte = pega(n, "fonte", ""), quando = dataBr(pega(n, "data", ""));
    const comentario = String(pega(n, "comentario", "") || "");
    const base = comentario || `Notícia${fonte ? ` publicada por ${fonte}` : ""}${quando ? ` em ${quando}` : ""}, com link para a publicação original.`;
    const descricao = base.length > 200 ? base.slice(0, 200).replace(/\s+\S*$/, "") + "…" : base;
    const corpo = `<header class="cabeca-pagina cabeca-julgado">
  <div class="miolo">
    <p class="trilha"><a href="../../">Início</a><span aria-hidden="true">/</span><a href="../">Novidades</a></p>
    <h1>${E(n.titulo)}</h1>
    <p>${E([fonte, quando].filter(Boolean).join(", "))}</p>
  </div>
</header>
<main id="conteudo" class="corpo-pagina"><div class="miolo">
<article class="nova nova-inteira">
  <p class="meta"><b>${E(fonte)}</b><br>${quando}</p>
  <div>${comentario ? `<p>${E(comentario)}</p>` : ""}<a class="nova-fonte" href="${E(n.url)}" target="_blank" rel="noopener">Ler a publicação original ${icone("seta")}</a></div>
</article>
<p class="atalho"><a href="../">Ver todas as novidades</a></p>
</div></main>`;
    return pagina(`${n.titulo} | ${NOME}`, descricao, corpo, "../../", "novidades", `novidades/${PASTA_NOVA.get(n)}/`);
  }

  function paginaPub() {
    const obras = OBRAS.map((o, i) => blocoObra(o, i % 2)).join("");
    const textos = TEXTOS.map((t, i) => cartaoTexto(t, "../", i % 2)).join("");
    let blocos = "";
    if (obras) blocos += `<section>${cabecaSecao("Obras")}<div class="grade-obras">${obras}</div></section>`;
    if (textos) blocos += `<section style="margin-top:4rem">${cabecaSecao("Textos técnicos")}<div class="lista-textos">${textos}</div></section>`;
    const corpo = cabecaPagina("Publicações", pega(PUB, "chamada", "")) + `\n<main id="conteudo" class="corpo-pagina"><div class="miolo">${blocos}</div></main>`;
    return pagina(`Publicações | ${NOME}`, "Obras e textos técnicos sobre concessões, PPPs, saneamento básico e contratações públicas.", corpo, "../", "publicacoes", "publicacoes/");
  }

  function paginaTexto(t) {
    const miolo = tem(CORPOS, t.slug) ? mdHtml(CORPOS[t.slug]) : "";
    const corpo = `<header class="cabeca-pagina">
  <div class="miolo">
    <p class="trilha"><a href="../../">Início</a><span aria-hidden="true">/</span><a href="../">Publicações</a></p>
    <h1>${E(t.titulo)}</h1>
    <p>${E(pega(t, "resumo", ""))}</p>
    <p style="font-size:1rem">${E(NOME)}, ${dataBr(pega(t, "data", ""))}</p>
  </div>
</header>
<main id="conteudo" class="corpo-pagina"><div class="miolo"><article class="prosa">${miolo}</article></div></main>`;
    return pagina(`${t.titulo} | ${NOME}`, pega(t, "resumo", ""), corpo, "../../", "publicacoes", `publicacoes/${t.slug}/`);
  }

  function paginaLeg() {
    let blocos = "";
    for (const t of LEG) {
      let normas = "";
      for (const n of t.normas) {
        const link = n.url ? `<a href="${E(n.url)}" target="_blank" rel="noopener">Texto oficial</a>` : "<span></span>";
        normas += `<div class="norma"><b>${E(n.nome)}</b><span>${E(pega(n, "ementa", ""))}</span>${link}</div>`;
      }
      blocos += `<section class="tema-bloco" id="${slug(t.tema)}"><h2><span class="icone">${icone(t.icone || iconeTema(t.tema))}</span>${E(t.tema)}</h2>` +
        `<div class="normas">${normas}</div></section>`;
    }
    const corpo = cabecaPagina("Legislação essencial", "As normas mais usadas em concessões, parcerias público-privadas, saneamento básico e contratações públicas, organizadas por tema.") + `
<main id="conteudo" class="corpo-pagina"><div class="miolo">
  <p class="aviso">Os links levam ao texto publicado pelo órgão oficial. Confira sempre a redação vigente na data da consulta.</p>
  ${blocos}
</div></main>`;
    return pagina(`Legislação essencial | ${NOME}`, "Normas mais usadas em concessões, PPPs, saneamento básico e contratações públicas, com link para o texto oficial.", corpo, "../", "legislacao", "legislacao/");
  }

  /* Página de erro: o GitHub Pages a serve em qualquer endereço inexistente; por isso os links partem da raiz do site. */
  function paginaPerdida() {
    const raiz = new URL(ENDERECO).pathname;
    const jur = JUR.length || PREC.length ? `<a class="btn btn-linha" href="${raiz}jurisprudencia/">Jurisprudência</a>` : "";
    const corpo = cabecaPagina("Página não encontrada", "O endereço procurado não existe ou mudou de lugar.", raiz) + `
<main id="conteudo" class="corpo-pagina"><div class="miolo perdida">
  <p>Confira o endereço digitado ou siga por um dos caminhos abaixo.</p>
  <p class="acoes"><a class="btn btn-linha" href="${raiz}">Página inicial</a>${jur}</p>
</div></main>`;
    return pagina(`Página não encontrada | ${NOME}`, "Página não encontrada.", corpo, raiz, "erro", "404.html", true);
  }

  const paginas = { "index.html": inicio() };
  if (JUR.length || PREC.length) paginas["jurisprudencia/index.html"] = paginaJur();
  for (const j of JUR) paginas[`jurisprudencia/${PASTA_JUR.get(j)}/index.html`] = paginaJulgado(j);
  if (NOVAS.length) {
    paginas["novidades/index.html"] = paginaNovas();
    for (const n of NOVAS) paginas[`novidades/${PASTA_NOVA.get(n)}/index.html`] = paginaNova(n);
  }
  if (OBRAS.length || TEXTOS.length) {
    paginas["publicacoes/index.html"] = paginaPub();
    for (const t of TEXTOS) paginas[`publicacoes/${t.slug}/index.html`] = paginaTexto(t);
  }
  if (LEG.length) paginas["legislacao/index.html"] = paginaLeg();
  paginas["404.html"] = paginaPerdida();
  /* Arquivos de apoio para os buscadores: o mapa do site e as regras de rastreamento. */
  const mapa = Object.keys(paginas).filter(c => c !== "404.html").map(c =>
    `  <url><loc>${E(ENDERECO + c.replace(/index\.html$/, ""))}</loc><lastmod>${HOJE}</lastmod></url>`).join("\n");
  const arquivos = {
    "sitemap.xml": `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${mapa}\n</urlset>\n`,
    "robots.txt": `User-agent: *\nAllow: /\nDisallow: /restrito/\n\nSitemap: ${ENDERECO}sitemap.xml\n`,
  };
  const resumo = `${JUR.length} julgados, ${PREC.length} precedentes, ${OBRAS.length} obras, ${TEXTOS.length} textos, ${LEG.length} temas de legislação, ${NOVAS.length} novidades`;
  return { paginas, arquivos, resumo };
}

global.Gerador = { gerar, slug, dataBr, mdHtml, MATERIAS, TRIBUNAIS, INSTAGRAM_PADRAO };
})(window);
