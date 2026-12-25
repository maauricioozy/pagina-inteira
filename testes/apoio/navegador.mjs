// Abre um Chromium de teste com perfil temporário, carrega a extensão e age como uma pessoa:
// clica no ícone, espera a aba de resultado e lê a imagem.
import { chromium } from 'playwright';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
export const EXTENSAO = path.resolve(process.env.EXTENSAO || path.join(AQUI, '../../extensao'));
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));

/** Copia a extensão para uma pasta temporária e muda o manifesto (para testar sem uma permissão, por exemplo). */
export function copiaDaExtensao(mudar) {
  const pasta = mkdtempSync(path.join(tmpdir(), 'pagina-inteira-copia-'));
  cpSync(EXTENSAO, pasta, { recursive: true, filter: (de) => !de.endsWith('.pdf') });
  const arquivo = path.join(pasta, 'manifest.json');
  const manifesto = JSON.parse(readFileSync(arquivo, 'utf8'));
  mudar(manifesto);
  writeFileSync(arquivo, JSON.stringify(manifesto));
  return { pasta, apagar: () => rmSync(pasta, { recursive: true, force: true }) };
}

/** Recém-instalada ou reiniciada, a extensão ainda não ouve o ícone. A ida e volta ao Chrome confirma que já ouve. */
async function pronta(sw) {
  for (let i = 0; i < 250 && !await sw.evaluate(() => chrome.runtime.onConnect.hasListeners()).catch(() => false); i++) await dormir(20);
  await sw.evaluate(() => chrome.action.getBadgeText({}));
  return sw;
}

