/* Área restrita do site: painel para atualizar o conteúdo e publicar.
   Roda de dois modos com o mesmo código:
   - no site (endereço público): pede e-mail e senha, abre o cofre e trabalha direto com o GitHub;
   - no computador do autor (painel local): entra sem senha, com as chaves guardadas pelo Windows,
     e ainda recebe o que o Claude deixa na caixa de entrada.
   O conteúdo fica cifrado no ramo "dados" do repositório; as páginas públicas, no ramo principal. */
"use strict";
const { Falha } = Cofre;
const LOCAL = (document.querySelector('meta[name="painel-local"]') || {}).content || "";   // só o painel do computador preenche
const DE_ENSAIO = !LOCAL && /^(127\.0\.0\.1|localhost)$/.test(location.hostname);
const REPOSITORIO_PADRAO = "felipealmeidaadvpb-bit/felipealmeidaadvpb-bit.github.io";
const ENDERECO = "https://felipealmeidaadvpb-bit.github.io/";
const API_SITE = DE_ENSAIO ? location.origin + "/api" : "https://api.github.com";
const RAW_SITE = DE_ENSAIO ? location.origin + "/raw" : "https://raw.githubusercontent.com";
const RAIZ_SITE = new URL("../", location.href).href;   // de onde a prévia busca o visual (CSS, imagens)
const VISTAS_VALIDAS = ["jur", "textos", "conteudo", "novas", "publicar"];

let SESSAO = null;            // no computador: o que o painel local informa (chaves, pastas)
let GH = null;                // conversa com o GitHub
let MESTRA = null;            // chave mestra (bytes) e a mesma chave pronta para cifrar
let CHAVE_MESTRA = null;
let D = null;                 // conteúdo completo, como está guardado
let shaConteudo = "";         // versão do conteúdo que esta página leu
let repositorio = REPOSITORIO_PADRAO;
let ultimaConferencia = 0;
let S = null;                 // o conteúdo arrumado para as telas
let vista = VISTAS_VALIDAS.includes(location.hash.slice(1)) ? location.hash.slice(1) : "jur";
let aoColarChave = null;      // na tela Publicar, à espera da chave: o que fazer com o que for colado
let sujo = false;             // há edição ainda não salva
let pausa = false;            // escolhendo arquivo: não redesenhar a tela
const aberto = { jur: null, texto: null, nova: null, dica: null };
const principal = document.getElementById("conteudo");

/* Pedido ao painel do computador (só existe no modo local). */
async function local(caminho, corpo) {
  const opcoes = { headers: { "X-Painel": LOCAL }, cache: "no-store" };
  if (corpo !== undefined) {
    opcoes.method = "POST";
    opcoes.headers["Content-Type"] = "application/json";
    opcoes.body = JSON.stringify(corpo);
  }
  let resposta;
  try { resposta = await fetch(caminho, opcoes); }
  catch (e) { throw new Falha("O painel não respondeu. Ele pode ter sido desligado: abra de novo pelo atalho “Painel do site”."); }
  let dados = {};
  try { dados = await resposta.json(); } catch (e) { /* resposta sem corpo */ }
  if (!resposta.ok) throw new Falha(dados.erro || "Algo deu errado. Tente de novo.");
  return dados;
}

// ------------------------------------------------------------ conteúdo
function arrumar(d) {
  d.arquivos = d.arquivos || {};
  const a = d.arquivos;
  a.perfil = a.perfil || {};
  for (const nome of ["jurisprudencia", "novidades", "legislacao"]) if (!Array.isArray(a[nome])) a[nome] = [];
  a.precedentes = a.precedentes || {};
  a.publicacoes = a.publicacoes || {};
  a.publicacoes.obras = a.publicacoes.obras || [];
  a.publicacoes.textos = a.publicacoes.textos || [];
  d.textos = d.textos || {};
  d.config = d.config || {};
  d.publicacao = d.publicacao || {};
  return d;
}
async function carregarConteudo() {
  const r = await GH.lerDado("conteudo.bin");
  if (!r) throw new Falha("O conteúdo do site não foi encontrado no repositório. Ative a área restrita de novo pelo painel do computador.");
  D = arrumar(await Cofre.desempacotar(CHAVE_MESTRA, r.bytes, "conteudo-v1"));
  shaConteudo = r.sha;
  ultimaConferencia = Date.now();
}
/* No computador, mantém em fonte\conteudo uma cópia para o Claude consultar. */
function espelhar(paginas) {
  if (!LOCAL) return;
  const corpo = { arquivos: D.arquivos, textos: D.textos };
  if (paginas) corpo.paginas = paginas;
  local("/api/local/espelho", corpo).catch(() => {});
}
/* Os salvamentos vão um de cada vez, para um não atropelar o outro. */
let filaDeSalvar = Promise.resolve();
function salvar(mensagem) {
  const vez = filaDeSalvar.then(() => salvarAgora(mensagem));
  filaDeSalvar = vez.catch(() => {});
  return vez;
}
async function salvarAgora(mensagem) {
  D.salvo_em = new Date().toISOString();
  shaConteudo = await GH.gravarDado("conteudo.bin", await Cofre.empacotar(CHAVE_MESTRA, D, "conteudo-v1"), shaConteudo, mensagem);
  ultimaConferencia = Date.now();
  espelhar();
}
/* Aplica uma mudança e salva; se o salvamento falhar, o conteúdo volta ao que era. */
async function mudar(acao, mensagem) {
  const antes = JSON.stringify(D);
  try {
    const r = acao();
    await salvar(mensagem);
    return r;
  } catch (e) {
    D = JSON.parse(antes);
    montarEstado();
    throw e;
  }
}
function montarEstado() {
  const pub = D.arquivos.publicacoes;
  S = {
    perfil: D.arquivos.perfil, jurisprudencia: D.arquivos.jurisprudencia, textos: pub.textos, obras: pub.obras, chamada: pub.chamada || "",
    novidades: D.arquivos.novidades, tribunais: D.config.tribunais || ["STF", "STJ", "TCU", "TCE-PB"], materias: Gerador.MATERIAS,
    claude: SESSAO ? SESSAO.claude : null,
    publicacao: { repositorio, endereco: ENDERECO, ultima: D.publicacao.ultima || null },
  };
}
async function recarregar() { montarEstado(); desenhar(); }

