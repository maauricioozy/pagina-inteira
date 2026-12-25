// Recebe o clique no ícone, faz uma captura por vez e abre a tela de resultado.

import { capturar } from './captura.js';
import { guardar, limpar } from './banco.js';
import { dormir } from './motores.js';

const trabalhos = new Map();    // aba -> { controle, estado, fim }
const recados = new Map();      // aba -> erro que a pessoa ainda não viu
const janelinhas = new Map();   // aba -> porta da janelinha aberta
let vez = Promise.resolve();    // fila: uma captura de cada vez

/**
 * Quem começa a captura é o clique, porque ele já vem com a aba clicada. A janelinha demora a abrir, e quem trocava
 * de aba antes disso ficava sem captura ou com a da aba errada.
 */
chrome.action.onClicked.addListener(async (aba) => {
  if (await trocaram()) {
    // A janelinha avisa e recomeça a extensão. Se ela não abrir, ou se fechar antes de conseguir pedir, recomeça daqui.
    setTimeout(() => chrome.runtime.reload(), 4000);
    if (!await abrirJanelinha(aba)) chrome.runtime.reload();
    return;
  }
  if (!recados.has(aba.id)) comecar(aba.id);
  abrirJanelinha(aba);
});

/** Os arquivos da pasta são de outra versão: este código, que o Chrome guardou ao carregar a extensão, é o antigo. */
const trocaram = () => fetch('manifest.json').then((r) => r.json())
  .then((m) => m.version !== chrome.runtime.getManifest().version).catch(() => false);

/**
 * Só abre na aba da captura, e não fica presa ao ícone, senão o próximo clique não chegaria aqui. Quem clica pelo menu
 * de extensões ainda está com ele aberto, e o Chrome recusa a janelinha até o menu sumir: por isso as tentativas.
 */
async function abrirJanelinha({ id: tabId, windowId }) {
  for (let i = 0; i < 15 && !janelinhas.has(tabId); i++) {
    try {
      await chrome.action.setPopup({ tabId, popup: `popup.html?aba=${tabId}` });
      const abriu = chrome.action.openPopup({ windowId });
      chrome.action.setPopup({ tabId, popup: '' }).catch(() => {});
      await abriu;
      return true;
    } catch {
      const aba = await chrome.tabs.get(tabId).catch(() => null);
      if (!aba?.active) return false; // a pessoa já foi para outra aba: a captura segue sem a janelinha
      await dormir(80);
    }
  }
  return janelinhas.has(tabId);
}

chrome.runtime.onConnect.addListener((porta) => {
  if (porta.name !== 'janelinha') return; // a porta "pagina" só avisa, a cada lado, que o outro saiu do ar
  let tabId = null;
  porta.onMessage.addListener((m) => {
    if (m.tipo === 'abrir') {
      tabId = m.tabId;
      janelinhas.set(tabId, porta);
      const recado = recados.get(tabId);
      if (trabalhos.has(tabId)) porta.postMessage(trabalhos.get(tabId).estado);
      else if (recado) { porta.postMessage(recado); esquecer(tabId); }
      else porta.postMessage({ fase: 'pronto' }); // acabou antes de a janelinha abrir
    } else if (m.tipo === 'comecar') comecar(tabId, m.semRolar);
    else if (m.tipo === 'cancelar') cancelar(tabId);
    else if (m.tipo === 'parar') { const t = trabalhos.get(tabId); if (t) t.controle.parar = true; }
  });
  porta.onDisconnect.addListener(() => { if (janelinhas.get(tabId) === porta) janelinhas.delete(tabId); });
});

/** Pedido da tela de resultado: capturar a mesma aba de novo, sem rolar. */
chrome.runtime.onMessage.addListener((m, _de, responder) => {
  if (m.tipo !== 'refazer') return;
  refazer(m).then(() => responder({ ok: true }), () => responder({ ok: false }));
  return true;
});

async function refazer({ tabId, semRolar }) {
  // O acesso dado pelo clique vale enquanto a aba não muda de endereço.
  await chrome.scripting.executeScript({ target: { tabId }, func: () => 0 });
  const aba = await chrome.tabs.update(tabId, { active: true });
  // A imagem já aparece na tela de resultado enquanto a captura dela ainda apaga as antigas. Em disco lento, isso demora.
  await trabalhos.get(tabId)?.fim;
  comecar(tabId, semRolar);
  abrirJanelinha(aba);
}

chrome.runtime.onStartup.addListener(() => { limpar().catch(() => {}); });

function esquecer(tabId) {
  recados.delete(tabId);
  selo(tabId, '');
}

function selo(tabId, texto, cor = '#0f7b6c', titulo = '') {
  const nada = () => {}; // a aba pode ter sido fechada
  chrome.action.setBadgeText({ tabId, text: texto }).catch(nada);
  if (texto) {
    chrome.action.setBadgeBackgroundColor({ tabId, color: cor }).catch(nada);
    chrome.action.setBadgeTextColor({ tabId, color: '#ffffff' }).catch(nada);
  }
  chrome.action.setTitle({ tabId, title: titulo || chrome.runtime.getManifest().action.default_title }).catch(nada);
}

