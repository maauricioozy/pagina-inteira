// O que acontece quando a pessoa cancela, troca de aba, recarrega, fecha ou captura duas vezes.
import { test, before, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { abrir, copiaDaExtensao } from './apoio/navegador.mjs';
import { ligarServidor } from './apoio/servidor.mjs';
import { capturarEConferir, defeitosDaImagem, estado } from './apoio/conferir.mjs';

const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
let nav, srv;
before(async () => { srv = await ligarServidor(); nav = await abrir(); });
after(async () => { await nav.fechar(); await srv.desligar(); });
afterEach(async () => { for (const p of nav.ctx.pages().slice(1)) await p.close().catch(() => {}); });

/** Abre a página, rola até o meio, clica no ícone e espera a captura estar andando. */
async function comecar(nome = 'longa', { y = 900, espera = 4 } = {}) {
  const pagina = await nav.pagina(`${srv.base}/${nome}`);
  if (y) await pagina.evaluate((y) => scrollTo(0, y), y);
  await dormir(60);
  const antes = await estado(pagina);
  const ignorar = nav.viewers();
  await nav.clicarIcone(pagina);
  await nav.fotografando(espera);
  return { pagina, antes, ignorar };
}
/** Espera a janelinha mostrar um título que combine com `texto`. */
async function janelinhaDiz(texto) {
  let titulo = null;
  for (let i = 0; i < 100 && !texto.test(titulo); i++) {
    titulo = await (await nav.popup())?.evaluate(() => document.getElementById('status').textContent).catch(() => null);
    if (!texto.test(titulo)) await dormir(80);
  }
  assert.match(String(titulo), texto);
}
const voltouAoNormal = async (pagina, antes) => assert.deepEqual(await estado(pagina), antes, 'a página não voltou ao normal');

test('cancelar pela janelinha devolve a página ao normal', async () => {
  const { pagina, antes } = await comecar();
  await (await nav.popup()).evaluate(() => document.getElementById('cancelar').click());
  const { erro } = await nav.esperarResultado({ limite: 8000 });
  assert.match(erro, /cancelada/i);
  await dormir(100);
  await voltouAoNormal(pagina, antes);
  assert.equal(nav.viewers().length, 0);
});

test('cancelar pela barra amarela do Chrome devolve a página ao normal', async () => {
  const { pagina, antes } = await comecar();
  // O mesmo que o Chrome faz quando a pessoa clica em "Cancelar" na barra: solta e avisa o motivo.
  await nav.sw.evaluate(async () => {
    const [aba] = await chrome.tabs.query({ active: true, currentWindow: true });
    await chrome.debugger.detach({ tabId: aba.id });
    chrome.debugger.onDetach.dispatch({ tabId: aba.id }, 'canceled_by_user');
  });
  const { erro } = await nav.esperarResultado({ limite: 8000 });
  assert.match(erro, /cancelada/i);
  await dormir(100);
  await voltouAoNormal(pagina, antes);
});

test('recomeçar do zero não herda nada da tentativa anterior', async () => {
  const pagina = await nav.pagina(`${srv.base}/comum`);
  const { viewer, erro } = await nav.capturar(pagina);   // o clique dá acesso à aba
  assert.ok(viewer, erro);
  await pagina.bringToFront();
  const [{ result }] = await nav.sw.evaluate(async () => {
    const [aba] = await chrome.tabs.query({ active: true, currentWindow: true });
    await chrome.scripting.executeScript({ target: { tabId: aba.id }, files: ['pagina.js'] });
    return chrome.scripting.executeScript({ target: { tabId: aba.id }, func: () => {
      const p = globalThis.__paginaInteira, escondido = () => document.querySelector('.cookies').dataset.piMarca;
      p.preparar();
      p.passo(0, 0, 'primeira', null, false);
      const antes = escondido();
      p.passo(400, 0, 'outras', 600, false);             // a primeira foto vale até a linha 600
      p.restaurar();
      document.body.style.paddingTop = '200px';          // a página muda entre uma tentativa e outra
      p.preparar();
      const { andado } = p.passo(0, 0, 'primeira', null, false);
      const depois = escondido();
      p.restaurar();
      return { antes, depois, andado, sobrou: escondido() ?? null };
    } });
  });
  assert.deepEqual(result, { antes: 'oculto', depois: 'oculto', andado: 0, sobrou: null });
});

test('Esc na página cancela', async () => {
  const { pagina, antes } = await comecar();
  await pagina.keyboard.press('Escape');
  const { erro } = await nav.esperarResultado({ limite: 8000 });
  assert.match(erro, /cancelada/i);
  await dormir(100);
  await voltouAoNormal(pagina, antes);
});

test('parar aqui entrega o que já foi capturado', async () => {
  const { pagina, antes, ignorar } = await comecar();
  await (await nav.popup()).evaluate(() => document.getElementById('parar').click());
  const { viewer, erro } = await nav.esperarResultado({ limite: 10000, ignorar });
  assert.ok(viewer, erro);
  const { defeitos, avisos, partes } = await defeitosDaImagem(viewer, 'longa');
  assert.ok(partes[0][1] > 1500 && partes[0][1] < 21000, `altura ${partes[0][1]}`);
  assert.deepEqual(defeitos.filter((d) => /pulou|repetiu|borrado|começou/.test(d)), []);
  assert.ok(avisos.some((a) => /parar/.test(a)));
  await voltouAoNormal(pagina, antes);
});

test('trocar de aba logo depois do clique: a captura é da aba clicada', async () => {
  // Navegador recém-aberto, com a janelinha ainda por carregar: é quando ela mais demora.
  for (const espera of [0, 150, 300]) {
    const novo = await abrir();
    try {
      const pagina = await novo.pagina(`${srv.base}/comum`);
      await novo.clicarIcone(pagina);
      await dormir(espera);
      const outra = await novo.ctx.newPage();
      await outra.bringToFront();
      const { viewer, erro } = await novo.esperarResultado({ limite: 20000 });
      assert.ok(viewer, `troca depois de ${espera} ms: ${erro}`);
      assert.deepEqual((await defeitosDaImagem(viewer, 'comum')).defeitos, []);
    } finally { await novo.fechar(); }
  }
});

test('janelinha que nem chega a abrir: a captura acontece do mesmo jeito', async () => {
  const pagina = await nav.pagina(`${srv.base}/comum`), ignorar = nav.viewers();
  await nav.clicarIcone(pagina);
  for (let i = 0; i < 400; i++) {
    const janelinha = (await nav.alvos()).find((t) => t.type === 'page' && t.url.includes('/popup.html'));
    if (janelinha) { await nav.cdp.send('Target.closeTarget', { targetId: janelinha.targetId }).catch(() => {}); break; }
    await dormir(4);
  }
  const { viewer, erro } = await nav.esperarResultado({ limite: 20000, ignorar });
  assert.ok(viewer, erro);
  assert.deepEqual((await defeitosDaImagem(viewer, 'comum')).defeitos, []);
});

test('janelinha que só abre depois do fim: some sozinha, sem capturar de novo', async () => {
  const copia = copiaDaExtensao(() => {}), arquivo = path.join(copia.pasta, 'popup.js');
  writeFileSync(arquivo, 'await new Promise((ok) => setTimeout(ok, 2500));\n' + readFileSync(arquivo, 'utf8').replace(/^import .*$/m, '').replace('atualizada()', 'false'));
  const lento = await abrir({ extensao: copia.pasta });
  try {
    const pagina = await lento.pagina(`${srv.base}/curta`);
    // Na tela de resultado, a janelinha fecharia por causa da troca de aba: aqui o resultado abre atrás.
    await lento.sw.evaluate(() => { const criar = chrome.tabs.create.bind(chrome.tabs); chrome.tabs.create = (o) => criar({ ...o, active: false }); });
    await lento.clicarIcone(pagina);
    const { viewer, erro } = await lento.esperarResultado({ limite: 20000 });
    assert.ok(viewer, erro);
    assert.ok(await lento.popup(), 'a janelinha ainda devia estar carregando');
    for (let i = 0; i < 100 && await lento.popup(); i++) await dormir(50);
    assert.equal(await lento.popup(), null, 'a janelinha devia ter sumido');
    await dormir(700);
    assert.equal(lento.viewers().length, 1, 'uma captura só');
  } finally {
    await lento.fechar();
    copia.apagar();
  }
});

test('clique pelo menu de extensões: a janelinha aparece assim que o Chrome deixa', async () => {
  const pagina = await nav.pagina(`${srv.base}/longa`), ignorar = nav.viewers();
  // O menu ainda está fechando quando o clique chega, e o Chrome recusa a janelinha por um instante.
  await nav.sw.evaluate(() => {
    const abrir = chrome.action.openPopup;
    let recusas = 4;
    chrome.action.openPopup = (...o) => {
      if (recusas-- > 0) return Promise.reject(new Error('Cannot show popup for an inactive window.'));
      chrome.action.openPopup = abrir;
      return abrir.apply(chrome.action, o);
    };
  });
  await nav.clicarIcone(pagina);
  await nav.fotografando(1); // quem conta as fotos é a janelinha
  const { viewer, erro } = await nav.esperarResultado({ limite: 20000, ignorar });
  assert.ok(viewer, erro);
  assert.deepEqual((await defeitosDaImagem(viewer, 'longa')).defeitos, []);
});

test('dois cliques seguidos valem por um', async () => {
  const pagina = await nav.pagina(`${srv.base}/comum`), ignorar = nav.viewers();
  await nav.clicarIcone(pagina);
  await nav.clicarIcone(pagina);
  const { viewer, erro } = await nav.esperarResultado({ limite: 20000, ignorar });
  assert.ok(viewer, erro);
  await dormir(700);
  assert.equal(nav.viewers().length, ignorar.length + 1);
});

test('foto que o Chrome esquece ou recusa: a captura pede outra e segue', async () => {
  const pagina = await nav.pagina(`${srv.base}/longa`), ignorar = nav.viewers();
  // Com a página atrás de outra aba, o Chrome faz isso de verdade, mas nem sempre. Aqui é a cada três fotos.
  await nav.sw.evaluate(() => {
    const pedir = chrome.debugger.sendCommand;
    let fotos = 0;
    globalThis.devolver = () => { chrome.debugger.sendCommand = pedir; };
    chrome.debugger.sendCommand = (alvo, metodo, ...resto) => {
      if (metodo !== 'Page.captureScreenshot' || ++fotos % 3) return pedir.call(chrome.debugger, alvo, metodo, ...resto);
      return fotos % 2 ? new Promise(() => {}) : Promise.reject(new Error('{"code":-32000,"message":"Unable to capture screenshot"}'));
    };
  });
  try {
    await nav.clicarIcone(pagina);
    const { viewer, erro } = await nav.esperarResultado({ limite: 25000, ignorar });
    assert.ok(viewer, erro);
    assert.deepEqual((await defeitosDaImagem(viewer, 'longa')).defeitos, []);
  } finally { await nav.sw.evaluate(() => globalThis.devolver()); }
});

test('trocar de aba no meio não perde a captura', async () => {
  const { pagina, antes, ignorar } = await comecar();
  const outra = await nav.ctx.newPage();
  await outra.goto(`${srv.base}/curta`);
  await outra.bringToFront();
  const { viewer, erro } = await nav.esperarResultado({ limite: 20000, ignorar });
  assert.ok(viewer, erro);
  assert.deepEqual((await defeitosDaImagem(viewer, 'longa')).defeitos, []);
  assert.equal(await viewer.evaluate(async () => (await chrome.tabs.getCurrent()).active), false, 'a tela de resultado não deve tomar a frente de outra aba');
  await voltouAoNormal(pagina, antes);
});

test('com a aba atrás, vídeo e mapa de outro site também saem, e sem arrastar a captura', async () => {
  // Página que não aparece na tela o Chrome desenha uma vez por segundo, e a foto espera por isso, a não ser que a
  // tela esteja sendo gravada. No navegador dos testes isso quase não acontece. Aqui é em toda foto.
  await nav.sw.evaluate(() => {
    const pedir = chrome.debugger.sendCommand;
    const contas = globalThis.contas = { esperaram: 0, gravacoes: 0 };
    let desenho = null;
    globalThis.devolver = () => { chrome.debugger.sendCommand = pedir; };
    // Cinquenta voltas curtas, e não um segundo no relógio: em computador travado, atrasam junto com a captura.
    const desenhar = async () => {
      for (let i = 0; i < 50 && !contas.gravacoes; i++) await new Promise((ok) => setTimeout(ok, 20));
      if (!contas.gravacoes) contas.esperaram++;
      desenho = null;
    };
    chrome.debugger.sendCommand = async (alvo, metodo, ...resto) => {
      const resposta = await pedir.call(chrome.debugger, alvo, metodo, ...resto);
      contas.alvo = alvo;
      if (metodo === 'Page.startScreencast') contas.gravacoes++;
      if (metodo === 'Page.captureScreenshot' && !contas.gravacoes) await (desenho ??= desenhar());
      return resposta;
    };
  });
  try {
    const outra = await nav.pagina(`${srv.base}/curta`);
    const { pagina, antes, ignorar } = await comecar('quadro-de-fora', { y: 0, espera: 0 });
    await outra.bringToFront();
    const { viewer, erro } = await nav.esperarResultado({ ignorar });
    const { esperaram, gravacoes } = await nav.sw.evaluate(() => globalThis.contas);
    assert.ok(esperaram < 6, `${esperaram} fotos esperaram o Chrome desenhar a página de trás`);
    assert.ok(viewer, erro);
    assert.equal(gravacoes, 1, 'a gravação da tela deve ligar uma vez só');
    assert.deepEqual((await defeitosDaImagem(viewer, 'quadro-de-fora')).defeitos, []);
    await voltouAoNormal(pagina, antes);
    await assert.rejects(nav.sw.evaluate(() => chrome.debugger.sendCommand(globalThis.contas.alvo, 'Page.enable')), /not attached/i);
  } finally { await nav.sw.evaluate(() => globalThis.devolver()); }
});

test('outra janela em foco não perde a captura, e o resultado abre na janela certa', async () => {
  const { pagina, antes, ignorar } = await comecar();
  const janela = await nav.sw.evaluate(async (url) => (await chrome.windows.create({ url, focused: true })).id, `${srv.base}/curta`);
  const { viewer, erro } = await nav.esperarResultado({ limite: 20000, ignorar });
  assert.ok(viewer, erro);
  assert.deepEqual((await defeitosDaImagem(viewer, 'longa')).defeitos, []);
  const [a, b] = await nav.sw.evaluate(async (urls) => Promise.all(urls.map(async (u) => (await chrome.tabs.query({})).find((t) => t.url === u).windowId)), [pagina.url(), viewer.url()]);
  assert.equal(a, b);
  await voltouAoNormal(pagina, antes);
  await nav.sw.evaluate((id) => chrome.windows.remove(id), janela);
});

test('uma captura logo depois da outra', async () => {
  const pagina = await nav.pagina(`${srv.base}/comum`);
  for (let i = 0; i < 3; i++) {
    const { viewer, erro } = await nav.capturar(pagina, { limite: 20000 });
    assert.ok(viewer, erro);
    assert.deepEqual((await defeitosDaImagem(viewer, 'comum')).defeitos, [], `captura ${i + 1}`);
  }
});

test('duas abas ao mesmo tempo: as duas saem certas', async () => {
  const { ignorar } = await comecar('longa', { y: 0 });
  const outra = await nav.ctx.newPage();
  await outra.goto(`${srv.base}/comum`);
  await nav.clicarIcone(outra);
  const fim = Date.now() + 25000;
  while (nav.viewers().length < ignorar.length + 2 && Date.now() < fim) await dormir(80);
  const novas = nav.viewers().filter((v) => !ignorar.includes(v));
  assert.equal(novas.length, 2);
  const alturas = [];
  for (const v of novas) {
    await v.waitForFunction(() => !document.getElementById('baixar').disabled);
    const altura = await v.evaluate(() => [...document.querySelectorAll('#partes img')].reduce((s, i) => s + i.naturalHeight, 0));
    alturas.push(altura);
    assert.deepEqual((await defeitosDaImagem(v, altura > 10000 ? 'longa' : 'comum')).defeitos, []);
  }
  assert.deepEqual(alturas.sort((a, b) => a - b), [8460, 21660]);
});

test('quem está na fila sai dela na hora, sem atrapalhar a captura em andamento', async () => {
  const { ignorar } = await comecar('longa', { y: 0 });
  const outra = await nav.ctx.newPage();
  await outra.goto(`${srv.base}/comum`);
  await nav.clicarIcone(outra);
  await janelinhaDiz(/captura anterior/);
  await (await nav.popup()).evaluate(() => document.getElementById('cancelar').click());
  await janelinhaDiz(/cancelada/i);
  assert.equal(nav.viewers().length, ignorar.length, 'a outra captura ainda está em andamento');
  await nav.fecharPopup();
  const { viewer } = await nav.esperarResultado({ limite: 25000, ignorar });
  assert.deepEqual((await defeitosDaImagem(viewer, 'longa')).defeitos, []);
  await dormir(600);
  assert.equal(nav.viewers().length, ignorar.length + 1, 'a captura cancelada não pode acontecer depois');
});

test('janela minimizada no meio: a captura espera e segue de onde estava', async () => {
  const { pagina, ignorar } = await comecar('longa');
  await nav.redimensionar(pagina, { windowState: 'minimized' });
  await janelinhaDiz(/em pausa/);
  await nav.redimensionar(pagina, { windowState: 'normal' });
  const { viewer, erro } = await nav.esperarResultado({ limite: 25000, ignorar });
  assert.ok(viewer, erro);
  assert.deepEqual((await defeitosDaImagem(viewer, 'longa')).defeitos, []);
});

test('a pessoa mexe na rolagem durante a captura', async () => {
  const { pagina, ignorar } = await comecar('longa', { y: 0, espera: 3 });
  await pagina.mouse.move(600, 400);
  for (let i = 0; i < 12; i++) {
    await pagina.mouse.wheel(0, i % 2 ? -900 : 1300);
    await pagina.keyboard.press(i % 3 ? 'PageDown' : 'Home');
    if (i % 4 === 0) await pagina.evaluate((y) => scrollTo(0, y), i * 700); // um script da página também mexe
    await dormir(45);
  }
  const { viewer, erro } = await nav.esperarResultado({ limite: 25000, ignorar });
  assert.ok(viewer, erro);
  assert.deepEqual((await defeitosDaImagem(viewer, 'longa')).defeitos, []);
});

test('recarregar a página no meio avisa em vez de entregar imagem quebrada', async () => {
  const { pagina } = await comecar();
  await pagina.reload();
  const { erro } = await nav.esperarResultado({ limite: 15000 });
  assert.match(erro, /recarregada/i);
  assert.equal(nav.viewers().length, 0);
});

test('recarregar com uma foto no ar: a foto nunca chega, e o aviso sai na hora', async () => {
  const pagina = await nav.pagina(`${srv.base}/longa`);
  // O Chrome esquece o pedido de foto da página que saiu do ar. Nem sempre dá para acertar esse instante de fora.
  await nav.sw.evaluate(() => {
    const pedir = chrome.debugger.sendCommand;
    let fotos = 0;
    chrome.debugger.sendCommand = (alvo, metodo, ...resto) => {
      if (metodo !== 'Page.captureScreenshot' || ++fotos < 4) return pedir.call(chrome.debugger, alvo, metodo, ...resto);
      chrome.debugger.sendCommand = pedir;
      chrome.tabs.reload(alvo.tabId);
      return new Promise(() => {});
    };
  });
  await nav.clicarIcone(pagina);
  const t0 = Date.now(), { erro } = await nav.esperarResultado({ limite: 25000 });
  assert.match(erro, /recarregada/i);
  assert.ok(Date.now() - t0 < 8000, `o aviso levou ${Date.now() - t0} ms`);
  assert.equal(nav.viewers().length, 0);
});

test('fechar a aba no meio não deixa nada pendurado', async () => {
  const { pagina } = await comecar();
  await pagina.close();
  await dormir(1200);
  assert.equal(nav.viewers().length, 0);
  const r = await capturarEConferir(nav, srv.base, 'curta');
  assert.deepEqual(r.defeitos, []);
});

test('a janela muda de tamanho no meio', async () => {
  const { pagina, ignorar } = await comecar('longa', { y: 0 });
  await nav.redimensionar(pagina, { width: 1040 });
  const { viewer, erro } = await nav.esperarResultado({ limite: 25000, ignorar });
  assert.ok(viewer, erro);
  assert.deepEqual((await defeitosDaImagem(viewer, 'longa')).defeitos, []);
  await nav.redimensionar(pagina, { width: 1280 });
});
