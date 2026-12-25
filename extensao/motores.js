// Os dois jeitos de fotografar a aba.
//
// Depurador: rápido (cerca de 20 ms por foto) e funciona mesmo se a pessoa trocar de aba. É ele que
//   faz aparecer a barra "Página Inteira começou a depurar este navegador" enquanto captura.
// Visível: usa só a foto comum da aba. Fica de reserva para quando o Chrome não deixa depurar. O
//   Chrome limita a duas fotos por segundo, e a aba precisa ficar à frente.

export const dormir = (ms) => new Promise((ok) => setTimeout(ok, ms));

export class Falha extends Error {
  constructor(motivo, mensagem) {
    super(mensagem);
    this.motivo = motivo;
  }
}

export class SemMemoria extends Falha {
  constructor() { super('memoria', 'Faltou memória no computador para montar a imagem. Feche algumas abas e tente de novo.'); }
}

/** Nada nesta extensão espera para sempre. */
export function comLimite(promessa, ms, mensagem) {
  let relogio;
  const limite = new Promise((_, erro) => {
    relogio = setTimeout(() => erro(new Falha('demorou', mensagem)), ms);
  });
  return Promise.race([promessa, limite]).finally(() => clearTimeout(relogio));
}

/**
 * Com a janela minimizada o Chrome não desenha a página, e sem desenho não há foto nem conteúdo novo: a captura
 * espera a janela voltar e segue de onde estava. Devolve true se precisou esperar.
 */
async function esperarJanela(tabId, aoPausar, desistiu = () => false) {
  for (let i = 0; !desistiu(); i++) {
    const { windowId } = await chrome.tabs.get(tabId);
    if ((await chrome.windows.get(windowId)).state !== 'minimized') return i > 0;
    if (i > 2400) throw new Falha('minimizada', 'A janela ficou minimizada por mais de dez minutos, e o Chrome não desenha página minimizada. Abra a janela e capture de novo.');
    aoPausar?.('minimizada');
    await dormir(250);
  }
  return true;
}

/** exemplo.com.br e www.exemplo.com.br são a mesma casa. */
const casaDe = (nome) => nome.split('.').slice(/\.(com?|net|org|gov|edu)\.[a-z]{2}$/.test(nome) ? -3 : -2).join('.');

/** Sem memória, o Chrome diz que a foto não pode ser lida. Costuma faltar por um instante: tenta de novo. */
async function abrirFoto(endereco) {
  for (let espera = 100; espera < 3000; espera *= 2) {
    try { return await createImageBitmap(await (await fetch(endereco)).blob()); } catch { await dormir(espera); }
  }
  throw new SemMemoria();
}

function paraImagem(endereco) {
  const imagem = abrirFoto(endereco);
  imagem.catch(() => {}); // quem espera pela imagem recebe o erro; se a captura parou antes, ninguém espera
  return imagem;
}

export class MotorDepurador {
  nome = 'depurador';
  solto = null;           // motivo, se o Chrome ou a pessoa desligou a depuração
  pedidos = new Map();    // o que a página está baixando agora
  chegados = [];          // o que chegou há pouco
  credito = new Map();    // tipo de pedido -> em quantas telas ainda vale esperar por ele
  #alvo;
  #casa;
  #preso = false;
  #assistida = false;