// ------------------------------------------------------------ ações sobre o conteúdo
function limpo(valor, limite) {
  return String(valor === null || valor === undefined ? "" : valor).replace(/\r\n/g, "\n").trim().slice(0, limite || 20000);
}
function hoje() { return new Date().toLocaleDateString("sv"); }
function dataValida(valor) {
  valor = String(valor || "").trim();
  if (!valor) return "";
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(valor);
  const d = m && new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  if (!d || d.getUTCMonth() !== +m[2] - 1 || d.getUTCDate() !== +m[3]) throw new Falha("Data inválida. Use o calendário do campo de data.");
  return m[0];
}
function enderecoValido(valor) {
  valor = String(valor || "").trim();
  if (valor && !/^https?:\/\/[^\s"'<>]+$/.test(valor)) throw new Falha("O link precisa começar com http:// ou https://");
  return valor;
}
function slugCurto(texto) { return Gerador.slug(texto).slice(0, 70).replace(/^-+|-+$/g, ""); }
function porDataDesc(lista) {
  return lista.sort((a, b) => { const x = a.data || "", y = b.data || ""; return x < y ? 1 : x > y ? -1 : 0; });
}
function acharJulgado(c) {
  const item = D.arquivos.jurisprudencia.find(j => j.tribunal === c.tribunal && j.classe_numero === c.classe_numero);
  if (!item) throw new Falha("Não encontrei esse julgado. Recarregue a página e tente de novo.");
  return item;
}
function indiceValido(indice, lista) { return Number.isInteger(indice) && indice >= 0 && indice < lista.length; }

const ACOES = {
  "/api/jur/salvar": c => mudar(() => {
    const item = acharJulgado(c), campos = c.campos || {};
    for (const nome of ["tema", "resumo", "observacao_publica"]) if (nome in campos) item[nome] = limpo(campos[nome], 4000);
    if (campos.materia in Gerador.MATERIAS) item.materia = campos.materia;
    if ("publicar" in campos) item.publicar = !!campos.publicar;
    if (!item.tema || !item.resumo) throw new Falha("O título e o resumo não podem ficar vazios.");
    delete item.novo;
  }, "Julgado atualizado"),
  "/api/jur/excluir": c => mudar(() => {
    const lista = D.arquivos.jurisprudencia;
    lista.splice(lista.indexOf(acharJulgado(c)), 1);
  }, "Julgado excluído"),
  "/api/texto/ler": async c => ({ corpo: D.textos[slugCurto(String(c.slug || ""))] || "" }),
  "/api/texto/salvar": c => mudar(() => {
    const titulo = limpo(c.titulo, 200), corpo = limpo(c.corpo, 400000);
    if (!titulo) throw new Falha("Dê um título ao texto.");
    if (!corpo) throw new Falha("O texto está vazio.");
    const pub = D.arquivos.publicacoes, textos = pub.textos;
    const antigo = slugCurto(String(c.slug || ""));
    let item = antigo ? textos.find(t => t.slug === antigo) : null;
    if (!item) {
      const base = slugCurto(titulo) || "texto";
      let nome = base, n = 2;
      while (textos.some(t => t.slug === nome)) nome = `${base}-${n++}`;
      item = { slug: nome };
      textos.push(item);
    }
    Object.assign(item, { titulo, tipo: limpo(c.tipo, 60) || "Texto técnico", data: dataValida(c.data) || hoje(),
      resumo: limpo(c.resumo, 600), publicar: !!c.publicar });
    porDataDesc(textos);
    D.textos[item.slug] = corpo + "\n";
    if (!pub.chamada) pub.chamada = "Textos técnicos e obras sobre concessões, parcerias público-privadas, saneamento básico e contratações públicas.";
    return { slug: item.slug };
  }, "Texto salvo"),
  "/api/texto/excluir": c => mudar(() => {
    const nome = slugCurto(String(c.slug || "")), pub = D.arquivos.publicacoes;
    const i = pub.textos.findIndex(t => t.slug === nome);
    if (i < 0) throw new Falha("Não encontrei esse texto.");
    pub.textos.splice(i, 1);
    delete D.textos[nome];
  }, "Texto excluído"),
  "/api/obra/salvar": c => mudar(() => {
    const obras = D.arquivos.publicacoes.obras;
    if (!indiceValido(c.indice, obras)) throw new Falha("Não encontrei essa obra. Recarregue a página e tente de novo.");
    const titulo = limpo(c.titulo, 240);
    if (!titulo) throw new Falha("A obra precisa de um título.");
    const obra = obras[c.indice];
    if (titulo !== obra.titulo) delete obra.titulo_capa;   // a capa passa a usar o título novo
    Object.assign(obra, { titulo, tipo: limpo(c.tipo, 80), descricao: limpo(c.descricao, 900), nota: limpo(c.nota, 400), publicar: !!c.publicar });
    const ano = limpo(c.ano, 4);
    obra.ano = /^\d{4}$/.test(ano) ? ano : "";
  }, "Obra atualizada"),
  "/api/docx": async c => ({ corpo: await docxParaTexto(Cofre.deb64(c.arquivo)) }),
  "/api/perfil": c => mudar(() => {
    const perfil = D.arquivos.perfil;
    if ("resumo" in c) perfil.resumo = limpo(c.resumo, 300);
    if ("apresentacao" in c) {
      const paragrafos = String(c.apresentacao).split(/\n\s*\n/).map(p => limpo(p, 1500).replace(/\n/g, " ")).filter(Boolean);
      if (!paragrafos.length) throw new Falha("A apresentação não pode ficar vazia.");
      perfil.apresentacao = paragrafos;
    }
    if ("email" in c) {
      const email = limpo(c.email, 120);
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Falha("O e-mail não parece válido.");
      perfil.email = email;
    }
    if ("cidade" in c) perfil.cidade = limpo(c.cidade, 80);
    if ("instagram" in c) {
      const usuario = limpo(c.instagram, 120).replace(/^https?:\/\/(www\.)?instagram\.com\//i, "").replace(/^@/, "").replace(/[/?#].*$/, "");
      if (usuario && !/^[A-Za-z0-9._]{1,30}$/.test(usuario)) throw new Falha("O usuário do Instagram não parece válido. Informe só o nome, como aparece depois do @.");
      perfil.instagram = usuario;
    }
    if ("medicao" in c) {
      const codigo = limpo(c.medicao, 120).toLowerCase().replace(/^https?:\/\//, "").replace(/\.goatcounter\.com.*$/, "");
      if (codigo && !/^[a-z0-9-]{1,60}$/.test(codigo)) throw new Falha("O código da medição de visitas não parece válido. É o nome escolhido ao criar a conta no GoatCounter.");
      perfil.medicao = codigo;
    }
    if ("areas" in c) {
      const antigas = perfil.areas || [], novas = [];
      (c.areas || []).forEach((a, i) => {
        const titulo = limpo(a.titulo, 90), texto = limpo(a.texto, 300);
        if (titulo) novas.push({ icone: a.icone || (antigas[i] && antigas[i].icone) || "documento", titulo, texto });
      });
      if (!novas.length) throw new Falha("Deixe ao menos uma área de atuação.");
      perfil.areas = novas;
    }
  }, "Conteúdo do site atualizado"),
  "/api/novidade/salvar": c => mudar(() => {
    const lista = D.arquivos.novidades;
    const item = { titulo: limpo(c.titulo, 220), fonte: limpo(c.fonte, 80), url: enderecoValido(c.url), data: dataValida(c.data) || hoje(),
      comentario: limpo(c.comentario, 900), publicar: c.publicar === undefined ? true : !!c.publicar };
    if (!item.titulo || !item.url || !item.fonte) throw new Falha("Preencha a manchete, a fonte e o link da publicação original.");
    if (indiceValido(c.indice, lista)) lista[c.indice] = item; else lista.push(item);
    porDataDesc(lista);
  }, "Novidade salva"),
  "/api/novidade/excluir": c => mudar(() => {
    const lista = D.arquivos.novidades;
    if (!indiceValido(c.indice, lista)) throw new Falha("Não encontrei essa novidade.");
    lista.splice(c.indice, 1);
  }, "Novidade excluída"),
};
/* As telas pedem as ações pelo caminho, como faziam ao painel antigo. */
async function api(caminho, corpo) {
  const acao = ACOES[caminho];
  if (!acao) throw new Falha("Ação desconhecida: " + caminho);
  return (await acao(corpo || {})) || {};
}

// ------------------------------------------------------------ o que o Claude traz
function julgadoLimpo(b) {
  if (!b || typeof b !== "object") return null;
  let url = "", julgamento = "", publicacao = "";
  try { url = enderecoValido(b.url); julgamento = dataValida(b.data_julgamento); publicacao = dataValida(b.data_publicacao); } catch (e) { return null; }
  const item = {
    tribunal: limpo(b.tribunal, 20), classe_numero: limpo(b.classe_numero, 160), orgao: limpo(b.orgao, 120), relator: limpo(b.relator, 120),
    data_julgamento: julgamento, data_publicacao: publicacao, tema: limpo(b.tema, 300), resumo: limpo(b.resumo, 4000),
    materia: b.materia in Gerador.MATERIAS ? b.materia : Object.keys(Gerador.MATERIAS)[0], url, fonte_lida: limpo(b.fonte_lida, 300),
    observacao_publica: limpo(b.observacao_publica, 600), publicar: false, novo: true, nota_interna: limpo(b.nota_interna, 1000),
  };
  return item.tribunal && item.classe_numero && item.tema && item.resumo && item.url ? item : null;
}
function novidadeLimpa(b) {
  if (!b || typeof b !== "object") return null;
  let url = "", data = "";
  try { url = enderecoValido(b.url); data = dataValida(b.data); } catch (e) { return null; }
  const item = { fonte: limpo(b.fonte, 80), data: data || hoje(), titulo: limpo(b.titulo, 220), url, comentario: limpo(b.comentario, 900), publicar: false };
  return item.fonte && item.titulo && item.url ? item : null;
}
/* Junta ao conteúdo o que veio do Claude. Tudo entra como pendente. Só a caixa do computador pode trocar arquivos inteiros. */
function importar(pacotes, daCaixa) {
  const r = { julgados: 0, novidades: 0, textos: 0, arquivos: 0, repetidos: 0, recusados: 0 };
  for (const p of Array.isArray(pacotes) ? pacotes : [pacotes]) {
    if (!p || typeof p !== "object") { r.recusados++; continue; }
    if (p.tipo === "jurisprudencia") {
      for (const bruto of p.itens || []) {
        const item = julgadoLimpo(bruto);
        if (!item) r.recusados++;
        else if (D.arquivos.jurisprudencia.some(j => j.tribunal === item.tribunal && j.classe_numero === item.classe_numero)) r.repetidos++;
        else { D.arquivos.jurisprudencia.push(item); r.julgados++; }
      }
    } else if (p.tipo === "novidades") {
      for (const bruto of p.itens || []) {
        const item = novidadeLimpa(bruto);
        if (!item) r.recusados++;
        else if (D.arquivos.novidades.some(n => n.url === item.url)) r.repetidos++;
        else { D.arquivos.novidades.push(item); r.novidades++; }
      }
      porDataDesc(D.arquivos.novidades);
    } else if (daCaixa && p.tipo === "texto" && typeof p.corpo === "string" && D.arquivos.publicacoes.textos.some(t => t.slug === p.slug)) {
      D.textos[p.slug] = limpo(p.corpo, 400000) + "\n";
      r.textos++;
    } else if (daCaixa && p.tipo === "arquivo" && ["perfil", "jurisprudencia", "publicacoes", "legislacao", "novidades", "precedentes"].includes(p.nome) &&
               p.dados && typeof p.dados === "object" && Array.isArray(p.dados) === Array.isArray(D.arquivos[p.nome])) {
      D.arquivos[p.nome] = p.dados;
      arrumar(D);
      r.arquivos++;
    } else r.recusados++;
  }
  return r;
}
function relatoImportacao(r) {
  const partes = [];
  if (r.julgados) partes.push(`${r.julgados} ${r.julgados === 1 ? "julgado novo" : "julgados novos"}`);
  if (r.novidades) partes.push(`${r.novidades} ${r.novidades === 1 ? "novidade" : "novidades"}`);
  if (r.textos) partes.push(`${r.textos} ${r.textos === 1 ? "texto revisto" : "textos revistos"}`);
  if (r.arquivos) partes.push(`${r.arquivos} ${r.arquivos === 1 ? "parte do conteúdo atualizada" : "partes do conteúdo atualizadas"}`);
  let texto = partes.length ? "O Claude trouxe " + partes.join(", ") + ". Os itens novos aguardam a sua conferência." : "Nada de novo para incluir.";
  if (r.repetidos) texto += ` ${r.repetidos} já ${r.repetidos === 1 ? "estava" : "estavam"} no painel.`;
  if (r.recusados) texto += ` ${r.recusados} ${r.recusados === 1 ? "item veio incompleto e ficou" : "itens vieram incompletos e ficaram"} de fora (sem link oficial, sem resumo ou com data inválida).`;
  return texto;
}
/* Resposta colada do Claude (fora do computador): acha o bloco de dados e importa. */
async function importarResposta(texto) {
  const candidatos = [...String(texto).matchAll(/```(?:json)?\s*([\s\S]*?)```/g)].map(m => m[1]);
  const inicio = texto.indexOf("{"), fim = texto.lastIndexOf("}");
  if (inicio >= 0 && fim > inicio) candidatos.push(texto.slice(inicio, fim + 1));
  let dados = null;
  for (const c of candidatos) { try { dados = JSON.parse(c); break; } catch (e) { /* tenta o próximo */ } }
  if (!dados) throw new Falha("Não encontrei na resposta o bloco de dados. Copie a resposta inteira do Claude, com o bloco que começa por { e termina por }.");
  let r;
  await mudar(() => { r = importar(dados, false); if (!r.julgados && !r.novidades) throw new Falha(relatoImportacao(r)); }, "Itens trazidos pelo Claude");
  return r;
}
/* No computador: o Claude deixa arquivos na caixa de entrada; aqui eles entram no conteúdo. */
async function conferirCaixa() {
  if (!LOCAL || !D) return;
  const { itens } = await local("/api/local/caixa");
  if (!itens.length) return;
  const bons = itens.filter(i => !i.erro);
  const ilegiveis = itens.length - bons.length;
  let r = { julgados: 0, novidades: 0, textos: 0, arquivos: 0, repetidos: 0, recusados: 0 };
  if (bons.length) {
    const antes = JSON.stringify(D);
    r = importar(bons.map(i => i.dados), true);
    if (JSON.stringify(D) !== antes) {
      try { await salvar("Itens trazidos pelo Claude"); }
      catch (e) { D = JSON.parse(antes); montarEstado(); throw e; }
    }
    await local("/api/local/caixa/arquivar", { nomes: bons.map(i => i.nome) });
  }
  montarEstado();
  desenhar();
  avisar((bons.length ? relatoImportacao(r) + " " : "") + (ilegiveis ? (ilegiveis === 1 ? "Um arquivo da caixa de entrada não pôde ser lido e foi separado" : `${ilegiveis} arquivos da caixa de entrada não puderam ser lidos e foram separados`) + " na pasta com_erro." : ""), !bons.length);
}

// ------------------------------------------------------------ utilidades de tela
const NOMES = {
  "STF": "Supremo Tribunal Federal",
  "STJ": "Superior Tribunal de Justiça",
  "TCU": "Tribunal de Contas da União",
  "TCE-PB": "Tribunal de Contas do Estado da Paraíba",
};
const CORES = { "STF": "var(--stf)", "STJ": "var(--stj)", "TCU": "var(--tcu)" };
const MESES = ["jan.", "fev.", "mar.", "abr.", "maio", "jun.", "jul.", "ago.", "set.", "out.", "nov.", "dez."];
const ICONE_CLAUDE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M12 3v4M12 17v4M3 12h4M17 12h4M5.6 5.6l2.8 2.8M15.6 15.6l2.8 2.8M18.4 5.6l-2.8 2.8M8.4 15.6l-2.8 2.8"/></svg>';

function h(tag, props, ...filhos) {
  const no = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === "class") no.className = v;
    else if (k === "html") no.innerHTML = v;                 // só para ícones fixos deste arquivo
    else if (k.startsWith("on")) no.addEventListener(k.slice(2), v);
    else if (k === "value") no.value = v;
    else if (k === "checked") no.checked = !!v;
    else no.setAttribute(k, v === true ? "" : v);
  }
  for (const f of filhos.flat(Infinity)) {
    if (f === null || f === undefined || f === false) continue;
    no.append(f.nodeType ? f : document.createTextNode(String(f)));
  }
  return no;
}
function dataBr(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || "");
  return m ? `${Number(m[3])} ${MESES[Number(m[2]) - 1]} ${m[1]}` : "";
}
function mensagemDe(erro) {
  if (erro instanceof Falha) return erro.message;
  console.error(erro);
  return "Algo deu errado nesta página. Recarregue e tente de novo. Detalhe técnico: " + String(erro && erro.message || erro).slice(0, 200);
}
let relogioAviso;
function avisar(texto, falha) {
  const a = document.querySelector("[data-aviso]");
  a.textContent = texto;
  a.classList.toggle("falha", !!falha);
  a.classList.add("visivel");
  clearTimeout(relogioAviso);
  relogioAviso = setTimeout(() => a.classList.remove("visivel"), falha ? 11000 : 5500);
}
function confirmar(titulo, texto, rotuloSim) {
  const d = document.querySelector("[data-dialogo]");
  d.querySelector("[data-dialogo-titulo]").textContent = titulo;
  d.querySelector("[data-dialogo-texto]").textContent = texto;
  const sim = d.querySelector("[data-dialogo-sim]"), nao = d.querySelector("[data-dialogo-nao]");
  sim.textContent = rotuloSim || "Confirmar";
  return new Promise(resolve => {
    const fim = valor => { d.close(); sim.onclick = nao.onclick = d.oncancel = null; resolve(valor); };
    sim.onclick = () => fim(true);
    nao.onclick = () => fim(false);
    d.oncancel = () => fim(false);
    d.showModal();
    nao.focus();
  });
}
/* Executa uma ação travando o botão e mostrando o resultado. */
async function executar(botao, acao, mensagem) {
  const rotulo = botao ? botao.textContent : "";
  if (botao) { botao.disabled = true; botao.textContent = "Aguarde…"; }
  try {
    const r = await acao();
    sujo = false;
    if (mensagem) avisar(mensagem);
    return r === undefined ? true : r;
  } catch (e) {
    avisar(mensagemDe(e), true);
    return null;
  } finally {
    if (botao && botao.isConnected) { botao.disabled = false; botao.textContent = rotulo; }
  }
}
function campo(rotulo, controle, ajuda) {
  const id = "c" + Math.random().toString(36).slice(2, 9);
  controle.id = id;
  return h("div", { class: "campo" }, h("label", { for: id }, rotulo), controle, ajuda ? h("small", {}, ajuda) : null);
}
function cabeca(titulo, texto) {
  return h("header", { class: "cabeca" }, h("h1", {}, titulo), texto ? h("p", {}, texto) : null);
}

// ------------------------------------------------------------ pedido ao Claude
/* No computador, o botão abre o Claude Code na pasta do site; fora dele, abre o Claude na internet
   com um pedido que se basta, e a resposta entra pelo botão "Importar a resposta do Claude". */
function linkClaude(texto) {
  return LOCAL ? "claude://code/new?q=" + encodeURIComponent(texto) + "&folder=" + encodeURIComponent(S.claude.pasta)
               : "https://claude.ai/new?q=" + encodeURIComponent(texto);
}
const REGRAS_CLAUDE = "Regras: use só páginas oficiais (do próprio tribunal ou órgão) e abra cada uma antes de citar; não use a memória para número, data, relator ou resultado; "
  + "escreva com palavras próprias, em tom sóbrio e informativo, sem copiar trechos; deixe de fora processo em que a CAGEPA seja parte ou interessada; "
  + "se não houver nada novo, devolva a lista vazia. Responda com um único bloco de código JSON, sem texto dentro dele além dos dados, neste formato:";
function pedido(tipo, extra) {
  if (LOCAL) {
    const guia = S.claude.instrucoes;
    if (tipo === "jur") return `Atualize a jurisprudência do ${extra} no meu site pessoal. Siga o roteiro "Atualizar a jurisprudência de um tribunal" do arquivo ${guia}. Tribunal: ${extra}. Não publique nada: deixe o resultado na caixa de entrada do painel, como o roteiro explica, para a minha conferência.`;
    if (tipo === "novas") return `Busque novidades para o meu site pessoal. Siga o roteiro "Buscar novidades" do arquivo ${guia}. Não publique nada: deixe o resultado na caixa de entrada do painel, como o roteiro explica, para a minha conferência.`;
    if (tipo === "revisar") return `Revise o texto técnico "${extra.titulo}" do meu site pessoal (cópia de leitura em ${extra.arquivo}). Siga o roteiro "Revisar um texto técnico" do arquivo ${guia}. Não publique nada.`;
    return `Quero uma mudança no meu site pessoal. Leia antes o arquivo ${guia} (roteiro "Outras mudanças no site"). O pedido é: ${extra}`;
  }
  const materias = Object.entries(Gerador.MATERIAS).map(([chave, nome]) => `${chave} (${nome})`).join(", ");
  if (tipo === "jur") {
    const tenho = S.jurisprudencia.filter(j => j.tribunal === extra).map(j => j.classe_numero).join("; ") || "nenhum";
    return `Preciso atualizar a seção de jurisprudência do meu site profissional de advogado. Pesquise na internet julgados recentes do ${NOMES[extra] || extra} (${extra}), `
      + `de preferência dos últimos doze meses, sobre estas matérias: ${Object.values(Gerador.MATERIAS).join("; ")}. Traga até 8 que eu ainda não tenha, preferindo decisão colegiada e tese vinculante. `
      + `Já tenho: ${tenho}. ${REGRAS_CLAUDE}\n`
      + `{"tipo":"jurisprudencia","itens":[{"tribunal":"${extra}","classe_numero":"classe e número","orgao":"órgão julgador","relator":"Min. ou Cons. Nome","data_julgamento":"AAAA-MM-DD","data_publicacao":"AAAA-MM-DD ou vazio",`
      + `"tema":"título curto, sem ponto final","resumo":"três a cinco frases: o que se discutia, o que foi decidido e com que fundamento","materia":"uma destas chaves: ${materias}",`
      + `"url":"https://endereço da página oficial do julgado","fonte_lida":"o que você leu e em que dia","nota_interna":"o que devo conferir antes de publicar"}]}`;
  }
  const tenho = S.novidades.map(n => n.url).join(" ; ") || "nenhuma";
  return `Preciso de novidades para o meu site profissional de advogado. Pesquise na internet publicações dos últimos 30 dias sobre concessões, parcerias público-privadas, saneamento básico e contratações públicas, `
    + `em órgãos oficiais (ANA, Ministério das Cidades, BNDES, TCU, STF, STJ, TCE-PB, Governo da Paraíba) e na imprensa especializada. Traga até 6 que eu ainda não tenha. Já tenho: ${tenho}. ${REGRAS_CLAUDE}\n`
    + `{"tipo":"novidades","itens":[{"fonte":"nome do órgão ou veículo","data":"AAAA-MM-DD","titulo":"manchete como está na publicação original","url":"https://endereço da publicação","comentario":"uma ou duas frases suas sobre a relevância; pode ficar vazio"}]}`;
}
async function copiar(texto) {
  try { await navigator.clipboard.writeText(texto); avisar("Pedido copiado. Cole no Claude e envie."); }
  catch (e) { avisar("Não consegui copiar sozinho. Abra o Claude pelo botão.", true); }
}
/* Botão que abre o Claude com o pedido escrito, e o aviso do que fazer em seguida. */
function acoesClaude(rotulo, texto, chaveDica, classe) {
  const link = h("a", { class: "btn " + (classe || "latao"), href: linkClaude(texto), html: ICONE_CLAUDE, target: LOCAL ? null : "_blank", rel: LOCAL ? null : "noopener" });
  link.append(rotulo);
  link.addEventListener("click", () => { if (!sujo) { aberto.dica = chaveDica; setTimeout(desenhar, 400); } });
  return link;
}
function dicaClaude(texto) {
  if (LOCAL) return h("p", { class: "dica" }, "O Claude abriu com o pedido já escrito. Confirme a pasta, se ele perguntar, e aperte Enter. Quando ele terminar, volte aqui: o que ele trouxe entra sozinho no painel. Não abriu? ",
    h("button", { type: "button", onclick: () => copiar(texto) }, "Copiar o pedido"), " e cole em uma conversa nova do Claude.");
  return h("p", { class: "dica" }, "O Claude abriu em outra aba com o pedido já escrito: é só enviar. Quando ele responder, copie a resposta inteira, volte aqui e clique em ",
    h("button", { type: "button", onclick: abrirImportacao }, "Importar a resposta do Claude"), ". Não abriu? ",
    h("button", { type: "button", onclick: () => copiar(texto) }, "Copiar o pedido"), " e cole em uma conversa nova.");
}
function abrirImportacao() {
  const d = document.querySelector("[data-importar]"), texto = d.querySelector("textarea");
  texto.value = "";
  d.showModal();
  texto.focus();
}
function botaoImportar() {
  return LOCAL ? null : h("button", { class: "btn linha", type: "button", onclick: abrirImportacao }, "Importar a resposta do Claude");
}

// ------------------------------------------------------------ prévia do site
let previa = null;
function paginasGeradas() {
  return Gerador.gerar({ ...D.arquivos, textos: D.textos }, { endereco: ENDERECO });
}
function abrirPrevia(caminho) {
  previa = { paginas: paginasGeradas().paginas, atual: "" };
  document.querySelector("[data-previa]").hidden = false;
  document.body.classList.add("com-previa");
  mostrarPagina(caminho && previa.paginas[caminho] ? caminho : "index.html");
  document.querySelector("[data-previa-fechar]").focus();
}
function fecharPrevia() {
  document.querySelector("[data-previa]").hidden = true;
  document.body.classList.remove("com-previa");
  document.querySelector("[data-previa-quadro]").srcdoc = "";
  previa = null;
}
function mostrarPagina(caminho, ancora) {
  const quadro = document.querySelector("[data-previa-quadro]");
  const pasta = caminho.replace(/[^/]*$/, "");
  /* A página é a mesma que irá ao ar; aqui ela só ganha o endereço de onde buscar o visual. */
  const html = previa.paginas[caminho]
    .replace('<script>document.documentElement.classList.add("js")</script>', "")
    .replace(/<html([^>]*)>/, '<html$1 class="js">')
    .replace("<head>", `<head><base href="${RAIZ_SITE + pasta}">`);
  previa.atual = caminho;
  document.querySelector("[data-previa-onde]").textContent = caminho === "index.html" ? "Página inicial" : "/" + pasta;
  quadro.onload = () => {
    const doc = quadro.contentDocument;
    if (!doc || !previa) return;
    doc.addEventListener("click", ev => {
      const a = ev.target.closest && ev.target.closest("a[href]");
      if (!a) return;
      ev.preventDefault();
      let url;
      try { url = new URL(a.href); } catch (e) { return; }
      if (!url.href.startsWith(RAIZ_SITE)) {
        if (/^https?:$/.test(url.protocol)) window.open(url.href, "_blank", "noopener");
        else avisar("Na prévia, este link não abre. No site ele funciona normalmente.");
        return;
      }
      let rel = url.pathname.slice(new URL(RAIZ_SITE).pathname.length);
      if (rel === "" || rel.endsWith("/")) rel += "index.html";
      const alvo = decodeURIComponent(url.hash.slice(1));
      if (rel === previa.atual) {
        const no = alvo && doc.getElementById(alvo);
        if (no) no.scrollIntoView({ behavior: "smooth" }); else quadro.contentWindow.scrollTo({ top: 0, behavior: "smooth" });
      } else if (previa.paginas[rel]) mostrarPagina(rel, alvo);
      else avisar(rel.startsWith("restrito/") ? "Este link leva à área restrita, onde você já está." : "Esta página ainda não existe na prévia.");
    });
    const no = ancora && doc.getElementById(ancora);
    if (no) no.scrollIntoView();
  };
  quadro.srcdoc = html;
}

// ------------------------------------------------------------ documento do Word
/* Lê um .docx (um zip com XML dentro) e devolve o texto no formato do campo: títulos, listas, negrito e itálico. */
async function docxParaTexto(bytes) {
  const erro = new Falha("Não consegui ler o arquivo. Ele precisa ser um documento do Word no formato .docx.");
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let fim = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 66000); i--) if (dv.getUint32(i, true) === 0x06054b50) { fim = i; break; }
  if (fim < 0) throw erro;
  let pos = dv.getUint32(fim + 16, true), xml = null;
  for (let n = dv.getUint16(fim + 10, true); n > 0 && pos + 46 <= bytes.length; n--) {
    if (dv.getUint32(pos, true) !== 0x02014b50) throw erro;
    const metodo = dv.getUint16(pos + 10, true), comprimido = dv.getUint32(pos + 20, true), tamanho = dv.getUint32(pos + 24, true);
    const nNome = dv.getUint16(pos + 28, true), nExtra = dv.getUint16(pos + 30, true), nComentario = dv.getUint16(pos + 32, true), local = dv.getUint32(pos + 42, true);
    const nome = new TextDecoder().decode(bytes.subarray(pos + 46, pos + 46 + nNome));
    if (nome === "word/document.xml") {
      if (tamanho > 20 * 1024 * 1024) throw new Falha("O arquivo do Word é grande demais para importar por aqui.");
      const inicio = local + 30 + dv.getUint16(local + 26, true) + dv.getUint16(local + 28, true);
      const dados = bytes.subarray(inicio, inicio + comprimido);
      try { xml = new TextDecoder().decode(metodo === 0 ? dados : await passarFluxo(dados, new DecompressionStream("deflate-raw"))); }
      catch (e) { throw erro; }
      break;
    }
    pos += 46 + nNome + nExtra + nComentario;
  }
  if (xml === null) throw erro;
  const doc = new DOMParser().parseFromString(xml, "application/xml");
  if (doc.querySelector("parsererror")) throw erro;
  const W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
  const filho = (no, nome) => no && [...no.children].find(c => c.namespaceURI === W && c.localName === nome);
  const blocos = [];
  for (const p of doc.getElementsByTagNameNS(W, "p")) {
    const trechos = [];   // [marca, texto]; pedaços vizinhos com o mesmo destaque viram um só
    for (const r of p.getElementsByTagNameNS(W, "r")) {
      let trecho = "";
      for (const t of r.children) {
        if (t.namespaceURI !== W) continue;
        if (t.localName === "t") trecho += t.textContent; else if (t.localName === "tab") trecho += "\t"; else if (t.localName === "br") trecho += "\n";
      }
      if (!trecho) continue;
      const props = filho(r, "rPr");
      const ligado = nome => { const m = filho(props, nome); return !!m && !["0", "false"].includes(m.getAttributeNS(W, "val")); };
      const marca = ligado("b") ? "**" : (ligado("i") ? "*" : "");
      if (trechos.length && (trechos[trechos.length - 1][0] === marca || !trecho.trim())) trechos[trechos.length - 1][1] += trecho;
      else trechos.push([marca, trecho]);
    }
    const partes = trechos.map(([marca, trecho]) => {
      const miolo = trecho.trim();   // os espaços ficam fora das marcas, senão o destaque não é reconhecido
      return marca && miolo ? trecho.slice(0, trecho.length - trecho.trimStart().length) + marca + miolo + marca + trecho.slice(trecho.trimEnd().length) : trecho;
    });
    const linha = partes.join("").replace(/\n/g, " ").replace(/[ \t]+/g, " ").trim();
    if (!linha) continue;
    const pPr = filho(p, "pPr"), estilo = filho(pPr, "pStyle");
    const titulo = /^(heading|t[ií]tulo|ttulo)\s*([1-6])/i.exec(estilo ? estilo.getAttributeNS(W, "val") || "" : "");
    if (titulo) blocos.push((Number(titulo[2]) >= 3 ? "### " : "## ") + linha.replace(/\*/g, ""));
    else if (filho(pPr, "numPr")) blocos.push("- " + linha);
    else blocos.push(linha);
  }
  return blocos.map((b, i) => (i ? (b.startsWith("- ") && blocos[i - 1].startsWith("- ") ? "\n" : "\n\n") : "") + b).join("");
}
async function passarFluxo(bytes, fluxo) {
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(fluxo)).arrayBuffer());
}

