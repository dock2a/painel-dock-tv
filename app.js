"use strict";
/* Painel Dock Tv — controle de clientes de IPTV
   Dados no aparelho (localStorage). Estrutura pronta para Firebase
   (Firestore + Cloud Messaging) quando a configuração for colada
   em firebase-config.js — ver README.md. */

const CHAVE_CLIENTES = "painelDockTv.clientes.v1";
const CHAVE_CONFIG = "painelDockTv.config.v1";
const CHAVE_NOTIF = "painelDockTv.notificacoes.v1";
const PIX_PADRAO = "01888775092";

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];

/* ---------- datas ---------- */
function hoje() { const d = new Date(); d.setHours(0,0,0,0); return d; }
function parseData(s) {
  if (!s) return null;
  const [a,m,d] = s.split("-").map(Number);
  if (!a || !m || !d) return null;
  return new Date(a, m-1, d);
}
function fmtData(s) {
  const d = parseData(s); if (!d) return "—";
  return d.toLocaleDateString("pt-BR");
}
function paraISO(d) {
  const p = (n) => String(n).padStart(2,"0");
  return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}`;
}
function somarDias(s, dias) {
  const d = parseData(s) || hoje();
  d.setDate(d.getDate() + dias);
  return paraISO(d);
}
function diasAte(s) {
  const d = parseData(s); if (!d) return null;
  return Math.round((d - hoje()) / 86400000);
}
const MESES_PLANO = { "Mensal":30, "Trimestral":90, "Semestral":180, "Anual":365, "Teste":3 };

/* ---------- dinheiro / whatsapp ---------- */
function fmtDinheiro(v) {
  return (Number(v) || 0).toLocaleString("pt-BR", { style:"currency", currency:"BRL" });
}
function parseValor(txt) {
  if (typeof txt === "number") return txt;
  const n = parseFloat(String(txt || "").replace(/\./g,"").replace(",","."));
  return isNaN(n) ? 0 : n;
}
function whatsNumero(txt) {
  let n = String(txt || "").replace(/\D/g,"");
  if (!n) return "";
  if (n.length <= 11) n = "55" + n;
  return n;
}
function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
}

/* ---------- estado ---------- */
function carregar(chave, padrao) {
  try { const v = localStorage.getItem(chave); return v ? JSON.parse(v) : padrao; }
  catch { return padrao; }
}
let clientes = carregar(CHAVE_CLIENTES, []);
let config = Object.assign({ pix: PIX_PADRAO }, carregar(CHAVE_CONFIG, {}));
let filtro = "todos";
let modalCliente = null, modalTipo = "vencimento";

function salvarClientes() {
  localStorage.setItem(CHAVE_CLIENTES, JSON.stringify(clientes));
  sincronizarFirestore();
}
function salvarConfig() { localStorage.setItem(CHAVE_CONFIG, JSON.stringify(config)); }

/* Situação real do cliente hoje:
   agendado | ativo | vencendo (ativo, vence em até 7 dias) | inativo
   Inativo automático: ativo com vencimento passado e sem renovação. */
function situacao(c) {
  if (c.situacao === "agendado") return "agendado";
  if (c.situacao === "inativo") return "inativo";
  const d = diasAte(c.vencimento);
  if (d !== null && d < 0) return "inativo";           // venceu, não renovou
  if (d !== null && d <= 7) return "vencendo";
  return "ativo";
}
function rotuloSituacao(c) {
  const s = situacao(c), d = diasAte(c.vencimento);
  if (s === "agendado") {
    const de = diasAte(c.entrada);
    if (de === 0) return "Agendado · entra hoje";
    if (de !== null && de < 0) return "Agendado · vender acesso";
    return `Agendado · entra ${fmtData(c.entrada)}`;
  }
  if (s === "vencendo") return d === 0 ? "Vence hoje" : `Vence em ${d} dia${d>1?"s":""}`;
  if (s === "inativo") {
    if (c.situacao !== "inativo" && d !== null && d < 0) return "Inativo · vencido";
    return "Inativo";
  }
  return "Ativo";
}

/* ---------- aviso rápido ---------- */
let avisoTimer;
function avisar(txt) {
  const el = $("#aviso"); el.textContent = txt; el.classList.add("mostra");
  clearTimeout(avisoTimer);
  avisoTimer = setTimeout(() => el.classList.remove("mostra"), 2800);
}

/* ---------- mensagens WhatsApp ---------- */
function montarMensagem(c, tipo) {
  const nome = (c.nome || "").split(" ")[0] || c.nome;
  const valor = fmtDinheiro(c.valor);
  const pix = config.pix || PIX_PADRAO;
  if (tipo === "promocao") {
    return `Olá, ${nome}! Aqui é da Dock Tv 📺\n\n` +
      `Tenho uma condição especial pra você continuar com filmes, séries e esportes ao vivo sem interrupção.\n\n` +
      `Plano ${c.plano}: ${valor}\n` +
      `Pra garantir, é só fazer o Pix pra esta chave:\n${pix}\n\n` +
      `Pagou, me manda o comprovante aqui que já deixo tudo liberado. Obrigado!`;
  }
  if (tipo === "venda") {
    return `Olá, ${nome}! Aqui é da Dock Tv 📺\n\n` +
      `Chegou o dia de liberar seu acesso: filmes, séries e esportes ao vivo, tudo em um só lugar.\n\n` +
      `Plano ${c.plano}: ${valor}\n` +
      `Pra ativar agora, faz o Pix pra esta chave:\n${pix}\n\n` +
      `Me manda o comprovante aqui que eu já te passo o acesso. Qualquer dúvida, é só chamar!`;
  }
  return `Olá, ${nome}! Aqui é da Dock Tv 📺\n\n` +
    `Passando pra avisar que seu plano ${c.plano} vence em ${fmtData(c.vencimento)}.\n` +
    `Pra não ficar sem assistir, renova por ${valor} fazendo o Pix pra esta chave:\n${pix}\n\n` +
    `Depois me manda o comprovante aqui que já confirmo sua renovação. Obrigado!`;
}
function abrirWhats(c, tipo) {
  const num = whatsNumero(c.whatsapp);
  if (!num) { avisar("Esse cliente está sem WhatsApp cadastrado"); return; }
  const url = `https://wa.me/${num}?text=${encodeURIComponent(montarMensagem(c, tipo))}`;
  window.open(url, "_blank");
}