function contar(tabId, estado) {
  const t = trabalhos.get(tabId);
  if (t) t.estado = estado;
  try { janelinhas.get(tabId)?.postMessage(estado); } catch { /* fechou agora */ }
  if (estado.fase === 'capturando') selo(tabId, Math.min(99, Math.round(100 * estado.feito / estado.total)) + '%');
  // Quem está na fila precisa saber por que a vez não chega.
  const fila = estado.fase === 'minimizada' ? 'filaParada' : 'fila';
  if (!naFila(estado)) for (const [outra, o] of trabalhos) if (naFila(o.estado) && o.estado.fase !== fila) contar(outra, { fase: fila });
}

const naFila = (estado) => estado.fase.startsWith('fila');

function cancelar(tabId) {
  const t = trabalhos.get(tabId);
  if (!t) return;
  t.controle.cancelado = true;
  if (!naFila(t.estado)) return;
  trabalhos.delete(tabId); // ainda não começou: sai da fila na hora
  avisar(tabId, { fase: 'erro', motivo: 'cancelada', mensagem: 'Ela ainda estava na fila, e a página nem foi tocada.' });
}

function comecar(tabId, semRolar = false) {
  if (tabId == null || trabalhos.has(tabId)) return;
  const trabalho = { controle: { cancelado: false, parar: false }, estado: { fase: trabalhos.size ? 'fila' : 'preparando' } };
  trabalhos.set(tabId, trabalho);
  esquecer(tabId);
  contar(tabId, trabalho.estado);
  vez = trabalho.fim = vez.then(() => fazer(tabId, trabalho.controle, semRolar)).catch((e) => console.error(e));
}

async function fazer(tabId, controle, semRolar) {
  if (trabalhos.get(tabId)?.controle !== controle) return; // saiu da fila
  const inicio = performance.now();
  const id = `${Date.now()}`;
  let abriu = null;
  try {
    const aba = await chrome.tabs.get(tabId);
    const captura = await capturar(aba, {
      controle, semRolar,
      aoProgresso: (e) => contar(tabId, e),
      aoFotografar: () => { abriu = abrirResultado(id, tabId); }
    });
    abriu ??= abrirResultado(id, tabId);
    await guardar({ ...captura, id, tabId, criada: Date.now(), ms: Math.round(performance.now() - inicio) });
    await abriu;
    chrome.runtime.sendMessage({ tipo: 'pronta', id }).catch(() => {});
    trabalhos.delete(tabId);
    selo(tabId, '');
    try { janelinhas.get(tabId)?.postMessage({ fase: 'pronto' }); } catch { /* já fechou */ }
  } catch (e) {
    trabalhos.delete(tabId);
    if (!e.motivo) console.error('Página Inteira:', e);
    const erro = { fase: 'erro', motivo: e.motivo || 'inesperado', mensagem: e.motivo ? e.message : `Algo inesperado aconteceu (${e.message}). Tente de novo.` };
    if (e.name === 'QuotaExceededError') erro.mensagem = 'A captura não coube no disco. Libere espaço e tente de novo.';
    const contado = abriu && await guardar({ id, criada: Date.now(), erro: erro.mensagem }).then(() => true, () => false);
    if (contado && !janelinhas.has(tabId)) selo(tabId, ''); // a tela de resultado já conta o que houve
    else if (e.motivo !== 'fechou') await avisar(tabId, erro);
  }
}

/** O erro aparece na janelinha. Se ela já fechou, tenta abrir de novo; em último caso fica o "!" no ícone. */
async function avisar(tabId, erro) {
  const porta = janelinhas.get(tabId);
  if (porta) {
    selo(tabId, '');
    porta.postMessage(erro);
    return;
  }
  if (erro.motivo === 'cancelada') { selo(tabId, ''); return; }
  recados.set(tabId, erro);
  selo(tabId, '!', '#b3261e', `${erro.mensagem} Clique para ver.`);
  const aba = await chrome.tabs.get(tabId).catch(() => null);
  if (aba?.active) await abrirJanelinha(aba);
}

/** Abre ao lado da página, na mesma janela. Só toma a frente se a pessoa ainda estiver nela. */
async function abrirResultado(id, tabId) {
  const url = chrome.runtime.getURL(`viewer.html?id=${id}`);
  try {
    const aba = await chrome.tabs.get(tabId);
    return await chrome.tabs.create({ url, active: aba.active, index: aba.index + 1, windowId: aba.windowId, ...(aba.incognito ? {} : { openerTabId: tabId }) });
  } catch {
    return chrome.tabs.create({ url }).catch(() => chrome.windows.create({ url }));
  }
}