// ------------------------------------------------------------ jurisprudência
function situacao(j) {
  if (j.publicar !== false) return (j.url && j.resumo) ? ["no-site", "No site"] : ["aguarda", "Incompleto"];
  return j.novo ? ["aguarda", "Aguardando conferência"] : ["guardado", "Guardado"];
}
function chaveJur(j) { return j.tribunal + "|" + j.classe_numero; }

function vistaJur() {
  const caixa = h("div", {}, cabeca("Jurisprudência", LOCAL
    ? "O botão ao lado de cada tribunal abre o Claude com o pedido de atualização já escrito. O que ele encontrar fica aqui aguardando a sua conferência e só entra no site quando você marcar e publicar."
    : "O botão ao lado de cada tribunal abre o Claude com o pedido de busca já escrito. A resposta dele entra pelo botão “Importar a resposta do Claude” e fica aqui aguardando a sua conferência."));
  if (!LOCAL) caixa.append(h("div", { class: "acoes", style: "margin-bottom:1.2rem" }, botaoImportar()));
  const tribunais = [...S.tribunais];
  for (const j of S.jurisprudencia) if (!tribunais.includes(j.tribunal)) tribunais.push(j.tribunal);
  for (const t of tribunais) caixa.append(blocoTribunal(t));
  return caixa;
}
function blocoTribunal(t) {
  const peso = j => (situacao(j)[0] === "aguarda" ? 0 : 1);
  const itens = S.jurisprudencia.filter(j => j.tribunal === t)
    .sort((a, b) => peso(a) - peso(b) || (b.data_julgamento || b.data_publicacao || "").localeCompare(a.data_julgamento || a.data_publicacao || ""));
  const conta = { "no-site": 0, "aguarda": 0, "guardado": 0 };
  for (const j of itens) conta[situacao(j)[0]]++;
  const partes = [];
  if (conta["no-site"]) partes.push(`${conta["no-site"]} no site`);
  if (conta["aguarda"]) partes.push(`${conta["aguarda"]} aguardando conferência`);
  if (conta["guardado"]) partes.push(`${conta["guardado"]} ${conta["guardado"] === 1 ? "guardado" : "guardados"}`);
  const texto = pedido("jur", t);
  const bloco = h("section", { class: "cartao" },
    h("div", { class: "tribunal-topo" },
      h("div", { class: "tribunal-nome" },
        h("span", { class: "etiqueta", style: `--cor:${CORES[t] || "var(--tce)"}` }, t),
        h("div", {}, h("h2", {}, NOMES[t] || t), h("p", {}, partes.join(", ") || "Nenhum julgado ainda"))),
      h("div", { class: "acoes" }, acoesClaude(LOCAL ? "Atualizar com o Claude" : "Buscar com o Claude", texto, "jur:" + t))),
    aberto.dica === "jur:" + t ? dicaClaude(texto) : null);
  const lista = h("div", { class: "lista" });
  if (!itens.length) lista.append(h("p", { class: "vazio" }, "Ainda não há julgados deste tribunal. Use o botão acima para pedir a primeira busca."));
  for (const j of itens) lista.append(itemJur(j));
  bloco.append(lista);
  return bloco;
}
function itemJur(j) {
  const [classe, rotulo] = situacao(j);
  const tema = h("input", { type: "text", value: j.tema || "", required: true });
  const resumo = h("textarea", { rows: 7, required: true }); resumo.value = j.resumo || "";
  const obs = h("textarea", { rows: 2 }); obs.value = j.observacao_publica || "";
  const materia = h("select", {}, Object.entries(S.materias).map(([v, r]) => h("option", { value: v }, r)));
  materia.value = j.materia || Object.keys(S.materias)[0];
  const publicar = h("input", { type: "checkbox", checked: j.publicar !== false });
  const fatos = [];
  if (j.orgao || j.relator) fatos.push(h("span", {}, h("b", {}, j.orgao || ""), j.orgao && j.relator ? ", " : "", j.relator ? "rel. " + j.relator : ""));
  const datas = [j.data_julgamento ? "julgamento em " + dataBr(j.data_julgamento) : "", j.data_publicacao ? "publicação em " + dataBr(j.data_publicacao) : ""].filter(Boolean).join("; ");
  if (datas) fatos.push(h("span", {}, datas.charAt(0).toUpperCase() + datas.slice(1)));
  if (j.fonte_lida) fatos.push(h("span", {}, "Fonte consultada: " + j.fonte_lida));
  fatos.push(j.url ? h("a", { href: j.url, target: "_blank", rel: "noopener" }, "Abrir a fonte oficial") : h("span", {}, "Sem link para a fonte oficial: este julgado não pode ir ao site."));
  const id = { tribunal: j.tribunal, classe_numero: j.classe_numero };
  const formulario = h("form", {
    onsubmit: async ev => {
      ev.preventDefault();
      const ok = await executar(ev.submitter, () => api("/api/jur/salvar", { ...id, campos: {
        tema: tema.value, resumo: resumo.value, observacao_publica: obs.value, materia: materia.value, publicar: publicar.checked } }),
        publicar.checked ? "Salvo. O julgado aparece na prévia e vai ao ar na próxima publicação." : "Salvo. O julgado fica guardado, fora do site.");
      if (ok) { aberto.jur = chaveJur(j); await recarregar(); }
    } },
    h("div", { class: "fatos" }, fatos),
    j.nota_interna ? h("p", { class: "nota" }, "Anotação da pesquisa (não aparece no site): " + j.nota_interna) : null,
    campo("Título do cartão", tema),
    campo("Resumo", resumo, "Escrito a partir da fonte oficial. Confira com o inteiro teor antes de marcar para o site."),
    h("div", { class: "duas" },
      campo("Observação que aparece no site (opcional)", obs),
      campo("Matéria", materia)),
    h("label", { class: "marcar" }, publicar, h("span", {}, "Mostrar no site. Marque só depois de conferir o resumo na fonte oficial.")),
    h("div", { class: "acoes" },
      h("button", { class: "btn agua", type: "submit" }, "Salvar"),
      h("button", { class: "btn perigo", type: "button", onclick: async ev => {
        if (!await confirmar("Excluir este julgado?", `${j.classe_numero} sai do painel e, na próxima publicação, do site.`, "Excluir")) return;
        if (await executar(ev.currentTarget, () => api("/api/jur/excluir", id), "Julgado excluído.")) await recarregar();
      } }, "Excluir")));
  return h("details", { class: "item", open: aberto.jur === chaveJur(j),
      ontoggle: ev => { if (ev.currentTarget.open) aberto.jur = chaveJur(j); else if (aberto.jur === chaveJur(j)) aberto.jur = null; } },
    h("summary", {}, h("span", { class: "item-numero" }, j.classe_numero), h("span", { class: "item-tema" }, j.tema || ""),
      h("span", {}, h("span", { class: "item-data" }, dataBr(j.data_julgamento || j.data_publicacao) + " "), h("span", { class: "estado " + classe }, rotulo))),
    h("div", { class: "item-corpo" }, formulario));
}