/* ---------- desenho das listas ---------- */
function cartaoCliente(c) {
  const s = situacao(c);
  const info = [];
  if (c.whatsapp) info.push(`WhatsApp: <b>${esc(c.whatsapp)}</b>`);
  info.push(`Plano <b>${esc(c.plano)}</b> · <b>${fmtDinheiro(c.valor)}</b>`);
  if (s === "agendado") info.push(`Entrada: <b>${fmtData(c.entrada)}</b>`);
  else info.push(`Vencimento: <b>${fmtData(c.vencimento)}</b>`);
  if (c.entrada && s !== "agendado") info.push(`Cliente desde ${fmtData(c.entrada)}`);

  let botoes = "";
  if (s === "agendado") {
    botoes = `
      <button class="whats" data-acao="vender" data-id="${c.id}">Vender acesso</button>
      <button class="renovar" data-acao="ativar" data-id="${c.id}">Ativar cliente</button>
      <button data-acao="mensagem" data-id="${c.id}">Mensagem</button>`;
  } else if (s === "inativo") {
    botoes = `
      <button class="renovar" data-acao="renovar" data-id="${c.id}">Pagou · renovar</button>
      <button data-acao="ativar" data-id="${c.id}">Ativar</button>
      <button class="whats" data-acao="mensagem" data-id="${c.id}">Mensagem</button>`;
  } else {
    botoes = `
      <button class="whats" data-acao="mensagem" data-id="${c.id}">Mensagem automática</button>
      <button class="renovar" data-acao="renovar" data-id="${c.id}">Pagou · renovar</button>
      <button data-acao="desativar" data-id="${c.id}">Desativar</button>`;
  }
  botoes += `
      <button data-acao="editar" data-id="${c.id}">Editar</button>
      <button class="perigo" data-acao="excluir" data-id="${c.id}">Excluir</button>`;

  return `<article class="cliente ${s === "inativo" ? "inativo" : ""}">
    <div class="cliente-topo">
      <div class="cliente-nome">${esc(c.nome)}</div>
      <span class="etiqueta ${s}">${rotuloSituacao(c)}</span>
    </div>
    <div class="cliente-info">${info.join("<br>")}</div>
    <div class="acoes">${botoes}</div>
  </article>`;
}
function listaVazia(titulo, texto) {
  return `<div class="vazio"><strong>${titulo}</strong>${texto}</div>`;
}
function ordenar(lista) {
  const peso = { vencendo:0, agendado:1, ativo:2, inativo:3 };
  return [...lista].sort((a,b) =>
    (peso[situacao(a)] - peso[situacao(b)]) ||
    String(a.vencimento || a.entrada || "").localeCompare(String(b.vencimento || b.entrada || "")) ||
    a.nome.localeCompare(b.nome, "pt-BR"));
}