export async function abrir({ escala = 1, largura = 1280, altura = 900, visivel = false, extensao = EXTENSAO, outras = [], argumentos = [], baixados, perfil = mkdtempSync(path.join(tmpdir(), 'pagina-inteira-teste-')), executavel = process.env.CHROMIUM } = {}) {
  const todas = [extensao, ...outras].join(',');
  if (baixados) {
    mkdirSync(path.join(perfil, 'Default'));
    writeFileSync(path.join(perfil, 'Default/Preferences'), JSON.stringify({ download: { default_directory: baixados, prompt_for_download: false } }));
  }
  const ctx = await chromium.launchPersistentContext(perfil, {
    ...(executavel ? { executablePath: executavel } : { channel: 'chromium' }),
    headless: !visivel, viewport: null, acceptDownloads: true,
    ignoreDefaultArgs: ['--hide-scrollbars'], // a barra de rolagem faz parte do problema real
    args: [
      `--disable-extensions-except=${todas}`, `--load-extension=${todas}`,
      '--enable-unsafe-extension-debugging', '--remote-debugging-port=0',
      ...(escala ? [`--force-device-scale-factor=${escala}`] : []), '--force-color-profile=srgb',
      `--window-size=${largura},${altura}`, ...argumentos
    ]
  });
  // Reaberto com os arquivos trocados, o Chrome às vezes sobe o código antigo por um instante, antes de pôr o novo no lugar.
  const primeiro = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const sw = await pronta(primeiro).catch(async () => pronta(ctx.serviceWorkers().find((outro) => outro !== primeiro) || await ctx.waitForEvent('serviceworker')));
  const id = new URL(sw.url()).host;
  const cdp = await ctx.browser().newBrowserCDPSession();
  const alvos = async () => (await cdp.send('Target.getTargets', { filter: [{}] })).targetInfos;

  /** Conversa com um alvo que o Playwright não lista (a janelinha da extensão). */
  async function ligarAlvo(targetId) {
    const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: false });
    const espera = new Map();
    let n = 0;
    cdp.on('Target.receivedMessageFromTarget', (e) => {
      if (e.sessionId !== sessionId) return;
      const m = JSON.parse(e.message), p = espera.get(m.id);
      if (!p) return;
      espera.delete(m.id);
      m.error ? p.erro(new Error(m.error.message)) : p.ok(m.result);
    });
    // Se a janelinha fecha com a pergunta no ar, a resposta nunca vem.
    cdp.on('Target.detachedFromTarget', (e) => { if (e.sessionId === sessionId) for (const p of espera.values()) p.erro(new Error('a janelinha fechou')); });
    const send = (method, params = {}) => new Promise((ok, erro) => {
      espera.set(++n, { ok, erro });
      cdp.send('Target.sendMessageToTarget', { sessionId, message: JSON.stringify({ id: n, method, params }) }).catch(erro);
      setTimeout(() => erro(new Error('a janelinha não respondeu')), 5000);
    });
    return {
      send,
      evaluate: async (fn, ...args) => {
        const r = await send('Runtime.evaluate', { expression: `(${fn})(...${JSON.stringify(args)})`, returnByValue: true, awaitPromise: true, userGesture: true });
        if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
        return r.result.value;
      },
      screenshot: async () => Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64')
    };
  }
  let janelinha = null; // { targetId, alvo }

  const nav = {
    ctx, sw, id, cdp, alvos, perfil,

    async pagina(url, { zoom, ate = 'load' } = {}) {
      const p = ctx.pages().find((x) => x.url() === 'about:blank') || await ctx.newPage();
      await p.goto(url, { waitUntil: ate });
      if (zoom) {
        await sw.evaluate(async (z) => {
          const [t] = await chrome.tabs.query({ active: true, currentWindow: true });
          await chrome.tabs.setZoom(t.id, z);
        }, zoom);
        await dormir(250);
      }
      return p;
    },

    /** Clique de verdade no ícone da extensão: concede activeTab e abre a janelinha. */
    async clicarIcone(pagina) {
      await nav.fecharPopup();   // com janela de verdade, a janelinha some sozinha quando a pessoa clica fora
      await pagina.bringToFront();
      const url = pagina.url();
      const alvo = (await alvos()).find((t) => t.type === 'tab' && t.url === url);
      if (!alvo) throw new Error('aba não encontrada: ' + url);
      await cdp.send('Extensions.triggerAction', { id, targetId: alvo.targetId });
    },

    viewers: () => ctx.pages().filter((p) => p.url().includes('/viewer.html')),

    /** A janelinha aberta agora, ou null. Tem evaluate(fn) e screenshot(). */
    async popup() {
      const t = (await alvos()).find((x) => x.type === 'page' && x.url.includes('/popup.html'));
      if (!t) { janelinha = null; return null; }
      if (janelinha?.targetId !== t.targetId) janelinha = { targetId: t.targetId, alvo: await ligarAlvo(t.targetId) };
      return janelinha.alvo;
    },

    async fecharPopup() {
      const aberta = await nav.popup().catch(() => null);
      if (!aberta) return;
      await aberta.evaluate(() => { setTimeout(() => window.close(), 0); }).catch(() => {});
      for (let i = 0; i < 50 && await nav.popup().catch(() => null); i++) await dormir(20);
    },

    /** Espera a próxima aba de resultado. Devolve { viewer } ou { erro } com o texto da janelinha. */
    async esperarResultado({ limite = 60000, ignorar = [] } = {}) {
      const fim = Date.now() + limite;
      while (Date.now() < fim) {
        const v = nav.viewers().find((p) => !ignorar.includes(p));
        if (v) {
          await v.waitForFunction(() => {
            const b = document.getElementById('baixar');
            const c = document.getElementById('carregando');
            return (b && !b.disabled) || c?.className === 'erro' || /^(Erro|Captura não encontrada)/.test(c?.textContent.trim());
          }, null, { timeout: Math.max(1000, fim - Date.now()) });
          return { viewer: v };
        }
        const p = await nav.popup().catch(() => null);
        if (p) {
          const erro = await p.evaluate(() => {
            const s = document.getElementById('status'), n = document.getElementById('nota');
            return n && n.className.includes('erro') ? (s?.textContent + ' | ' + n.textContent) : null;
          }).catch(() => null);
          if (erro) return { erro };
        }
        await dormir(40);
      }
      return { erro: `tempo esgotado (${await nav.situacao()})` };
    },

    /** O que a extensão está mostrando agora: a janelinha, se estiver aberta, e o selo do ícone em cada aba. */
    async situacao() {
      const janelinha = await (await nav.popup().catch(() => null))?.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').trim()).catch((e) => e.message);
      const selos = await sw.evaluate(async () => Promise.all((await chrome.tabs.query({})).map(async ({ id, active, status }) =>
        `${active ? 'à frente' : 'atrás'}, ${status}, selo "${await chrome.action.getBadgeText({ tabId: id })}", ${await chrome.action.getTitle({ tabId: id })}`))).catch((e) => [e.message]);
      return `janelinha: ${janelinha ?? 'fechada'}; abas: ${selos.join(' | ')}`;
    },

    /** Espera a captura estar andando (n fotos já tiradas), sem depender da velocidade da máquina. */
    async fotografando(n = 3) {
      const fim = Date.now() + 10000;
      while (Date.now() < fim) {
        const p = await nav.popup().catch(() => null);
        const telas = await p?.evaluate(() => Number(document.body.dataset.telas || 0)).catch(() => 0);
        if (telas >= n) return;
        await dormir(10);
      }
      throw new Error('a captura não começou');
    },

    /** Endereços das abas que estão à frente em cada janela. */
    abasAFrente: () => sw.evaluate(async () => (await chrome.tabs.query({ active: true })).map((t) => t.url)),

    /** Abre chrome://extensions com o "Modo do desenvolvedor" ligado, como em quem instala pela pasta. */
    async telaDeExtensoes() {
      const g = await ctx.newPage();
      await g.goto('chrome://extensions/');
      await g.evaluate(() => chrome.developerPrivate.updateProfileConfiguration({ inDeveloperMode: true }));
      return g;
    },

    /** Muda uma chave da extensão em chrome://extensions, como a pessoa faz (a extensão reinicia). */
    async configurar(chave) {
      const g = await nav.telaDeExtensoes();
      const reiniciou = ctx.waitForEvent('serviceworker', { timeout: 10000 });
      await g.evaluate(async ([extensionId, chave]) => {
        await chrome.developerPrivate.updateExtensionConfiguration({ extensionId, ...chave });
      }, [id, chave]);
      const novo = await pronta(await reiniciou);
      await g.close();
      return novo;
    },

    /** Deixa os downloads seguirem o caminho normal do Chrome, com subpasta e nome, dentro da pasta `baixados`. */
    async baixarDeVerdade() {
      const g = await ctx.newPage();
      await g.goto('chrome://settings/');
      const ficou = await g.evaluate(async () => (await chrome.settingsPrivate.getPref('download.default_directory')).value);
      await g.close();
      // Conferido antes: um teste nunca pode gravar na pasta de downloads de quem está rodando.
      if (!baixados || ficou !== baixados) throw new Error(`a pasta de downloads do teste ficou errada: ${ficou}`);
      await cdp.send('Browser.setDownloadBehavior', { behavior: 'default' });
    },

    /** Liga a extensão nas janelas anônimas e abre uma. */
    async anonima(url) {
      const novo = await nav.configurar({ incognitoAccess: true });
      const abriu = ctx.waitForEvent('page', { timeout: 10000 });
      await novo.evaluate((url) => { chrome.windows.create({ incognito: true, url }); }, url);
      const pagina = await abriu;
      await pagina.waitForURL(url);
      await pagina.waitForLoadState('load');
      return pagina;
    },

    async redimensionar(pagina, bounds) {
      const url = pagina.url();
      const alvo = (await alvos()).find((t) => t.type === 'page' && t.url === url);
      const { windowId } = await cdp.send('Browser.getWindowForTarget', { targetId: alvo.targetId });
      await cdp.send('Browser.setWindowBounds', { windowId, bounds });
    },

    async capturar(pagina, opcoes = {}) {
      const ignorar = nav.viewers();
      const t0 = Date.now();
      await nav.clicarIcone(pagina);
      const r = await nav.esperarResultado({ ...opcoes, ignorar });
      return { ...r, ms: Date.now() - t0 };
    },

    /** Com guardarPerfil, o mesmo Chrome pode ser aberto de novo depois: abrir({ perfil: nav.perfil }). */
    async fechar({ guardarPerfil = false } = {}) {
      const processo = ctx.browser()?.process?.();
      const fechou = await Promise.race([ctx.close().then(() => true, () => true), dormir(8000)]);
      if (!fechou) { console.error('  (o navegador de teste demorou a fechar)'); processo?.kill(); }
      if (guardarPerfil) {
        // O Windows segura os arquivos até o navegador acabar de sair, e em máquina cheia isso demora. Soltou tudo quando a pasta aceita outro nome.
        const outro = perfil + '-livre', limite = Date.now() + 40000;
        for (let solto = false; Date.now() < limite; await dormir(100)) {
          try { if (!solto) renameSync(perfil, outro); solto = true; renameSync(outro, perfil); return; } catch {}
        }
        throw new Error('o navegador de teste não soltou o perfil');
      }
      try { rmSync(perfil, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch {}
    }
  };
  return nav;
}

/** Lê colunas de pixels (x em pixels reais; negativo conta da direita) de todas as partes, empilhadas. */
export async function lerColunas(viewer, xs) {
  const r = await viewer.evaluate(async (xs) => {
    const imgs = [...document.querySelectorAll('#partes img')];
    const colunas = xs.map(() => []);
    const partes = [];
    for (const img of imgs) {
      const bm = await createImageBitmap(await (await fetch(img.src)).blob());
      partes.push([bm.width, bm.height]);
      xs.forEach((x, i) => {
        const c = new OffscreenCanvas(1, bm.height).getContext('2d', { willReadFrequently: true });
        c.drawImage(bm, x < 0 ? bm.width + x : x, 0, 1, bm.height, 0, 0, 1, bm.height);
        colunas[i].push(c.getImageData(0, 0, 1, bm.height).data);
      });
      bm.close();
    }
    const b64 = (partes) => {
      const n = partes.reduce((s, p) => s + p.length, 0), u = new Uint8Array(n);
      let o = 0;
      for (const p of partes) { u.set(p, o); o += p.length; }
      let s = '';
      for (let i = 0; i < n; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768));
      return btoa(s);
    };
    return { partes, colunas: colunas.map(b64), avisos: [...document.querySelectorAll('#avisos .aviso')].map((a) => a.textContent), info: document.getElementById('info')?.textContent };
  }, xs);
  return { ...r, colunas: r.colunas.map((c) => Buffer.from(c, 'base64')) };
}