// ------------------------------------------------------------ textos técnicos e obras
function vistaTextos() {
  const caixa = h("div", {}, cabeca("Textos técnicos",
    "Escreva aqui ou traga um documento do Word. Cada texto vira uma página do site, ligada à seção Publicações."));
  if (aberto.texto !== null) { caixa.append(editorTexto(aberto.texto)); return caixa; }
  caixa.append(h("div", { class: "acoes", style: "margin-bottom:1.2rem" },
    h("button", { class: "btn latao", type: "button", onclick: () => { aberto.texto = ""; desenhar(); } }, "Novo texto")));
  const lista = h("ul", { class: "cartao linhas" });
  if (!S.textos.length) lista.append(h("li", {}, h("p", {}, "Ainda não há textos. Comece pelo botão “Novo texto”.")));
  for (const t of S.textos) {
    lista.append(h("li", {},
      h("div", {}, h("h3", {}, t.titulo), h("p", {}, `${t.tipo || "Texto técnico"}, ${dataBr(t.data)} `, h("span", { class: "estado " + (t.publicar ? "no-site" : "guardado") }, t.publicar ? "No site" : "Rascunho"))),
      h("button", { class: "btn linha", type: "button", onclick: () => { aberto.texto = t.slug; desenhar(); } }, "Abrir")));
  }
  caixa.append(lista);

  caixa.append(h("h2", { class: "sub" }, "Obras"));
  caixa.append(h("p", { class: "ajuda", style: "margin-bottom:.9rem" }, "Livros e manuais aparecem só com capa, título e descrição. O arquivo da obra não é distribuído pelo site."));
  const obras = h("div", { class: "cartao" }, h("div", { class: "lista", style: "border-top:0" }));
  if (!S.obras.length) obras.firstChild.append(h("p", { class: "vazio" }, "Nenhuma obra cadastrada."));
  S.obras.forEach((o, i) => obras.firstChild.append(itemObra(o, i)));
  caixa.append(obras);
  return caixa;
}
function itemObra(o, i) {
  const titulo = h("input", { type: "text", value: o.titulo || "", required: true });
  const tipo = h("input", { type: "text", value: o.tipo || "" });
  const ano = h("input", { type: "text", value: o.ano || "", inputmode: "numeric" });
  const desc = h("textarea", { rows: 4 }); desc.value = o.descricao || "";
  const nota = h("textarea", { rows: 2 }); nota.value = o.nota || "";
  const publicar = h("input", { type: "checkbox", checked: o.publicar !== false });
  return h("details", { class: "item" },
    h("summary", {}, h("span", { class: "item-numero" }, o.tipo || "Obra"), h("span", { class: "item-tema" }, o.titulo),
      h("span", { class: "estado " + (o.publicar !== false ? "no-site" : "guardado") }, o.publicar !== false ? "No site" : "Guardada")),
    h("div", { class: "item-corpo" },
      h("form", { onsubmit: async ev => {
          ev.preventDefault();
          if (await executar(ev.submitter, () => api("/api/obra/salvar", { indice: i, titulo: titulo.value, tipo: tipo.value, ano: ano.value,
            descricao: desc.value, nota: nota.value, publicar: publicar.checked }), "Obra salva.")) await recarregar();
        } },
        o.pendencia ? h("p", { class: "nota" }, "Para decidir antes de mostrar (não aparece no site): " + o.pendencia) : null,
        campo("Título", titulo),
        h("div", { class: "duas" }, campo("Tipo", tipo), campo("Ano", ano)),
        campo("Descrição", desc),
        campo("Nota de rodapé da obra (opcional)", nota, "Por exemplo: coautoria, edição ou como obter um exemplar."),
        h("label", { class: "marcar" }, publicar, h("span", {}, "Mostrar no site")),
        h("div", { class: "acoes" }, h("button", { class: "btn agua", type: "submit" }, "Salvar")))));
}
function editorTexto(slug) {
  const t = S.textos.find(x => x.slug === slug) || {};
  const novo = !t.slug;
  const titulo = h("input", { type: "text", value: t.titulo || "", required: true });
  const tipo = h("select", {}, ["Texto técnico", "Artigo", "Comentário de jurisprudência", "Nota"].map(v => h("option", {}, v)));
  if (t.tipo && ![...tipo.options].some(o => o.value === t.tipo)) tipo.append(h("option", {}, t.tipo));
  tipo.value = t.tipo || "Texto técnico";
  const data = h("input", { type: "date", value: t.data || hoje() });
  const resumo = h("textarea", { rows: 2 }); resumo.value = t.resumo || "";
  const corpo = h("textarea", { class: "corpo", required: true });
  corpo.value = novo ? "" : (D.textos[t.slug] || "").replace(/\n+$/, "");
  const publicar = h("input", { type: "checkbox", checked: !!t.publicar });
  const arquivo = h("input", { type: "file", accept: ".docx", hidden: true,
    oncancel: () => { pausa = false; },
    onchange: async ev => {
      const antes = sujo;
      try {
        const f = ev.target.files[0];
        ev.target.value = "";
        if (!f) return;
        if (corpo.value.trim() && !await confirmar("Trocar o texto atual?", "O conteúdo do documento do Word vai substituir o que está escrito no campo.", "Trocar")) return;
        const r = await executar(null, async () => docxParaTexto(new Uint8Array(await f.arrayBuffer())), "Documento trazido. Confira os títulos e as listas antes de salvar.");
        if (r !== null && r !== true) { corpo.value = r; if (!titulo.value) titulo.value = f.name.replace(/\.docx$/i, ""); sujo = true; }
        else sujo = antes;
      } finally { pausa = false; }
    } });
  const voltar = async () => {
    if (sujo && !await confirmar("Sair sem salvar?", "As mudanças deste texto ainda não foram salvas.", "Sair sem salvar")) return;
    sujo = false; aberto.texto = null; desenhar();
  };
  const revisao = novo || !LOCAL ? null : pedido("revisar", { titulo: t.titulo, arquivo: S.claude.pasta_textos + "\\" + t.slug + ".md" });
  return h("div", { class: "cartao miolo" },
    h("form", { onsubmit: async ev => {
        ev.preventDefault();
        const r = await executar(ev.submitter, () => api("/api/texto/salvar", { slug: t.slug || "", titulo: titulo.value, tipo: tipo.value, data: data.value,
          resumo: resumo.value, corpo: corpo.value, publicar: publicar.checked }),
          publicar.checked ? "Texto salvo. Ele aparece na prévia e vai ao ar na próxima publicação." : "Texto salvo como rascunho, fora do site.");
        if (r) { aberto.texto = r.slug; await recarregar(); }
      } },
      h("div", { class: "acoes" }, h("button", { class: "btn linha", type: "button", onclick: voltar }, "Voltar para a lista")),
      campo("Título", titulo),
      h("div", { class: "duas tres" }, campo("Resumo de uma ou duas frases", resumo, "Aparece no cartão do texto e no cabeçalho da página."), campo("Tipo", tipo), campo("Data", data)),
      campo("Texto", corpo),
      h("p", { class: "ajuda" }, "Parágrafos separados por uma linha em branco. Título de seção: ", h("code", {}, "## Título"), ". Negrito: ", h("code", {}, "**assim**"),
        ". Itálico: ", h("code", {}, "*assim*"), ". Lista: linhas começando por ", h("code", {}, "- "), ". Link: ", h("code", {}, "[texto](https://endereço)"), ". Citação: linha começando por ", h("code", {}, "> "), "."),
      h("div", { class: "acoes" }, arquivo,
        h("button", { class: "btn linha", type: "button", onclick: () => { pausa = true; arquivo.click(); } }, "Trazer de um documento do Word"),
        revisao ? acoesClaude("Pedir revisão ao Claude", revisao, "texto", "linha") : null),
      aberto.dica === "texto" && revisao ? dicaClaude(revisao) : null,
      h("label", { class: "marcar" }, publicar, h("span", {}, "Mostrar no site. Desmarcado, o texto fica como rascunho só no painel.")),
      h("div", { class: "acoes" },
        h("button", { class: "btn agua", type: "submit" }, "Salvar"),
        !novo && t.publicar ? h("button", { class: "btn linha", type: "button", onclick: () => abrirPrevia(`publicacoes/${t.slug}/index.html`) }, "Ver na prévia") : null,
        !novo ? h("button", { class: "btn perigo", type: "button", onclick: async ev => {
          if (!await confirmar("Excluir este texto?", "O texto sai do painel e, na próxima publicação, do site.", "Excluir")) return;
          if (await executar(ev.currentTarget, () => api("/api/texto/excluir", { slug: t.slug }), "Texto excluído.")) { aberto.texto = null; await recarregar(); }
        } }, "Excluir") : null)));
}