function desenhar() {
  const fimJaneiro = new Date(hoje().getFullYear(), 0, 31);
  const ativos = clientes.filter(c => ["ativo","vencendo"].includes(situacao(c)));
  const agendados = clientes.filter(c => situacao(c) === "agendado");
  const agendadosJan = agendados.filter(c => {
    const d = parseData(c.entrada);
    return !d || d <= (hoje().getMonth() === 0 ? fimJaneiro : new Date(hoje().getFullYear()+1, 0, 31));
  });
  const vencendo = clientes.filter(c => situacao(c) === "vencendo");
  const vencidos = clientes.filter(c => situacao(c) === "inativo" && c.situacao !== "inativo");

  $("#numAtivos").textContent = ativos.length;
  $("#numAgendados").textContent = agendadosJan.length;
  $("#valorAgendados").textContent = agendadosJan.length
    ? `${fmtDinheiro(agendadosJan.reduce((t,c)=>t+(Number(c.valor)||0),0))} previstos` : "";
  $("#numVencendo").textContent = vencendo.length;
  $("#valorVencendo").textContent = vencendo.length
    ? `${fmtDinheiro(vencendo.reduce((t,c)=>t+(Number(c.valor)||0),0))} a receber` : "";
  $("#receitaMes").textContent = fmtDinheiro(ativos.reduce((t,c)=>t+(Number(c.valor)||0),0));

  const seloA = $("#seloAgendados"), seloV = $("#seloVencendo");
  const lembretesHoje = agendados.filter(c => { const d = diasAte(c.entrada); return d !== null && d <= 0; });
  seloA.hidden = !lembretesHoje.length; seloA.textContent = lembretesHoje.length;
  seloV.hidden = !(vencendo.length + vencidos.length);
  seloV.textContent = vencendo.length + vencidos.length;

  // Lembretes do dia
  $("#lembretes").innerHTML = lembretesHoje.map(c => `
    <div class="lembrete">
      <strong>🔔 Mandar mensagem para vender acesso</strong>
      Hoje é o dia de vender o acesso para <b>${esc(c.nome)}</b> (${esc(c.plano)} · ${fmtDinheiro(c.valor)}).
      <div class="acoes">
        <button class="whats" data-acao="vender" data-id="${c.id}">Mandar no WhatsApp</button>
        <button class="renovar" data-acao="ativar" data-id="${c.id}">Já vendi · ativar</button>
      </div>
    </div>`).join("");

  // Aba clientes (busca + filtro)
  const termo = $("#busca").value.trim().toLowerCase();
  let lista = clientes.filter(c => situacao(c) !== "agendado");
  if (filtro !== "todos") lista = lista.filter(c => situacao(c) === filtro || (filtro === "ativo" && situacao(c) === "vencendo"));
  if (termo) lista = lista.filter(c =>
    c.nome.toLowerCase().includes(termo) || String(c.whatsapp||"").replace(/\D/g,"").includes(termo.replace(/\D/g,"")));
  $("#listaClientes").innerHTML = lista.length
    ? ordenar(lista).map(cartaoCliente).join("")
    : (clientes.length
        ? listaVazia("Nenhum cliente aqui", "Muda o filtro ou a busca para ver os outros.")
        : listaVazia("Nenhum cliente cadastrado ainda", "Toca em <b>Novo</b> aqui embaixo e cadastra teu primeiro cliente, ou agenda quem vai entrar até o fim de janeiro."));

  // Aba agendados
  $("#listaAgendados").innerHTML = agendados.length
    ? ordenar(agendados).map(cartaoCliente).join("")
    : listaVazia("Ninguém agendado", "Cadastra em <b>Novo</b> com a situação “Agendado para entrar” e a data. No dia, o painel te avisa para vender o acesso.");

  // Aba vencendo
  const listaV = [...vencendo, ...vencidos];
  $("#listaVencendo").innerHTML = listaV.length
    ? ordenar(listaV).map(cartaoCliente).join("")
    : listaVazia("Nada vencendo", "Nenhum cliente vence nos próximos 7 dias. 🎉");
}

