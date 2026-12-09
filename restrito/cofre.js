/* Cofre e armazenamento da área restrita.
   - A senha nunca sai do navegador: dela (e do e-mail) sai, por PBKDF2, a chave que abre o cofre.
   - O cofre guarda a chave mestra; a chave mestra abre os segredos (chave do GitHub) e o conteúdo.
   - Tudo o que fica no repositório público está cifrado com AES-GCM. */
(function (global) {
"use strict";

const te = new TextEncoder(), td = new TextDecoder();
const ITERACOES = 2000000;
const RAMO_DADOS = "dados";

class Falha extends Error {}   // erro com mensagem que pode ser mostrada na tela

function b64(bytes) {
  const u = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let s = "";
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
  return btoa(s);
}
function deb64(texto) {
  const s = atob(String(texto || "").replace(/\s+/g, ""));
  const u = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
  return u;
}
function junta(...partes) {
  const saida = new Uint8Array(partes.reduce((n, p) => n + p.length, 0));
  let pos = 0;
  for (const p of partes) { saida.set(p, pos); pos += p.length; }
  return saida;
}
function aleatorio(n) { return crypto.getRandomValues(new Uint8Array(n)); }
function semAcento(s) { return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(); }

function normalizarEmail(email) { return String(email || "").trim().toLowerCase(); }
function normalizarSenha(senha) { return String(senha || "").normalize("NFKC").trim().replace(/\s+/g, " "); }

/* A tranca é a senha: quem baixar o cofre pode testar senhas sem limite. Por isso a exigência de frase longa. */
function avaliarSenha(senha, email, nome) {
  const s = normalizarSenha(senha);
  const palavras = s.split(/[\s\-_.,;]+/).filter(Boolean);
  const plano = semAcento(s);
  if (s.length < 16) return "A senha precisa de pelo menos 16 caracteres. Use uma frase de quatro ou cinco palavras.";
  if (palavras.length < 4 && s.length < 22) return "Use pelo menos quatro palavras (ou 22 caracteres, se preferir uma sequência sem espaços).";
  if (new Set(palavras.map(semAcento)).size < Math.min(palavras.length, 3) || new Set(plano.replace(/\s/g, "")).size < 7)
    return "A senha repete demais. Escolha palavras diferentes entre si.";
  const proibidas = ["senha", "password", "qwerty", "123456", "abcdef", "cagepa", "advogado"];
  for (const parte of semAcento(nome).split(/\s+/).concat(semAcento(normalizarEmail(email)).split("@")[0].split(/[._\-+]/)))
    if (parte.length >= 4) proibidas.push(parte);
  const achada = proibidas.find(p => plano.replace(/[\s\-_.]/g, "").includes(p));
  if (achada) return "A senha não pode conter o seu nome, o seu e-mail nem palavras óbvias como “" + achada + "”.";
  return "";
}

// ------------------------------------------------------------ cofre
async function derivar(email, senha, kdf) {
  const material = await crypto.subtle.importKey("raw", te.encode(normalizarSenha(senha)), "PBKDF2", false, ["deriveKey"]);
  const sal = junta(deb64(kdf.sal), te.encode(normalizarEmail(email)));
  return crypto.subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt: sal, iterations: kdf.iteracoes },
    material, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}
async function criarCofre(email, senha, mestra) {
  const kdf = { nome: "PBKDF2", hash: "SHA-256", iteracoes: ITERACOES, sal: b64(aleatorio(16)) };
  const chave = await derivar(email, senha, kdf);
  const iv = aleatorio(12);
  const cifra = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: te.encode("cofre-v1") }, chave, mestra);
  return { versao: 1, kdf, iv: b64(iv), chave: b64(cifra) };
}
async function abrirCofre(cofre, email, senha) {
  const kdf = cofre && cofre.kdf;
  if (!kdf || cofre.versao !== 1 || kdf.nome !== "PBKDF2" || kdf.hash !== "SHA-256" ||
      !(kdf.iteracoes >= 100000 && kdf.iteracoes <= 10000000)) throw new Falha("O cofre do site está em um formato que esta página não reconhece.");
  try {
    const chave = await derivar(email, senha, kdf);
    return new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: deb64(cofre.iv), additionalData: te.encode("cofre-v1") }, chave, deb64(cofre.chave)));
  } catch (e) { throw new Falha("E-mail ou senha não conferem."); }
}