// ------------------------------------------------------------ conteúdo do site
function vistaConteudo() {
  const p = S.perfil;
  const resumo = h("textarea", { rows: 3 }); resumo.value = p.resumo || "";
  const apresentacao = h("textarea", { rows: 9 }); apresentacao.value = (p.apresentacao || []).join("\n\n");
  const email = h("input", { type: "email", value: p.email || "", required: true });
  const cidade = h("input", { type: "text", value: p.cidade || "" });
  const instagram = h("input", { type: "text", value: p.instagram === undefined ? Gerador.INSTAGRAM_PADRAO : p.instagram, placeholder: "nome de usuário, sem o @" });
  const medicao = h("input", { type: "text", value: p.medicao || "", placeholder: "código da conta" });
  const areas = h("div", { style: "display:grid;gap:.8rem" });
  const linhaArea = a => {
    const titulo = h("input", { type: "text", value: a.titulo || "", "data-area-titulo": true, "aria-label": "Nome da área" });
    const texto = h("textarea", { rows: 2, "data-area-texto": true, "aria-label": "Descrição da área" }); texto.value = a.texto || "";
    const caixa = h("div", { class: "area", "data-icone": a.icone || "" },
      h("div", { class: "area-topo" }, h("span", { class: "rotulo", style: "font-weight:600" }, "Área de atuação"),
        h("button", { class: "btn perigo", type: "button", style: "min-height:2rem;padding:.2rem .6rem", onclick: () => { caixa.remove(); sujo = true; } }, "Remover")),
      titulo, texto);
    return caixa;
  };
  (p.areas || []).forEach(a => areas.append(linhaArea(a)));
  const caixa = h("div", {}, cabeca("Conteúdo do site", "Os textos da página inicial. Depois de salvar, confira na prévia; a mudança vai ao ar na próxima publicação."),
    h("div", { class: "cartao miolo" },
      h("form", { onsubmit: async ev => {
          ev.preventDefault();
          const lista = [...areas.children].map(c => ({ icone: c.dataset.icone, titulo: c.querySelector("[data-area-titulo]").value, texto: c.querySelector("[data-area-texto]").value }));
          if (await executar(ev.submitter, () => api("/api/perfil", { resumo: resumo.value, apresentacao: apresentacao.value, email: email.value, cidade: cidade.value, instagram: instagram.value, medicao: medicao.value, areas: lista }),
            "Conteúdo salvo. Veja o resultado na prévia.")) await recarregar();
        } },
        campo("Frase de abertura, sob o nome", resumo),
        campo("Apresentação", apresentacao, "Separe os parágrafos por uma linha em branco. O primeiro aparece em destaque."),
        h("div", { class: "campo" }, h("span", { class: "rotulo" }, "Áreas de atuação"), areas,
          h("div", { class: "acoes" }, h("button", { class: "btn linha", type: "button", onclick: () => { areas.append(linhaArea({ icone: "documento" })); sujo = true; } }, "Acrescentar área"))),
        h("div", { class: "duas" }, campo("E-mail de contato", email), campo("Cidade", cidade)),
        h("div", { class: "duas" },
          campo("Instagram", instagram, "Aparece no contato e no rodapé. Deixe em branco para não mostrar."),
          campo("Medição de visitas", medicao, "Código da conta no GoatCounter (goatcounter.com), serviço que conta visitas sem cookies. Em branco, o site não mede nada.")),
        h("div", { class: "acoes" }, h("button", { class: "btn agua", type: "submit" }, "Salvar")))),
    h("h2", { class: "sub" }, "Outras mudanças"));
  if (!LOCAL) {
    caixa.append(h("p", { class: "ajuda" }, "Imagens, seções novas e mudanças de visual são feitas no seu computador, pelo atalho “Painel do site”, onde o Claude trabalha direto nos arquivos do site."));
    return caixa;
  }
  const livre = h("textarea", { rows: 3, placeholder: "Por exemplo: trocar a foto da capa, incluir uma seção de palestras, mudar a ordem das seções." });
  const linkLivre = h("a", { class: "btn linha", href: "#", html: ICONE_CLAUDE });
  linkLivre.append("Pedir ao Claude");
  linkLivre.addEventListener("click", ev => {
    if (!livre.value.trim()) { ev.preventDefault(); avisar("Escreva primeiro o que você quer mudar.", true); livre.focus(); return; }
    linkLivre.href = linkClaude(pedido("livre", livre.value.trim()));
  });
  caixa.append(h("div", { class: "cartao miolo" },
    h("div", { style: "display:grid;gap:.9rem" },
      campo("O que você quer mudar?", livre, "Para o que não tem campo aqui: imagens, seções novas, visual. O Claude abre com o pedido escrito e faz a mudança nos arquivos do site."),
      h("div", { class: "acoes" }, linkLivre, h("button", { class: "btn linha", type: "button", onclick: () => livre.value.trim() ? copiar(pedido("livre", livre.value.trim())) : avisar("Escreva primeiro o que você quer mudar.", true) }, "Copiar o pedido")))));
  return caixa;
}