/* ---------- ações ---------- */
function achar(id) { return clientes.find(c => c.id === id); }

document.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-acao]");
  if (!btn) return;
  const c = achar(btn.dataset.id);
  if (!c) return;
  const acao = btn.dataset.acao;

  if (acao === "mensagem") abrirModal(c, situacao(c) === "agendado" ? "venda" : "vencimento");
  else if (acao === "vender") abrirWhats(c, "venda");
  else if (acao === "ativar") {
    c.situacao = "ativo";
    if (!c.vencimento || diasAte(c.vencimento) < 0)
      c.vencimento = somarDias(paraISO(hoje()), MESES_PLANO[c.plano] || 30);
    if (!c.entrada) c.entrada = paraISO(hoje());
    salvarClientes(); desenhar(); avisar(`${c.nome} agora está ativo`);
  }
  else if (acao === "desativar") {
    c.situacao = "inativo";
    salvarClientes(); desenhar(); avisar(`${c.nome} desativado`);
  }
  else if (acao === "renovar") {
    const base = (c.vencimento && diasAte(c.vencimento) >= 0) ? c.vencimento : paraISO(hoje());
    c.vencimento = somarDias(base, MESES_PLANO[c.plano] || 30);
    c.situacao = "ativo";
    salvarClientes(); desenhar();
    avisar(`Renovado! Novo vencimento: ${fmtData(c.vencimento)}`);
  }
  else if (acao === "editar") preencherForm(c);
  else if (acao === "excluir") {
    if (confirm(`Excluir ${c.nome} do painel?`)) {
      clientes = clientes.filter(x => x.id !== c.id);
      salvarClientes(); desenhar(); avisar("Cliente excluído");
    }
  }
});

/* ---------- abas e filtros ---------- */
function trocarAba(nome) {
  $$("nav.abas button").forEach(b => b.classList.toggle("ativo", b.dataset.aba === nome));
  $$(".aba").forEach(a => a.classList.toggle("ativa", a.id === "aba-" + nome));
  window.scrollTo({ top: 0 });
}
$$("nav.abas button").forEach(b => b.addEventListener("click", () => trocarAba(b.dataset.aba)));
$$("#filtros button").forEach(b => b.addEventListener("click", () => {
  filtro = b.dataset.filtro;
  $$("#filtros button").forEach(x => x.classList.toggle("ativo", x === b));
  desenhar();
}));
$("#busca").addEventListener("input", desenhar);