// ------------------------------------------------------------ cifra com a chave mestra
function chaveAes(mestra) { return crypto.subtle.importKey("raw", mestra, "AES-GCM", false, ["encrypt", "decrypt"]); }
async function cifrar(chave, bytes, rotulo) {
  const iv = aleatorio(12);
  return junta(iv, new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: te.encode(rotulo) }, chave, bytes)));
}
async function decifrar(chave, dados, rotulo) {
  try {
    return new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: dados.subarray(0, 12), additionalData: te.encode(rotulo) }, chave, dados.subarray(12)));
  } catch (e) {
    const erro = new Falha("Não consegui abrir os dados guardados: a chave deste aparelho não corresponde a eles. Entre de novo com o e-mail e a senha.");
    erro.chave = true;
    throw erro;
  }
}
async function passar(bytes, fluxo) {
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(fluxo)).arrayBuffer());
}
/* Objeto -> JSON -> gzip -> cifrado. O primeiro byte diz se veio comprimido. */
async function empacotar(chave, objeto, rotulo) {
  const texto = te.encode(JSON.stringify(objeto));
  const claro = typeof CompressionStream === "function"
    ? junta(new Uint8Array([1]), await passar(texto, new CompressionStream("gzip")))
    : junta(new Uint8Array([0]), texto);
  return cifrar(chave, claro, rotulo);
}
async function desempacotar(chave, dados, rotulo) {
  const claro = await decifrar(chave, dados, rotulo);
  const miolo = claro[0] === 1 ? await passar(claro.subarray(1), new DecompressionStream("gzip")) : claro.subarray(1);
  return JSON.parse(td.decode(miolo));
}
async function shaGit(bytes) {
  const resumo = await crypto.subtle.digest("SHA-1", junta(te.encode(`blob ${bytes.length}\0`), bytes));
  return [...new Uint8Array(resumo)].map(b => b.toString(16).padStart(2, "0")).join("");
}