// ------------------------------------------------------------ novidades
function vistaNovas() {
  const texto = pedido("novas");
  const caixa = h("div", {}, cabeca("Novidades", "Notícias da imprensa e dos órgãos do setor. O site mostra só a manchete, a fonte e o link, com um comentário seu. O texto da notícia não é copiado."));
  caixa.append(h("div", { class: "acoes", style: "margin-bottom:1.2rem" },
    h("button", { class: "btn latao", type: "button", onclick: () => { aberto.nova = "nova"; desenhar(); } }, "Nova novidade"),
    acoesClaude("Buscar novidades com o Claude", texto, "novas", "linha"), botaoImportar()));
  if (aberto.dica === "novas") caixa.append(h("div", { class: "cartao", style: "margin-bottom:1.2rem;padding-top:1.1rem" }, dicaClaude(texto)));
  if (aberto.nova === "nova") caixa.append(h("div", { class: "cartao miolo", style: "margin-bottom:1.3rem" }, formNova({}, null)));
  const lista = h("div", { class: "cartao" }, h("div", { class: "lista", style: "border-top:0" }));
  if (!S.novidades.length) lista.firstChild.append(h("p", { class: "vazio" }, "Nenhuma novidade ainda. Enquanto a lista estiver vazia, a seção não aparece no site."));
  S.novidades.forEach((n, i) => {
    const naoMostra = n.publicar === false;
    lista.firstChild.append(h("details", { class: "item", open: aberto.nova === i,
        ontoggle: ev => { if (ev.currentTarget.open) aberto.nova = i; else if (aberto.nova === i) aberto.nova = null; } },
      h("summary", {}, h("span", { class: "item-numero" }, n.fonte), h("span", { class: "item-tema" }, n.titulo),
        h("span", {}, h("span", { class: "item-data" }, dataBr(n.data) + " "), h("span", { class: "estado " + (naoMostra ? "aguarda" : "no-site") }, naoMostra ? "Aguardando conferência" : "No site"))),
      h("div", { class: "item-corpo" }, formNova(n, i))));
  });
  caixa.append(lista);
  return caixa;
}
function formNova(n, indice) {
  const titulo = h("input", { type: "text", value: n.titulo || "", required: true });
  const fonte = h("input", { type: "text", value: n.fonte || "", required: true, placeholder: "Por exemplo: ANA, TCU, Valor Econômico" });
  const url = h("input", { type: "url", value: n.url || "", required: true, placeholder: "https://" });
  const data = h("input", { type: "date", value: n.data || hoje() });
  const comentario = h("textarea", { rows: 3 }); comentario.value = n.comentario || "";
  const publicar = h("input", { type: "checkbox", checked: n.publicar !== false });
  return h("form", { onsubmit: async ev => {
      ev.preventDefault();
      if (await executar(ev.submitter, () => api("/api/novidade/salvar", { indice, titulo: titulo.value, fonte: fonte.value, url: url.value, data: data.value,
        comentario: comentario.value, publicar: publicar.checked }), "Novidade salva.")) { aberto.nova = null; await recarregar(); }
    } },
    campo("Manchete", titulo, "Como está na publicação original."),
    h("div", { class: "duas tres" }, campo("Link da publicação original", url), campo("Fonte", fonte), campo("Data", data)),
    campo("Seu comentário (opcional)", comentario, "Com as suas palavras: por que a notícia importa para a área."),
    n.url ? h("p", {}, h("a", { href: n.url, target: "_blank", rel: "noopener" }, "Abrir a publicação original")) : null,
    h("label", { class: "marcar" }, publicar, h("span", {}, "Mostrar no site")),
    h("div", { class: "acoes" },
      h("button", { class: "btn agua", type: "submit" }, "Salvar"),
      indice === null ? h("button", { class: "btn linha", type: "button", onclick: () => { sujo = false; aberto.nova = null; desenhar(); } }, "Cancelar")
        : h("button", { class: "btn perigo", type: "button", onclick: async ev => {
          if (!await confirmar("Excluir esta novidade?", "Ela sai do painel e, na próxima publicação, do site.", "Excluir")) return;
          if (await executar(ev.currentTarget, () => api("/api/novidade/excluir", { indice }), "Novidade excluída.")) { aberto.nova = null; await recarregar(); }
        } }, "Excluir")));
}

// ------------------------------------------------------------ chave do GitHub e senha
let TOKEN = "";               // chave do GitHub em uso nesta página (nunca é escrita na tela)
let sincronizando = false;    // há uma conferência com o repositório em andamento
let trocandoChave = false;
function criarGH(token) {
  TOKEN = token;
  GH = Cofre.criarGitHub({ api: LOCAL ? SESSAO.api : API_SITE, repositorio, token });
}
function guardarSessao() {
  sessionStorage.setItem("restrito", JSON.stringify({ token: TOKEN, mestra: Cofre.b64(MESTRA) }));
}
function segredosCifrados(chave, token) {
  return Cofre.cifrar(chave, Cofre.bytes(JSON.stringify({ token, repositorio })), "segredos-v1");
}
/* Confere a chave nova com o GitHub e passa a usá-la: neste computador (guardada pelo Windows) e no cofre do site. */
async function adotarChave(valor) {
  const novo = Cofre.criarGitHub({ api: LOCAL ? SESSAO.api : API_SITE, repositorio, token: valor });
  let vence = "";
  if (LOCAL) vence = (await local("/api/token/guardar", { token: valor })).vence || "";
  else {
    try { await novo.pedir("GET", "/repos/" + repositorio); }
    catch (e) {
      if (e.status === 401) throw new Falha("O GitHub não reconheceu esta chave. Se você gerou outra depois, a anterior deixou de valer: copie a mais recente e cole de novo.");
      if (e.status === 404) throw new Falha("A chave é válida, mas não alcança o repositório do site. No GitHub, em “Repository access”, escolha o repositório do site.");
      throw e;
    }
  }
  if (CHAVE_MESTRA && D) await novo.gravarDado("segredos.bin", await segredosCifrados(CHAVE_MESTRA, valor), await novo.shaDado("segredos.bin"), "Chave de acesso renovada");
  GH = novo;
  TOKEN = valor;
  if (LOCAL) SESSAO.token = valor; else if (MESTRA) guardarSessao();
  if (D && vence !== (D.config.chave_vence || "")) {
    D.config.chave_vence = vence;
    try { await salvar("Validade da chave de acesso"); } catch (e) { /* fica para o próximo salvamento */ }
  }
}
/* Campo onde a chave é colada. Ela é conferida e guardada na hora; o valor nunca aparece na tela. */
function caixaChave(depois) {
  const token = h("input", { id: "campo-chave", type: "password", autocomplete: "off", spellcheck: "false", placeholder: "Clique aqui e aperte Ctrl+V" });
  const estado = h("p", { class: "resultado", hidden: true, role: "status" });
  const dizer = (texto, falha) => { estado.textContent = texto; estado.classList.toggle("falha", !!falha); estado.hidden = false; };
  let guardando = false;
  async function guardar(valor) {
    if (guardando) return;
    valor = (valor || "").trim();
    token.value = "";
    if (!/^(github_pat_|gh[pousr]_)[A-Za-z0-9_]{20,}$/.test(valor)) {
      dizer("O que foi colado não é a chave do GitHub. Na aba do GitHub, clique no ícone de copiar ao lado da chave e cole aqui de novo.", true);
      return;
    }
    if (valor.startsWith("github_pat_") && valor.length < 93) {   // a chave deste tipo tem 93 caracteres
      dizer("A chave veio incompleta: faltam caracteres. Na aba do GitHub, use o ícone de copiar ao lado da chave, em vez de selecionar o texto, e cole aqui de novo.", true);
      return;
    }
    guardando = true;
    token.disabled = true;
    dizer("Conferindo a chave com o GitHub…");
    try { await adotarChave(valor); aoColarChave = null; await depois(); }
    catch (e) { token.disabled = false; dizer(mensagemDe(e), true); }
    finally { guardando = false; }
  }
  aoColarChave = guardar;   // vale para Ctrl+V em qualquer ponto da tela
  token.addEventListener("input", () => { if (token.value.trim().length >= 40) guardar(token.value); });
  return [
    h("div", { class: "colar" },
      h("label", { for: "campo-chave" }, "Cole a chave aqui"),
      token,
      h("small", {}, "Clique no campo, ou em qualquer ponto desta tela, e aperte Ctrl+V. A chave é conferida com o GitHub e guardada sem mais nenhum clique.")),
    estado,
    h("details", { class: "como" }, h("summary", {}, "Como conseguir a chave no GitHub"),
      h("ol", {},
        h("li", {}, "Abra ", h("a", { href: "https://github.com/settings/personal-access-tokens/new", target: "_blank", rel: "noopener" }, "a página de chaves do GitHub"), " (tela em inglês), já com a sua conta."),
        h("li", {}, "Em “Token name”, escreva Painel do site. Em “Expiration”, escolha o prazo (ao vencer, é só criar outra)."),
        h("li", {}, "Em “Repository access”, marque “Only select repositories” e escolha " + repositorio.split("/")[1] + "."),
        h("li", {}, "Em “Permissions”, “Repository permissions”, ponha “Contents” em “Read and write”. Não marque mais nada."),
        h("li", {}, "Clique em “Generate token”, copie a chave pelo ícone ao lado dela e cole no campo acima."),
        h("li", {}, "Se a chave já existe e só falta um valor novo, abra ", h("a", { href: "https://github.com/settings/personal-access-tokens", target: "_blank", rel: "noopener" }, "a lista de chaves"), ", clique no nome dela e em “Regenerate token”.")))];
}
/* Refaz o cofre com e-mail e senha novos: chave mestra nova, tudo cifrado de novo, ramo de dados sem histórico. */
async function refazerCofre(email, senha, mensagem) {
  const mestra = Cofre.aleatorio(32), chave = await Cofre.chaveAes(mestra);
  D.salvo_em = new Date().toISOString();
  await GH.recriarDados({
    "cofre.json": Cofre.bytes(JSON.stringify(await Cofre.criarCofre(email, senha, mestra), null, 1) + "\n"),
    "segredos.bin": await segredosCifrados(chave, TOKEN),
    "conteudo.bin": await Cofre.empacotar(chave, D, "conteudo-v1"),
  }, mensagem);
  MESTRA = mestra;
  CHAVE_MESTRA = chave;
  if (LOCAL) { await local("/api/local/mestra", { mestra: Cofre.b64(mestra) }); SESSAO.mestra = Cofre.b64(mestra); }
  else guardarSessao();
  await carregarConteudo();
}
function formSenha(rotulo, aoEnviar, nome) {
  const email = h("input", { type: "email", required: true, autocomplete: "username", id: "senha-email" });
  const senha = h("input", { type: "password", required: true, autocomplete: "new-password", id: "senha-nova" });
  const repete = h("input", { type: "password", required: true, autocomplete: "new-password", id: "senha-repete" });
  const parecer = h("small", { role: "status" }, "Use uma frase de quatro ou cinco palavras que só você conheça, com pelo menos 16 caracteres.");
  const ver = h("input", { type: "checkbox", onchange: () => { senha.type = repete.type = ver.checked ? "text" : "password"; } });
  senha.addEventListener("input", () => {
    const problema = Cofre.avaliarSenha(senha.value, email.value, nome);
    parecer.textContent = problema || "Senha aceita.";
    parecer.classList.toggle("bom", !problema);
  });
  return h("form", { onsubmit: async ev => {
      ev.preventDefault();
      const problema = Cofre.avaliarSenha(senha.value, email.value, nome);
      if (problema) { avisar(problema, true); senha.focus(); return; }
      if (Cofre.normalizarSenha(senha.value) !== Cofre.normalizarSenha(repete.value)) { avisar("As duas senhas não são iguais. Digite de novo.", true); repete.focus(); return; }
      if (await executar(ev.submitter, () => aoEnviar(email.value, senha.value))) senha.value = repete.value = "";
    } },
    h("div", { class: "campo" }, h("label", { for: "senha-email" }, "Seu e-mail"), email, h("small", {}, "Faz parte da tranca, junto com a senha. Nenhuma mensagem é enviada a ele.")),
    h("div", { class: "campo" }, h("label", { for: "senha-nova" }, "Senha"), senha, parecer),
    h("div", { class: "campo" }, h("label", { for: "senha-repete" }, "Repita a senha"), repete),
    h("label", { class: "marcar" }, ver, h("span", {}, "Mostrar a senha enquanto digito")),
    h("div", { class: "acoes" }, h("button", { class: "btn agua", type: "submit" }, rotulo)));
}