  static async abrir(tabId, url, { aoPausar } = {}) {
    const motor = new MotorDepurador();
    motor.#alvo = { tabId };
    motor.aoPausar = aoPausar;
    motor.#casa = casaDe(new URL(url).hostname);
    chrome.debugger.onEvent.addListener(motor.#aoEvento);
    chrome.debugger.onDetach.addListener(motor.#aoSoltar);
    try {
      await comLimite(chrome.debugger.attach(motor.#alvo, '1.3'), 8000, 'O Chrome não respondeu ao pedido de captura.');
      motor.#preso = true;
      await motor.comando('Network.enable', { maxTotalBufferSize: 0, maxResourceBufferSize: 0 });
      await motor.comando('Emulation.setFocusEmulationEnabled', { enabled: true }).catch(() => {});
      return motor;
    } catch (e) {
      await motor.fechar();
      throw e;
    }
  }

  /**
   * Pedidos parecidos contam como um só tipo: no próprio site, o caminho sem os números; fora dele
   * (anúncio, medição de audiência, depósito de imagens), o nome do servidor.
   */
  #tipo(url) {
    const { hostname, pathname } = new URL(url);
    return casaDe(hostname) === this.#casa ? hostname + pathname.replace(/[\da-f-]{8,}|\d+/gi, '#') : hostname;
  }

  #aoEvento = (fonte, metodo, p) => {
    if (fonte.tabId !== this.#alvo.tabId) return;
    if (metodo === 'Network.requestWillBeSent') {
      if (!['XHR', 'Fetch', 'Script', 'Document', 'Stylesheet'].includes(p.type)) return;
      this.pedidos.set(p.requestId, { tipo: this.#tipo(p.request.url), desde: performance.now() });
      return;
    }
    const pedido = this.pedidos.get(p.requestId);
    if (!pedido) return;
    if (metodo === 'Network.loadingFinished' || metodo === 'Network.loadingFailed') {
      this.pedidos.delete(p.requestId);
      pedido.chegou = performance.now();
      this.chegados.push(pedido);
    } else if (metodo === 'Network.responseReceived') {
      // Quando o site não lê a resposta até o fim, o aviso de término nunca chega.
      pedido.chegou = performance.now();
    }
  };

  #aoSoltar = (fonte, motivo) => {
    if (fonte.tabId !== this.#alvo.tabId) return;
    this.#preso = false;
    this.solto = motivo;
  };

  esperarJanela() { return esperarJanela(this.#alvo.tabId, this.aoPausar, () => this.solto); }

  /** @param repetir  refaz o pedido sem resposta ou recusado, logo no começo e depois cada vez mais espaçado */
  async comando(metodo, parametros = {}, { repetir = false } = {}) {
    const respostas = [];
    const pedir = () => {
      const resposta = chrome.debugger.sendCommand(this.#alvo, metodo, parametros).then((valor) => ({ valor }), (e) => {
        if (repetir && /unable to capture/i.test(e.message)) return new Promise(() => {}); // vale como sem resposta
        throw e;
      });
      resposta.catch(() => {}); // a que sobrar não tem quem a espere
      respostas.push(resposta);
    };
    try {
      pedir();
      for (let prazo = performance.now() + 15000, espera = repetir ? 60 : 1000; ; espera = Math.min(1000, espera * 2)) {
        const r = await Promise.race([...respostas, dormir(espera)]);
        if (r) return r.valor;
        if (await this.esperarJanela()) prazo = performance.now() + 15000;
        else if (performance.now() > prazo) throw new Falha('demorou', 'A página parou de responder.');
        if (repetir) {
          if (espera > 240 || (espera > 60 && !(await chrome.tabs.get(this.#alvo.tabId)).active)) this.#assistir();
          pedir();
        }
      }
    } catch (e) {
      // O Chrome derruba o pedido em andamento antes de contar quem desligou: espera o motivo chegar.
      if (/detached|not attached/i.test(e.message)) for (let i = 0; i < 20 && !this.solto; i++) await dormir(15);
      throw e;
    }
  }

  /**
   * Página que não aparece na tela o Chrome desenha uma vez por segundo, e a que tem quadro de outro site espera por
   * isso em quase toda foto. Com uma gravação de tela ligada, mesmo minúscula, ela volta ao ritmo normal, sem perceber
   * nada. Os quadros da gravação não servem para nada: depois de três sem resposta o Chrome deixa de mandar. Ela acaba
   * junto com a depuração.
   */
  #assistir() {
    if (this.#assistida) return;
    this.#assistida = true;
    chrome.debugger.sendCommand(this.#alvo, 'Page.startScreencast', { format: 'jpeg', quality: 1, maxWidth: 32, maxHeight: 32 })
      .catch(() => { this.#assistida = false; });
  }

  /**
   * Com a página atrás de outra aba ou de outra janela, o Chrome muitas vezes só devolve uma foto quando recebe o
   * pedido da seguinte. Por isso ele é repetido, e nunca com recorte: um que se atrase corta também a foto seguinte.
   */
  fotografar(parametros) { return this.comando('Page.captureScreenshot', parametros, { repetir: true }); }

  /** Tira a foto e devolve a promessa da imagem, que vai sendo aberta enquanto a página é conferida. */
  async foto() {
    const { data } = await this.fotografar({ format: 'png', optimizeForSpeed: true });
    return { imagem: paraImagem('data:image/png;base64,' + data) };
  }

  /** Pedidos à rede que começaram depois de `desde` e ainda não terminaram. */
  baixando(desde, { mexida = -1, todos = false } = {}) {
    // `mexida`: há quantos ms a página mudou. Se foi depois da resposta, ela já foi aproveitada.
    const agora = performance.now();
    return [...this.pedidos.values()].filter((p) => p.desde >= desde &&
      !(p.chegou && (agora - p.chegou > 250 || (mexida >= 0 && agora - p.chegou > mexida))) &&
      (todos || this.#creditoDe(p.tipo) > 0));
  }

  /** O que vem de fora do site costuma ser anúncio ou medição de audiência: começa com menos crédito. */
  #creditoDe(tipo) { return this.credito.get(tipo) ?? (tipo.includes('/') ? 3 : 1); }

  /**
   * Quais pedidos trouxeram algo para a tela? Os que nunca trazem deixam de ser esperados, e voltam
   * a ser assim que um deles trouxer. `novidades`: momentos em que entrou conteúdo à vista.
   */
  aprender(esperados, novidades) {
    const serviu = new Map();
    for (const p of new Set([...this.chegados, ...esperados])) {
      const util = novidades.some((t) => t > p.chegou - 15 && t < p.chegou + 400);
      if (util || esperados.has(p)) serviu.set(p.tipo, util || !!serviu.get(p.tipo));
    }
    for (const [tipo, util] of serviu) this.credito.set(tipo, util ? 3 : this.#creditoDe(tipo) - 1);
    this.chegados = [];
  }

  async fechar() {
    chrome.debugger.onEvent.removeListener(this.#aoEvento);
    chrome.debugger.onDetach.removeListener(this.#aoSoltar);
    if (!this.#preso) return;
    this.#preso = false;
    await comLimite(chrome.debugger.detach(this.#alvo), 3000, '').catch(() => {});
  }
}

export class MotorVisivel {
  nome = 'visivel';
  solto = null;
  #tabId;
  #proxima = 0;

  constructor(tabId, { aoPausar } = {}) {
    this.#tabId = tabId;
    this.aoPausar = aoPausar;
  }

  esperarJanela() { return esperarJanela(this.#tabId, this.aoPausar); }

  /** A foto comum pega a aba que estiver à frente. Se a pessoa saiu dela, espera voltar. */
  async #abaNaFrente() {
    for (let i = 0; i < 240; i++) {
      await this.esperarJanela();
      const aba = await chrome.tabs.get(this.#tabId);
      if (aba.active) return aba;
      this.aoPausar?.('pausado');
      await dormir(250);
    }
    throw new Falha('aba', 'Você saiu da aba e a captura ficou esperando por um minuto. Volte à aba e tente de novo.');
  }

  async foto() {
    for (let tentativa = 0; tentativa < 8; tentativa++) {
      await dormir(Math.max(60, this.#proxima - performance.now()));
      const antes = await this.#abaNaFrente();
      this.#proxima = performance.now() + 510;
      let endereco;
      try {
        endereco = await comLimite(chrome.tabs.captureVisibleTab(antes.windowId, { format: 'png' }), 10000, 'O Chrome não devolveu a foto da aba.');
      } catch (e) {
        if (!/MAX_CAPTURE|quota/i.test(e.message)) throw e;
        this.#proxima = performance.now() + 700;
        continue;
      }
      const depois = await chrome.tabs.get(this.#tabId);
      if (depois.active && depois.windowId === antes.windowId) return { imagem: paraImagem(endereco) };
    }
    throw new Falha('foto', 'O Chrome recusou as fotos seguidas da aba. Espere alguns segundos e tente de novo.');
  }

  baixando() { return []; }
  aprender() {}
  async fechar() {}
}