/* ---------- formulário ---------- */
function preencherForm(c) {
  $("#fId").value = c.id;
  $("#fNome").value = c.nome || "";
  $("#fWhats").value = c.whatsapp || "";
  $("#fPlano").value = c.plano || "Mensal";
  $("#fValor").value = c.valor ? String(c.valor).replace(".", ",") : "";
  $("#fEntrada").value = c.entrada || "";
  $("#fVencimento").value = c.vencimento || "";
  $("#fSituacao").value = c.situacao || "ativo";
  $("#tituloForm").textContent = "Editar cliente";
  $("#btnSalvar").textContent = "Salvar alterações";
  $("#btnCancelarEdicao").hidden = false;
  trocarAba("novo");
}
function limparForm() {
  $("#formCliente").reset();
  $("#fId").value = "";
  $("#fEntrada").value = paraISO(hoje());
  $("#fVencimento").value = somarDias(paraISO(hoje()), 30);
  $("#tituloForm").textContent = "Novo cliente";
  $("#btnSalvar").textContent = "Salvar cliente";
  $("#btnCancelarEdicao").hidden = true;
}
$("#btnCancelarEdicao").addEventListener("click", limparForm);
$("#fPlano").addEventListener("change", () => {
  const entrada = $("#fEntrada").value || paraISO(hoje());
  $("#fVencimento").value = somarDias(entrada, MESES_PLANO[$("#fPlano").value] || 30);
});
$("#fEntrada").addEventListener("change", () => {
  if ($("#fEntrada").value)
    $("#fVencimento").value = somarDias($("#fEntrada").value, MESES_PLANO[$("#fPlano").value] || 30);
});
$("#formCliente").addEventListener("submit", (e) => {
  e.preventDefault();
  const dados = {
    nome: $("#fNome").value.trim(),
    whatsapp: $("#fWhats").value.trim(),
    plano: $("#fPlano").value,
    valor: parseValor($("#fValor").value),
    entrada: $("#fEntrada").value || paraISO(hoje()),
    vencimento: $("#fVencimento").value || "",
    situacao: $("#fSituacao").value
  };
  if (!dados.nome) return;
  if (!dados.vencimento)
    dados.vencimento = somarDias(dados.entrada, MESES_PLANO[dados.plano] || 30);
  const id = $("#fId").value;
  if (id) {
    Object.assign(achar(id), dados);
    avisar("Cliente atualizado");
  } else {
    clientes.push({ id: Date.now().toString(36) + Math.random().toString(36).slice(2,7), ...dados });
    avisar(dados.situacao === "agendado"
      ? `Agendado! Te aviso em ${fmtData(dados.entrada)} para vender o acesso`
      : "Cliente cadastrado");
  }
  salvarClientes(); limparForm(); desenhar();
  trocarAba(dados.situacao === "agendado" ? "agendados" : "clientes");
  verificarLembretes();
});