// ------------------------------------------------------------ publicar
async function prepararPublicacao() {
  const gerado = paginasGeradas(), novos = {};
  for (const [caminho, html] of Object.entries(gerado.paginas)) novos[caminho] = Cofre.bytes(html);
  for (const [caminho, texto] of Object.entries(gerado.arquivos || {})) novos[caminho] = Cofre.bytes(texto);
  const noAr = await GH.siteNoAr();
  if (LOCAL) {   // deste computador seguem também a própria área restrita e o visual do site, quando mudaram
    const { arquivos } = await local("/api/local/aplicativo");
    for (const a of arquivos) {
      if (noAr.arquivos[a.caminho] !== a.sha) novos[a.caminho] = Cofre.deb64((await local("/api/local/arquivo", { caminho: a.caminho })).conteudo);
    }
  }
  return { paginas: gerado.paginas, novos, comparacao: await GH.compararSite(novos, Object.keys(gerado.paginas), noAr) };
}
function descreverMudancas(mudancas) {
  const pagina = m => m.caminho.endsWith(".html") && !m.caminho.startsWith("restrito/") && !m.caminho.startsWith("assets/");
  const partes = [];
  const soma = (quantos, um, varios) => { if (quantos) partes.push(quantos === 1 ? um : `${quantos} ${varios}`); };
  soma(mudancas.filter(m => m.tipo === "muda" && pagina(m)).length, "1 página muda", "páginas mudam");
  soma(mudancas.filter(m => m.tipo === "entra" && pagina(m)).length, "1 página nova entra", "páginas novas entram");
  soma(mudancas.filter(m => m.tipo === "sai").length, "1 página sai do ar", "páginas saem do ar");
  soma(mudancas.filter(m => m.tipo !== "sai" && !pagina(m)).length, "1 arquivo da área restrita ou do visual é atualizado", "arquivos da área restrita e do visual são atualizados");
  return "Nesta publicação: " + partes.join("; ") + ".";
}
function vistaPublicar() {
  const pub = S.publicacao, gerado = paginasGeradas(), quantas = Object.keys(gerado.paginas).length;
  const resultado = h("p", { class: "resultado", hidden: true, role: "status" });
  const dizer = (texto, falha) => { resultado.textContent = texto; resultado.classList.toggle("falha", !!falha); resultado.hidden = false; };
  const vence = D.config.chave_vence || "";
  const dias = vence ? Math.round((new Date(vence + "T12:00:00") - new Date(hoje() + "T12:00:00")) / 86400000) : null;
  const ultima = h("span", {}, pub.ultima ? `Última publicação: ${dataBr(pub.ultima.quando)}, às ${pub.ultima.quando.slice(11)}. ` : "Nenhuma publicação foi feita pela área restrita ainda. ");
  const publicar = async ev => {
    const botao = ev.currentTarget;
    resultado.hidden = true;
    const prep = await executar(botao, prepararPublicacao);
    if (!prep) return;
    if (!prep.comparacao.mudancas.length) { dizer("Nada a publicar: o site no ar já está igual à prévia."); return; }
    if (!await confirmar("Publicar o site agora?", descreverMudancas(prep.comparacao.mudancas) + " Qualquer pessoa passa a ver esta versão.", "Publicar")) return;
    const feito = await executar(botao, async () => {
      const r = await GH.publicarSite(prep.comparacao, prep.novos, "Publicação pela área restrita do site");
      if (r.mudou) {
        D.publicacao.ultima = { quando: new Date().toLocaleString("sv").slice(0, 16), envio: r.envio };
        try { await salvar("Registro de publicação"); } catch (e) { /* o site já foi publicado; o registro fica para o próximo salvamento */ }
      }
      espelhar(prep.paginas);
      return r;
    });
    if (!feito) return;
    montarEstado();
    if (feito.mudou) ultima.textContent = `Última publicação: ${dataBr(D.publicacao.ultima.quando)}, às ${D.publicacao.ultima.quando.slice(11)}. `;
    dizer(feito.mudou ? "Publicado. O GitHub leva de um a dois minutos para mostrar a versão nova no endereço público." : "Nada a publicar: o site no ar já está igual à prévia.");
  };
  const caixa = h("div", {}, cabeca("Publicar", "Envia a prévia para o endereço público do site. É o único passo que muda o que as pessoas veem."),
    h("div", { class: "cartao miolo" }, h("div", { class: "passos" },
      h("section", { class: "passo" }, h("h2", {}, "Confira a prévia"),
        h("p", {}, `A prévia tem ${quantas} ${quantas === 1 ? "página" : "páginas"}, com ${gerado.resumo}. É o que será enviado.`),
        h("div", { class: "acoes" }, h("button", { class: "btn linha", type: "button", onclick: () => abrirPrevia() }, "Abrir a prévia do site"))),
      h("section", { class: "passo" }, h("h2", {}, "Chave do GitHub"),
        h("p", {}, (LOCAL ? "A chave que permite enviar os arquivos fica neste computador, cifrada pelo Windows para o seu usuário, e no cofre do site, cifrada pela sua senha."
          : "A chave que permite enviar os arquivos fica no cofre do site, cifrada pela sua senha.") + (vence ? ` Ela vale até ${dataBr(vence)}.` : "")),
        dias !== null && dias <= 30 ? h("p", { class: "nota" }, dias < 0 ? "A chave venceu. Crie outra no GitHub e troque aqui para voltar a salvar e publicar."
          : `A chave vence em ${dias} ${dias === 1 ? "dia" : "dias"}. Crie outra no GitHub e troque aqui antes disso.`) : null,
        trocandoChave ? caixaChave(async () => { trocandoChave = false; avisar("Chave nova conferida e guardada."); await recarregar(); })
          : h("div", { class: "acoes" }, h("button", { class: "btn linha", type: "button", onclick: () => { trocandoChave = true; desenhar(); } }, "Trocar a chave"))),
      h("section", { class: "passo" }, h("h2", {}, "Publique"),
        h("p", {}, ultima, "Endereço do site: ", h("a", { href: pub.endereco, target: "_blank", rel: "noopener" }, pub.endereco.replace(/^https:\/\/|\/$/g, "")), "."),
        h("div", { class: "acoes" }, h("button", { class: "btn latao", type: "button", onclick: publicar }, "Publicar o site")),
        resultado))),
    h("h2", { class: "sub" }, "Senha da área restrita"),
    h("div", { class: "cartao miolo" },
      h("p", { class: "ajuda", style: "margin-bottom:1rem" }, "Para trocar o e-mail ou a senha que abrem a área restrita no endereço do site. O cofre é refeito com uma chave nova: quem estiver com a área restrita aberta em outro aparelho precisa entrar de novo. Se a senha antiga pode ter sido descoberta por alguém, troque também a chave do GitHub, no passo 2."),
      formSenha("Trocar a senha", async (email, senha) => { await refazerCofre(email, senha, "Senha da área restrita trocada"); avisar("Senha trocada. Ela já vale no endereço do site."); }, S.perfil.nome)));
  return caixa;
}

// ------------------------------------------------------------ entrada: senha, cadastro e chave
const casca = document.querySelector("[data-casca]"), entrada = document.querySelector("[data-entrada]");
function mostrarEntrada(...nos) {
  casca.hidden = true;
  entrada.hidden = false;
  document.querySelector("[data-entrada-miolo]").replaceChildren(...nos.flat().filter(Boolean));
}
function telaEspera(texto) { mostrarEntrada(h("p", { class: "espera", role: "status" }, texto)); }
function telaErro(texto) {
  mostrarEntrada(h("p", { class: "resultado falha", role: "alert" }, texto),
    h("div", { class: "acoes" }, h("button", { class: "btn agua", type: "button", onclick: iniciar }, "Tentar de novo")));
}
function telaEntrar(aviso) {
  const email = h("input", { type: "email", required: true, autocomplete: "username" });
  const senha = h("input", { type: "password", required: true, autocomplete: "current-password" });
  const estado = h("p", { class: "resultado", hidden: true, role: "status" });
  mostrarEntrada(h("h1", {}, "Entrar"), aviso ? h("p", { class: "nota" }, aviso) : null,
    h("form", { onsubmit: async ev => {
        ev.preventDefault();
        const botao = ev.submitter;
        botao.disabled = true;
        estado.hidden = false; estado.classList.remove("falha"); estado.textContent = "Abrindo o cofre…";
        try { await entrar(email.value, senha.value); }
        catch (e) { estado.textContent = mensagemDe(e); estado.classList.add("falha"); senha.select(); }
        finally { botao.disabled = false; }
      } },
      campo("E-mail", email), campo("Senha", senha),
      h("div", { class: "acoes" }, h("button", { class: "btn agua", type: "submit" }, "Entrar")), estado),
    LOCAL ? h("p", { class: "ajuda" }, "Não lembra a senha? ", h("button", { class: "link", type: "button", onclick: () => telaAtivar(true).catch(e => telaErro(mensagemDe(e))) }, "Refaça o cadastro"), " com o conteúdo guardado neste computador.")
      : h("p", { class: "ajuda" }, "Esqueceu a senha? Ela não é enviada por e-mail. Troque-a no seu computador, pelo atalho “Painel do site”, que abre sem senha."));
  email.focus();
}
async function lerPublico(gh, caminho) {
  try { const r = await gh.lerDado(caminho, true); return r ? r.bytes : null; }
  catch (e) {
    if (e.status !== 403 && e.status !== 429) throw e;   // limite de pedidos sem identificação: busca a cópia pública do arquivo
    const r = await fetch(`${RAW_SITE}/${repositorio}/${Cofre.RAMO_DADOS}/${caminho}`, { cache: "no-store" }).catch(() => null);
    if (r && r.status === 404) return null;
    if (!r || !r.ok) throw new Falha("Não consegui ler o cofre do site agora. Tente de novo em alguns minutos.");
    return new Uint8Array(await r.arrayBuffer());
  }
}
async function entrar(email, senha) {
  const anonimo = Cofre.criarGitHub({ api: LOCAL ? SESSAO.api : API_SITE, repositorio });
  const bruto = await lerPublico(anonimo, "cofre.json");
  if (!bruto) throw new Falha("A área restrita ainda não foi ativada. A ativação é feita no computador do autor, pelo atalho “Painel do site”.");
  const mestra = await Cofre.abrirCofre(JSON.parse(Cofre.texto(bruto)), email, senha);
  if (LOCAL) { await local("/api/local/mestra", { mestra: Cofre.b64(mestra) }); SESSAO.mestra = Cofre.b64(mestra); }
  else {
    const guardado = await lerPublico(anonimo, "segredos.bin");
    if (!guardado) throw new Falha("O cofre do site está incompleto. Refaça o cadastro no computador do autor.");
    criarGH(JSON.parse(Cofre.texto(await Cofre.decifrar(await Cofre.chaveAes(mestra), guardado, "segredos-v1"))).token);
  }
  await abrirCom(mestra);
  if (LOCAL) aoAbrirLocal(); else guardarSessao();
}
/* Cadastro do e-mail e da senha, feito neste computador. O conteúdo de partida é o que está em fonte\conteudo. */
async function telaAtivar(refazendo) {
  const inicial = await local("/api/local/conteudo");
  const ativar = async (email, senha) => {
    const conferida = await local("/api/token/conferir", {});
    if (conferida.situacao === "recusada" || conferida.situacao === "sem_acesso") { telaChave("O GitHub recusou a chave guardada neste computador. Crie outra e cole aqui; depois refaça o cadastro."); return; }
    D = arrumar({ versao: 1, arquivos: inicial.arquivos, textos: inicial.textos, config: { tribunais: SESSAO.tribunais, chave_vence: conferida.vence || "" }, publicacao: {} });
    await refazerCofre(email, senha, "Área restrita ativada");
    montarEstado();
    vista = "publicar";
    history.replaceState(null, "", "#publicar");
    abrirPainel();
    espelhar();
    avisar("Cadastro feito. Para a área restrita ir ao ar, confira a prévia e clique em Publicar.");
  };
  mostrarEntrada(h("h1", {}, refazendo ? "Refazer o cadastro" : "Ativar a área restrita"),
    h("p", {}, "Cadastre o e-mail e a senha que vão abrir a área restrita no endereço do site, de qualquer aparelho. Neste computador o painel continua abrindo sem senha."),
    h("ul", { class: "pontos" },
      h("li", {}, "A senha é a tranca. O conteúdo e a chave do GitHub ficam no repositório do site, cifrados por ela; por isso ela precisa ser longa."),
      h("li", {}, "A senha não é enviada a lugar nenhum nem fica escrita em arquivo. Se esquecer, você cadastra outra aqui, neste computador."),
      h("li", {}, refazendo ? "O conteúdo usado é a cópia guardada neste computador, da última vez em que o painel foi aberto aqui."
        : "O site no ar não muda agora. A área restrita vai ao ar quando você clicar em Publicar.")),
    formSenha(refazendo ? "Refazer o cadastro" : "Cadastrar e ativar", ativar, (inicial.arquivos.perfil || {}).nome));
}
function telaChave(motivo) {
  mostrarEntrada(h("h1", {}, "Chave do GitHub"),
    h("p", {}, motivo || "Para guardar o conteúdo e publicar, o painel precisa de uma chave de acesso que só você cria, na sua conta do GitHub."),
    caixaChave(async () => { avisar("Chave conferida e guardada."); await iniciar(); }));
}