/**
 * Decodifica a régua. Devolve a lista de trechos contínuos e a lista de defeitos:
 * linhas que faltaram, que repetiram, blocos fora de ordem.
 */
export function analisarRegua(col, blocos, { escala = 1 } = {}) {
  const defeitos = [];
  const passoMax = Math.max(1, Math.ceil(1 / escala - 1e-6));
  const n = col.length / 4;
  let atual = null, lidas = 0, estranhas = 0, primeira = 0;
  const vistos = [];
  const fechar = (proximo) => {
    if (!atual) return;
    const alt = blocos ? blocos.find(([b]) => (b & 255) === atual.bloco)?.[1] : null;
    if (alt && atual.ultima < alt - passoMax) defeitos.push(`bloco ${atual.bloco}: faltaram as ${alt - 1 - atual.ultima} linhas finais${proximo}`);
    atual = null;
  };
  for (let i = 0; i < n; i++) {
    const r = col[i * 4], g = col[i * 4 + 1], b = col[i * 4 + 2];
    const linha = ((g & 15) << 8) | b;
    if ((g >> 4) !== ((r * 7 + linha) & 15) || !r) { estranhas++; continue; }
    // Letra colorida pode imitar uma linha da régua: só vale se a vizinha for do mesmo bloco.
    if (atual?.bloco !== r && col[i * 4 + 4] !== r) { estranhas++; continue; }
    if (!lidas++) primeira = i;
    if (!atual || atual.bloco !== r) {
      fechar('');
      if (linha > passoMax) defeitos.push(`bloco ${r}: começou na linha ${linha} (px ${i})`);
      if (vistos.length && blocos == null && ((vistos.at(-1) + 1) & 255) !== r && !(vistos.at(-1) === 255 && r === 1)) defeitos.push(`depois do bloco ${vistos.at(-1)} veio o ${r}`);
      atual = { bloco: r, ultima: linha };
      vistos.push(r);
    } else {
      const d = linha - atual.ultima;
      if (d < 0) defeitos.push(`bloco ${r}: repetiu ${-d} linhas (px ${i})`);
      else if (d > passoMax) defeitos.push(`bloco ${r}: pulou ${d - 1} linhas (px ${i})`);
      atual.ultima = linha;
    }
  }
  fechar('');
  if (blocos) {
    const esperado = blocos.map(([b]) => b & 255).join(',');
    if (vistos.join(',') !== esperado) defeitos.push(`ordem dos blocos: veio [${vistos.join(',')}], esperado [${esperado}]`);
  }
  return { defeitos, lidas, estranhas, vistos, primeira, linhas: n };
}