// ------------------------------------------------------------ GitHub
function criarGitHub(opcoes) {
  const api = opcoes.api || "https://api.github.com";
  const R = "/repos/" + opcoes.repositorio;
  let token = opcoes.token || "";

  async function pedir(metodo, caminho, corpo, extra) {
    extra = extra || {};
    const cab = { "Accept": "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" };
    if (token && !extra.anonimo) cab["Authorization"] = "Bearer " + token;
    const pedido = { method: metodo, headers: cab, cache: "no-store" };
    if (corpo !== undefined) { cab["Content-Type"] = "application/json"; pedido.body = JSON.stringify(corpo); }
    let r;
    try { r = await fetch(api + caminho, pedido); }
    catch (e) { throw new Falha("Sem resposta do GitHub. Confira a internet e tente de novo."); }
    if (r.ok) return r.status === 204 ? {} : r.json();
    let detalhe = "";
    try { detalhe = (await r.json()).message || ""; } catch (e) { /* sem corpo */ }
    let mensagem = `O GitHub respondeu com erro ${r.status}. ${detalhe}`;
    if (r.status === 401) mensagem = "O GitHub recusou a chave de acesso. Ela pode ter vencido: crie outra no GitHub e troque-a na tela Publicar.";
    else if (r.status === 403 && /rate limit/i.test(detalhe)) mensagem = "O GitHub limitou os pedidos por enquanto. Espere alguns minutos e tente de novo.";
    else if (r.status === 403) mensagem = "O GitHub não permitiu a operação. Confira se a chave vale para o repositório do site, com a permissão Contents em Read and write.";
    const erro = new Falha(mensagem);
    erro.status = r.status;
    throw erro;
  }

  /* Arquivo do ramo de dados: devolve { bytes, sha } ou null quando não existe. */
  async function lerDado(caminho, anonimo) {
    try {
      const r = await pedir("GET", `${R}/contents/${caminho}?ref=${RAMO_DADOS}`, undefined, { anonimo });
      if (r.content) return { bytes: deb64(r.content), sha: r.sha };
      const blob = await pedir("GET", `${R}/git/blobs/${r.sha}`, undefined, { anonimo });
      return { bytes: deb64(blob.content), sha: r.sha };
    } catch (e) {
      if (e.status === 404) return null;
      if (e.status === 401 && !anonimo) return lerDado(caminho, true);   // chave vencida: a leitura é pública; só salvar e publicar ficam à espera da chave nova
      throw e;
    }
  }
  async function shaDado(caminho) {
    const r = await lerDado(caminho);
    return r ? r.sha : "";
  }
  async function gravarDado(caminho, bytes, sha, mensagem) {
    const corpo = { message: mensagem, content: b64(bytes), branch: RAMO_DADOS };
    if (sha) corpo.sha = sha;
    try { return (await pedir("PUT", `${R}/contents/${caminho}`, corpo)).content.sha; }
    catch (e) {
      if (e.status !== 409 && e.status !== 422) throw e;
      const erro = new Falha("O conteúdo foi alterado em outro aparelho depois que esta página abriu. A mudança que você acabou de fazer não foi salva: recarregue a página para trazer a versão mais nova e refaça a mudança.");
      erro.conflito = true;
      throw erro;
    }
  }
  /* Refaz o ramo de dados do zero, com estes arquivos e sem histórico (cadastro e troca de senha):
     o que estava cifrado com a chave antiga deixa de fazer parte do ramo. */
  async function recriarDados(arquivos, mensagem) {
    let existe = true;
    try { await pedir("GET", `${R}/git/ref/heads/${RAMO_DADOS}`); }
    catch (e) { if (e.status !== 404) throw e; existe = false; }
    const arvore = [];
    for (const [caminho, bytes] of Object.entries(arquivos)) {
      const blob = await pedir("POST", `${R}/git/blobs`, { content: b64(bytes), encoding: "base64" });
      arvore.push({ path: caminho, mode: "100644", type: "blob", sha: blob.sha });
    }
    const nova = await pedir("POST", `${R}/git/trees`, { tree: arvore });
    const envio = await pedir("POST", `${R}/git/commits`, { message: mensagem, tree: nova.sha, parents: [] });
    if (existe) await pedir("PATCH", `${R}/git/refs/heads/${RAMO_DADOS}`, { sha: envio.sha, force: true });
    else await pedir("POST", `${R}/git/refs`, { ref: "refs/heads/" + RAMO_DADOS, sha: envio.sha });
  }

  /* Situação do site no ar: ramo principal, último envio e os arquivos com as suas impressões digitais. */
  async function siteNoAr() {
    const ramo = (await pedir("GET", R)).default_branch || "main";
    const pai = (await pedir("GET", `${R}/git/ref/heads/${ramo}`)).object.sha;
    const arvoreSha = (await pedir("GET", `${R}/git/commits/${pai}`)).tree.sha;
    const arvore = await pedir("GET", `${R}/git/trees/${arvoreSha}?recursive=1`);
    const arquivos = {};
    for (const item of arvore.tree) if (item.type === "blob") arquivos[item.path] = item.sha;
    return { ramo, pai, arvoreSha, arquivos };
  }
  /* Compara o que se quer publicar com o que está no ar.
     novos: { caminho: Uint8Array }. paginas: caminhos gerados agora (as demais páginas .html do site saem do ar). */
  async function compararSite(novos, paginas, noAr) {
    noAr = noAr || await siteNoAr();
    const mudancas = [];
    for (const [caminho, bytes] of Object.entries(novos)) {
      const sha = await shaGit(bytes);
      if (noAr.arquivos[caminho] !== sha) mudancas.push({ caminho, tipo: caminho in noAr.arquivos ? "muda" : "entra" });
    }
    if (paginas) for (const caminho of Object.keys(noAr.arquivos)) {
      if (caminho.endsWith(".html") && !caminho.startsWith("assets/") && !caminho.startsWith("restrito/") && !paginas.includes(caminho))
        mudancas.push({ caminho, tipo: "sai" });
    }
    return { noAr, mudancas };
  }
  async function publicarSite(comparacao, novos, mensagem) {
    const { noAr, mudancas } = comparacao;
    if (!mudancas.length) return { mudou: false };
    const arvore = [];
    for (const m of mudancas) {
      if (m.tipo === "sai") { arvore.push({ path: m.caminho, mode: "100644", type: "blob", sha: null }); continue; }
      const blob = await pedir("POST", `${R}/git/blobs`, { content: b64(novos[m.caminho]), encoding: "base64" });
      arvore.push({ path: m.caminho, mode: "100644", type: "blob", sha: blob.sha });
    }
    const nova = await pedir("POST", `${R}/git/trees`, { base_tree: noAr.arvoreSha, tree: arvore });
    if (nova.sha === noAr.arvoreSha) return { mudou: false };
    const envio = await pedir("POST", `${R}/git/commits`, { message: mensagem, tree: nova.sha, parents: [noAr.pai] });
    try { await pedir("PATCH", `${R}/git/refs/heads/${noAr.ramo}`, { sha: envio.sha, force: false }); }
    catch (e) {
      if (e.status === 422 || e.status === 409) throw new Falha("O site recebeu outra publicação enquanto esta era preparada. Confira de novo e publique outra vez.");
      throw e;
    }
    return { mudou: true, envio: envio.sha, arquivos: mudancas.length };
  }

  return { pedir, lerDado, shaDado, gravarDado, recriarDados, siteNoAr, compararSite, publicarSite,
    trocarToken(novo) { token = novo || ""; }, temToken() { return !!token; } };
}

global.Cofre = { Falha, RAMO_DADOS, b64, deb64, aleatorio, normalizarEmail, normalizarSenha, avaliarSenha,
  criarCofre, abrirCofre, chaveAes, cifrar, decifrar, empacotar, desempacotar, shaGit, criarGitHub,
  texto: bytes => td.decode(bytes), bytes: texto => te.encode(texto) };
})(window);