/* ---------- configurações ---------- */
$("#cfgPix").value = config.pix;
$("#btnSalvarPix").addEventListener("click", () => {
  config.pix = $("#cfgPix").value.trim() || PIX_PADRAO;
  salvarConfig(); avisar("Chave Pix salva");
});
$("#btnBackup").addEventListener("click", () => {
  const blob = new Blob([JSON.stringify({ clientes, config }, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "painel-dock-tv-backup.json";
  a.click();
  URL.revokeObjectURL(a.href);
});
$("#inputBackup").addEventListener("change", async (e) => {
  const arq = e.target.files[0]; if (!arq) return;
  try {
    const dados = JSON.parse(await arq.text());
    if (!Array.isArray(dados.clientes)) throw new Error("formato");
    if (!confirm(`Restaurar ${dados.clientes.length} cliente(s)? Isso troca a lista atual.`)) return;
    clientes = dados.clientes;
    if (dados.config) { config = Object.assign(config, dados.config); $("#cfgPix").value = config.pix; salvarConfig(); }
    salvarClientes(); desenhar(); avisar("Cópia restaurada");
  } catch { avisar("Esse arquivo não é uma cópia válida do painel"); }
  e.target.value = "";
});

/* ---------- modal de mensagem ---------- */
function abrirModal(c, tipo) {
  modalCliente = c; modalTipo = tipo;
  $("#modalTitulo").textContent = "Mensagem automática";
  $("#modalSub").textContent = `Para ${c.nome} · ${c.plano} · ${fmtDinheiro(c.valor)}`;
  atualizarModal();
  $("#modalMsg").hidden = false;
}
function atualizarModal() {
  $$("#modalMsg .modal-opcoes button").forEach(b =>
    b.classList.toggle("ativo", b.dataset.tipo === modalTipo));
  $("#modalPrevia").textContent = montarMensagem(modalCliente, modalTipo);
}
$$("#modalMsg .modal-opcoes button").forEach(b => b.addEventListener("click", () => {
  modalTipo = b.dataset.tipo; atualizarModal();
}));
$("#btnEnviarWhats").addEventListener("click", () => {
  abrirWhats(modalCliente, modalTipo);
  $("#modalMsg").hidden = true;
});
$("#btnFecharModal").addEventListener("click", () => $("#modalMsg").hidden = true);
$("#modalMsg").addEventListener("click", (e) => { if (e.target.id === "modalMsg") $("#modalMsg").hidden = true; });

/* ---------- tela de entrada ---------- */
const splash = $("#splash");
function fecharSplash() { splash.classList.add("sumiu"); setTimeout(() => splash.remove(), 600); }
splash.addEventListener("click", fecharSplash);
setTimeout(() => { if (document.body.contains(splash)) fecharSplash(); }, 3500);

/* ---------- instalação (PWA) ---------- */
let promptInstalar = null;
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault(); promptInstalar = e; $("#btnInstalar").hidden = false;
});
$("#btnInstalar").addEventListener("click", async () => {
  if (!promptInstalar) return;
  promptInstalar.prompt();
  await promptInstalar.userChoice;
  promptInstalar = null; $("#btnInstalar").hidden = true;
});

/* ---------- notificações locais + Firebase (FCM) ---------- */
let registroSW = null;
async function registrarSW() {
  if (!("serviceWorker" in navigator)) return null;
  try {
    registroSW = await navigator.serviceWorker.register("sw.js");
    return registroSW;
  } catch { return null; }
}
function statusNotif() {
  const el = $("#statusNotif");
  if (!("Notification" in window)) { el.textContent = "Este aparelho não suporta notificação no navegador."; return; }
  if (Notification.permission === "granted")
    el.textContent = "Notificações ativadas neste aparelho. ✅";
  else if (Notification.permission === "denied")
    el.textContent = "Notificação bloqueada. Libera nas configurações do navegador/app para receber os avisos.";
}
async function mostrarNotificacao(titulo, corpo, tag) {
  if (!("Notification" in window) || Notification.permission !== "granted") return;
  const opcoes = { body: corpo, icon: "icons/icon-192.png", badge: "icons/icon-96.png", tag, lang: "pt-BR" };
  try {
    const reg = registroSW || await navigator.serviceWorker.ready;
    await reg.showNotification(titulo, opcoes);
  } catch { try { new Notification(titulo, opcoes); } catch {} }
}
/* Avisa 1 vez por dia por cliente: agendado do dia e vencimento próximo.
   Funciona com o app aberto ou em segundo plano. Com o app totalmente
   fechado, quem avisa é o push do Firebase (ver README). */
function verificarLembretes() {
  if (!("Notification" in window) || Notification.permission !== "granted") return;
  const jaAvisou = carregar(CHAVE_NOTIF, {});
  const hojeISO = paraISO(hoje());
  let mudou = false;
  for (const c of clientes) {
    const s = situacao(c);
    let chave = null, titulo = "", corpo = "";
    if (s === "agendado" && diasAte(c.entrada) !== null && diasAte(c.entrada) <= 0) {
      chave = `venda-${c.id}-${hojeISO}`;
      titulo = "Painel Dock Tv — vender acesso";
      corpo = `Mandar mensagem para vender acesso a ${c.nome} (${c.plano} · ${fmtDinheiro(c.valor)}).`;
    } else if (s === "vencendo") {
      chave = `venc-${c.id}-${hojeISO}`;
      titulo = "Painel Dock Tv — vencimento próximo";
      corpo = `${c.nome} vence em ${fmtData(c.vencimento)} (${fmtDinheiro(c.valor)}). Manda o aviso no WhatsApp.`;
    }
    if (chave && !jaAvisou[chave]) {
      jaAvisou[chave] = 1; mudou = true;
      mostrarNotificacao(titulo, corpo, chave);
    }
  }
  if (mudou) localStorage.setItem(CHAVE_NOTIF, JSON.stringify(jaAvisou));
}
$("#btnNotificacoes").addEventListener("click", async () => {
  if (!("Notification" in window)) { avisar("Este aparelho não suporta notificação"); return; }
  const permissao = await Notification.requestPermission();
  statusNotif();
  if (permissao === "granted") {
    avisar("Notificações ativadas");
    await ligarFirebasePush();
    verificarLembretes();
  } else avisar("Notificação não foi liberada");
});

/* ---------- Firebase (opcional): Firestore + FCM ----------
   Só liga se firebase-config.js estiver preenchido. Sem isso,
   o painel segue 100% local. */
function firebaseConfigurado() {
  const f = window.PAINEL_FIREBASE;
  return f && f.apiKey && f.apiKey !== "COLE_AQUI" && f.projectId !== "COLE_AQUI";
}
let firestore = null;
async function carregarFirebase() {
  if (!firebaseConfigurado()) return null;
  if (window.__painelFirebase) return window.__painelFirebase;
  const base = "https://www.gstatic.com/firebasejs/10.14.1/";
  const [{ initializeApp }, firestoreMod, messagingMod] = await Promise.all([
    import(base + "firebase-app.js"),
    import(base + "firebase-firestore.js"),
    import(base + "firebase-messaging.js").catch(() => null)
  ]);
  const app = initializeApp(window.PAINEL_FIREBASE);
  firestore = firestoreMod.getFirestore(app);
  window.__painelFirebase = { app, firestoreMod, messagingMod };
  return window.__painelFirebase;
}
async function sincronizarFirestore() {
  if (!firebaseConfigurado()) return;
  try {
    const fb = await carregarFirebase();
    const { doc, setDoc } = fb.firestoreMod;
    await setDoc(doc(firestore, "painel", "clientes"), {
      clientes, atualizadoEm: new Date().toISOString()
    });
  } catch { /* sem internet ou sem permissão: segue local */ }
}
async function ligarFirebasePush() {
  if (!firebaseConfigurado()) return;
  try {
    const fb = await carregarFirebase();
    if (!fb.messagingMod) return;
    const { getMessaging, getToken, onMessage } = fb.messagingMod;
    const messaging = getMessaging(fb.app);
    const reg = registroSW || await navigator.serviceWorker.ready;
    const token = await getToken(messaging, {
      vapidKey: window.PAINEL_FIREBASE.vapidKey,
      serviceWorkerRegistration: reg
    });
    if (token) {
      const { doc, setDoc } = fb.firestoreMod;
      await setDoc(doc(firestore, "painel", "aparelhos"), {
        tokens: [token], atualizadoEm: new Date().toISOString()
      }, { merge: true });
    }
    onMessage(messaging, (payload) => {
      const n = payload.notification || {};
      mostrarNotificacao(n.title || "Painel Dock Tv", n.body || "", "fcm");
      desenhar();
    });
  } catch { /* push é opcional; lembrete local continua */ }
}

/* ---------- início ---------- */
$("#dataHoje").textContent = hoje().toLocaleDateString("pt-BR",
  { weekday: "long", day: "numeric", month: "long" });
limparForm();
desenhar();
statusNotif();
registrarSW().then(() => {
  verificarLembretes();
  if ("Notification" in window && Notification.permission === "granted") ligarFirebasePush();
});
setInterval(() => { desenhar(); verificarLembretes(); }, 30 * 60 * 1000);
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) { desenhar(); verificarLembretes(); }
});