/** A listra preto e branco da régua precisa continuar preto e branco puro: cinza é sinal de imagem borrada. */
export function medirBorrao(colListra, colCodigo) {
  let cinza = 0, total = 0;
  for (let i = 0; i < colListra.length; i += 4) {
    const r = colCodigo[i], g = colCodigo[i + 1], b = colCodigo[i + 2];
    if (!r || (g >> 4) !== ((r * 7 + (((g & 15) << 8) | b)) & 15)) continue;
    total++;
    const v = colListra[i];
    if (v > 12 && v < 243) cinza++;
  }
  return total ? cinza / total : 0;
}

/** Altura de cada trecho vertical de cor viva. Mudou a cor, começa outro trecho. */
export function trechosDeCor(col) {
  const alturas = [];
  let antes = null;
  for (let i = 0; i < col.length; i += 4) {
    const p = [col[i], col[i + 1], col[i + 2]];
    const cor = Math.max(...p) - Math.min(...p) > 60 ? p : null;
    if (cor && antes && cor.every((c, k) => Math.abs(c - antes[k]) < 24)) alturas[alturas.length - 1]++;
    else if (cor) alturas.push(1);
    antes = cor;
  }
  return alturas;
}

/** Quantos trechos verticais separados de uma cor existem na coluna. */
export function contarMarcas(col, hex, tolerancia = 6) {
  const alvo = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));
  let trechos = 0, dentro = 0, linhas = 0;
  for (let i = 0; i < col.length; i += 4) {
    const bate = alvo.every((c, k) => Math.abs(c - col[i + k]) <= tolerancia);
    if (bate) { linhas++; if (!dentro) trechos++; dentro = 3; } else if (dentro) dentro--;
  }
  return { trechos, linhas };
}