// ------------------------------------------------------------ partida
async function abrirCom(mestra) {
  MESTRA = mestra;
  CHAVE_MESTRA = await Cofre.chaveAes(mestra);
  await carregarConteudo();
  montarEstado();
  abrirPainel();
}
/* Neste computador, depois de abrir: espelho para o Claude, chave em dia no cofre e o que estiver na caixa de entrada. */
async function aoAbrirLocal(vence) {
  sincronizando = true;
  try {
    espelhar();
    await acertarSegredos();
    if (vence && vence !== (D.config.chave_vence || "")) { D.config.chave_vence = vence; await salvar("Validade da chave de acesso"); }
    await conferirCaixa();
  } catch (e) { avisar(mensagemDe(e), true); }
  finally { sincronizando = false; }
}
function abrirPainel() {
  aoColarChave = null;
  entrada.hidden = true;
  document.querySelector("[data-entrada-miolo]").replaceChildren();
  casca.hidden = false;
  document.querySelector("[data-modo]").textContent = LOCAL ? (SESSAO.ensaio ? "Ensaio, neste computador" : "Neste computador") : "Área restrita";
  document.querySelector("[data-desligar]").textContent = LOCAL ? "Desligar o painel" : "Sair";
  desenhar();
}
/* Neste computador: mantém igual a chave guardada pelo Windows e a que está no cofre do site. */
async function acertarSegredos() {
  try {
    const r = await GH.lerDado("segredos.bin");
    const atual = r ? JSON.parse(Cofre.texto(await Cofre.decifrar(CHAVE_MESTRA, r.bytes, "segredos-v1"))) : {};
    if (atual.token !== TOKEN) await GH.gravarDado("segredos.bin", await segredosCifrados(CHAVE_MESTRA, TOKEN), r ? r.sha : "", "Chave de acesso atualizada");
  } catch (e) { /* tenta de novo na próxima abertura */ }
}
/* A chave deste computador foi recusada: se o cofre guarda outra (trocada pelo site), passa a usar essa. */
async function chaveDoCofre() {
  try {
    if (!SESSAO.mestra) return false;
    const guardado = await lerPublico(Cofre.criarGitHub({ api: SESSAO.api, repositorio }), "segredos.bin");
    const token = JSON.parse(Cofre.texto(await Cofre.decifrar(await Cofre.chaveAes(Cofre.deb64(SESSAO.mestra)), guardado, "segredos-v1"))).token;
    if (!token || token === SESSAO.token) return false;
    await local("/api/token/guardar", { token });
    return true;
  } catch (e) { return false; }
}
async function iniciarLocal() {
  SESSAO = await local("/api/local/sessao");
  repositorio = SESSAO.repositorio;
  if (!SESSAO.token) return telaChave();
  const conferida = await local("/api/token/conferir", {});
  if (conferida.situacao === "recusada" || conferida.situacao === "sem_acesso") {
    if (await chaveDoCofre()) return iniciarLocal();
    return telaChave("O GitHub recusou a chave guardada neste computador. Ela pode ter vencido. Crie outra e cole aqui.");
  }
  criarGH(SESSAO.token);
  const cofre = await GH.lerDado("cofre.json");
  if (!cofre) return telaAtivar(false);
  if (!SESSAO.mestra) return telaEntrar("Este computador ainda não guardou a chave do cofre. Entre uma vez com o e-mail e a senha da área restrita.");
  try { await abrirCom(Cofre.deb64(SESSAO.mestra)); }
  catch (e) {
    if (!e.chave) throw e;
    return telaEntrar("A senha foi trocada em outro aparelho. Entre uma vez com o e-mail e a senha novos.");
  }
  aoAbrirLocal(conferida.vence);
}
async function iniciarSite() {
  let guardada = null;
  try { guardada = JSON.parse(sessionStorage.getItem("restrito") || "null"); } catch (e) { /* sessão ilegível */ }
  if (guardada && guardada.token && guardada.mestra) {
    try { criarGH(guardada.token); await abrirCom(Cofre.deb64(guardada.mestra)); return; }
    catch (e) { sessionStorage.removeItem("restrito"); GH = null; D = null; }
  }
  telaEntrar();
}
async function iniciar() {
  telaEspera("Abrindo…");
  try { await (LOCAL ? iniciarLocal() : iniciarSite()); }
  catch (e) { telaErro(mensagemDe(e)); }
}
function sair() {
  sessionStorage.removeItem("restrito");
  sujo = false;
  location.reload();
}

// ------------------------------------------------------------ moldura
const VISTAS = { jur: vistaJur, textos: vistaTextos, conteudo: vistaConteudo, novas: vistaNovas, publicar: vistaPublicar };
function desenhar() {
  aoColarChave = null;
  if (vista !== "publicar") trocandoChave = false;
  for (const b of document.querySelectorAll("[data-vista]")) {
    if (b.dataset.vista === vista) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current");
  }
  const pendentes = S.jurisprudencia.filter(j => situacao(j)[0] === "aguarda").length + S.novidades.filter(n => n.publicar === false).length;
  const marca = document.querySelector("[data-pendentes]");
  marca.hidden = !pendentes;
  marca.textContent = pendentes;
  marca.title = pendentes + " aguardando conferência";
  const rolagem = window.scrollY;
  principal.replaceChildren(VISTAS[vista]());
  window.scrollTo(0, rolagem);
  sujo = false;
}
/* Ao voltar para esta aba: traz o que mudou em outro aparelho e, no computador, o que o Claude deixou na caixa. */
async function sincronizar() {
  if (!D || casca.hidden || sujo || pausa || sincronizando || previa || document.querySelector("dialog[open]")) return;
  sincronizando = true;
  try {
    if (Date.now() - ultimaConferencia > 60000) {
      ultimaConferencia = Date.now();
      const sha = await GH.shaDado("conteudo.bin");
      if (sha && sha !== shaConteudo) {
        await carregarConteudo();
        montarEstado();
        if (!sujo) desenhar();
        espelhar();
        avisar("O conteúdo foi alterado em outro aparelho. Esta página já mostra a versão mais nova.");
      }
    }
    if (LOCAL && !sujo) await conferirCaixa();
  } catch (e) {
    if (e.chave) sair();   // a senha foi trocada em outro aparelho: volta para a tela de entrada
  } finally { sincronizando = false; }
}

if (window.top !== window.self) {   // esta página não funciona dentro de outra
  document.documentElement.hidden = true;
  throw new Error("A área restrita não abre dentro de outra página.");
}
if (LOCAL) {   // neste computador, "voltar ao site" abre o endereço público
  const volta = document.querySelector("[data-volta]");
  volta.href = ENDERECO; volta.target = "_blank"; volta.rel = "noopener"; volta.textContent = "Abrir o site no ar";
}
principal.addEventListener("input", () => { sujo = true; });
for (const b of document.querySelectorAll("[data-vista]")) {
  b.addEventListener("click", async () => {
    if (b.dataset.vista === vista && aberto.texto === null) return;
    if (sujo && !await confirmar("Sair sem salvar?", "Há mudanças que ainda não foram salvas nesta tela.", "Sair sem salvar")) return;
    vista = b.dataset.vista; aberto.texto = null; aberto.nova = null; aberto.dica = null; sujo = false;
    history.replaceState(null, "", "#" + vista);   // recarregar a página mantém a tela
    desenhar(); window.scrollTo(0, 0); principal.focus({ preventScroll: true });
  });
}
/* Com o campo da chave na tela, colar em qualquer ponto da página entrega a chave (menos dentro de outro campo). */
document.addEventListener("paste", ev => {
  if (!aoColarChave) return;
  const alvo = ev.target.closest ? ev.target.closest("input, textarea") : null;
  if (alvo && alvo.id !== "campo-chave") return;
  ev.preventDefault();
  aoColarChave(ev.clipboardData.getData("text"));
});
window.addEventListener("focus", sincronizar);
document.addEventListener("visibilitychange", () => { if (!document.hidden) sincronizar(); });
window.addEventListener("beforeunload", ev => { if (sujo) ev.preventDefault(); });
document.querySelector("[data-desligar]").addEventListener("click", async () => {
  if (!LOCAL) {
    if (await confirmar("Sair da área restrita?", "Para voltar, será preciso digitar o e-mail e a senha de novo.", "Sair")) sair();
    return;
  }
  if (!await confirmar("Desligar o painel?", "O site no ar não muda. Para voltar, abra de novo pelo atalho “Painel do site”.", "Desligar")) return;
  try { await local("/api/desligar", {}); } catch (e) { /* já desligado */ }
  sujo = false;
  document.body.replaceChildren(h("p", { class: "vazio", style: "padding:3rem" }, "Painel desligado. Pode fechar esta aba."));
});
document.querySelector("[data-ver-previa]").addEventListener("click", () => abrirPrevia());
document.querySelector("[data-previa-fechar]").addEventListener("click", fecharPrevia);
document.addEventListener("keydown", ev => { if (ev.key === "Escape" && previa && !document.querySelector("dialog[open]")) fecharPrevia(); });
{
  const d = document.querySelector("[data-importar]"), estado = d.querySelector("[data-importar-estado]");
  d.querySelector("[data-importar-nao]").addEventListener("click", () => d.close());
  d.addEventListener("close", () => { estado.hidden = true; });
  d.querySelector("[data-importar-sim]").addEventListener("click", async ev => {
    const botao = ev.currentTarget, texto = d.querySelector("textarea").value;
    estado.hidden = false;
    estado.classList.remove("falha");
    if (!texto.trim()) { estado.textContent = "Cole no campo a resposta do Claude."; estado.classList.add("falha"); return; }
    botao.disabled = true;
    estado.textContent = "Conferindo e guardando…";
    try {
      const r = await importarResposta(texto);
      d.close();
      aberto.dica = null;
      await recarregar();
      avisar(relatoImportacao(r));
    } catch (e) { estado.textContent = mensagemDe(e); estado.classList.add("falha"); }
    finally { botao.disabled = false; }
  });
}
iniciar();
