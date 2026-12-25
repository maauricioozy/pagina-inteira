// Onde o Chrome impõe limites: páginas protegidas, PDF, arquivos do computador, janela anônima,
// sem depurador, ou com outra extensão mexendo na mesma página.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { abrir, analisarRegua, copiaDaExtensao, lerColunas } from './apoio/navegador.mjs';
import { ligarServidor } from './apoio/servidor.mjs';
import { PAGINAS } from './apoio/paginas.mjs';
import { capturarEConferir, defeitosDaImagem, estado } from './apoio/conferir.mjs';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
let srv;
before(async () => { srv = await ligarServidor(); });
after(() => srv.desligar());

async function comNavegador(opcoes, fazer) {
  const nav = await abrir(opcoes);
  try { await fazer(nav); } finally { await nav.fechar(); }
}
const avisosDe = (viewer) => viewer.evaluate(() => [...document.querySelectorAll('#avisos .aviso')].map((a) => a.textContent).join(' '));

const alturaDe = (viewer) => viewer.evaluate(() => document.querySelector('#partes img').naturalHeight);

async function capturarEndereco(nav, url) {
  const pagina = await nav.pagina(url);
  await dormir(300);
  const { viewer, erro } = await nav.capturar(pagina, { limite: 15000 });
  assert.ok(viewer, `${url}: ${erro}`);
  return viewer;
}

test('página protegida e PDF aberto: salva a parte visível e explica', () => comNavegador({}, async (nav) => {
  assert.match(await avisosDe(await capturarEndereco(nav, 'chrome://version/')), /protege esta página/);
  assert.match(await avisosDe(await capturarEndereco(nav, `${srv.base}/documento.pdf`)), /PDF aberto/);
}));

test('página protegida, com a pessoa já em outra aba: avisa, e não entrega a foto da outra', () => comNavegador({}, async (nav) => {
  const outra = await nav.pagina(`${srv.base}/comum`);
  let r = await nav.capturar(outra, { limite: 15000 }); // com esse clique, a extensão passa a ter acesso a ela
  assert.ok(r.viewer, r.erro);
  await r.viewer.close();
  await nav.clicarIcone(await nav.pagina(`${srv.base}/longa`));
  await nav.fotografando(2);
  // A página longa fica parada até a pessoa sair. Sem isso, em máquina rápida ela acaba antes, e a vez chega cedo.
  await nav.sw.evaluate(() => {
    const pedir = chrome.debugger.sendCommand;
    const saiu = new Promise((ok) => { globalThis.soltar = () => { chrome.debugger.sendCommand = pedir; ok(); }; });
    chrome.debugger.sendCommand = async (...pedido) => { await saiu; return pedir.apply(chrome.debugger, pedido); };
  });
  const protegida = await nav.pagina('chrome://version/');
  await nav.clicarIcone(protegida); // espera na fila, e a pessoa sai antes de a vez chegar
  let situacao = '';
  const ate = async (texto) => { for (const fim = Date.now() + 15000; Date.now() < fim && !texto.test(situacao);) { await dormir(30); situacao = await nav.situacao(); } };
  await ate(/captura anterior/);
  await nav.fecharPopup();
  await outra.bringToFront();
  await nav.sw.evaluate(() => globalThis.soltar());
  await ate(/selo "!"/);
  assert.match(situacao, /selo "!", O Chrome só fotografa esta página com a aba à frente/);
  for (let i = 0; i < 200 && !nav.viewers().length; i++) await dormir(50); // o Playwright demora a ver a aba nova
  assert.equal(nav.viewers().length, 1, 'só a página longa');

  await protegida.bringToFront();
  const ignorar = nav.viewers();
  await nav.clicarIcone(protegida); // mostra o aviso
  const tentarDeNovo = async () => (await nav.popup())?.evaluate(() => {
    const botao = document.getElementById('tentar'), aparece = !botao.hidden;
    if (aparece) { botao.click(); document.getElementById('nota').className = ''; }
    return aparece;
  }).catch(() => false);
  let tentou = false;
  for (let i = 0; i < 100 && !tentou; i++) { await dormir(30); tentou = await tentarDeNovo(); }
  assert.ok(tentou, await nav.situacao());
  r = await nav.esperarResultado({ limite: 15000, ignorar });
  assert.ok(r.viewer, r.erro);
  assert.match(await avisosDe(r.viewer), /protege esta página/);
}));

test('arquivo do computador: inteiro com a permissão ligada; sem ela, ensina onde ligar', () => comNavegador({}, async (nav) => {
  const pasta = mkdtempSync(path.join(tmpdir(), 'pagina-inteira-arquivo-'));
  const arquivo = path.join(pasta, 'local.html');
  writeFileSync(arquivo, PAGINAS['tela-cheia'].corpo());
  const url = pathToFileURL(arquivo).href;
  const inteira = await capturarEndereco(nav, url);
  assert.equal(await avisosDe(inteira), '');
  assert.ok(await alturaDe(inteira) > 3000);
  await nav.configurar({ fileAccess: false });
  const { erro } = await nav.capturar(await nav.pagina(url), { limite: 15000 });
  assert.match(erro, /Permitir acesso a URLs de arquivo/);
  rmSync(pasta, { recursive: true, force: true });
}));

test('clicar com a página ainda chegando: espera, desiste de esperar se demora, ou pede outro clique', () => comNavegador({}, async (nav) => {
  const blocosDe = async (viewer) => analisarRegua((await lerColunas(viewer, [20])).colunas[0], null).vistos;
  const abrirEm = async (endereco) => { const p = await nav.pagina(srv.base + endereco, { ate: 'commit' }); await dormir(700); return p; };

  let r = await nav.capturar(await abrirEm('/comum?falta=2500&depois=4'), { limite: 15000 });
  assert.ok(r.viewer, r.erro);
  assert.deepEqual(await blocosDe(r.viewer), PAGINAS.comum.blocos.map(([n]) => n), 'esperou o resto da página');
  assert.equal(await avisosDe(r.viewer), '');

  r = await nav.capturar(await abrirEm('/comum?falta=60000&depois=4'), { limite: 20000 });
  assert.ok(r.viewer, r.erro);
  assert.deepEqual(await blocosDe(r.viewer), [1, 2, 3, 4], 'capturou o que já tinha chegado');
  assert.match(await avisosDe(r.viewer), /ainda estava carregando/);

  const branca = await abrirEm('/comum?falta=3000&depois=0');
  r = await nav.capturar(branca, { limite: 8000 });
  assert.match(r.erro, /ainda não apareceu/);
  await branca.waitForLoadState('load');
  r = await nav.capturar(branca, { limite: 15000 });
  assert.ok(r.viewer, r.erro);
}));

test('sem a permissão do depurador a captura continua certa, só mais devagar', async () => {
  const copia = copiaDaExtensao((m) => { m.permissions = m.permissions.filter((p) => p !== 'debugger'); });
  try {
    await comNavegador({ extensao: copia.pasta }, async (nav) => {
      for (const nome of ['cabecalho-encolhe', 'app']) {
        const r = await capturarEConferir(nav, srv.base, nome);
        assert.deepEqual(r.defeitos, [], nome);
      }
    });
  } finally { copia.apagar(); }
});

/** Finge falta de memória do jeito que o Chrome faz: a tela não guarda o que recebe, a foto não abre, o arquivo não sai. */
const faltarMemoria = (nav, faltas = {}) => nav.sw.evaluate(({ telas = [0, 0], soAltas = 0, fotos = [0, 0], arquivos = [0, 0] }) => {
  const tela = OffscreenCanvasRenderingContext2D.prototype, arquivo = OffscreenCanvas.prototype;
  const real = globalThis.memoriaReal ??= { ler: tela.getImageData, abrir: createImageBitmap, gravar: arquivo.convertToBlob };
  const falha = ([de, ate]) => { let n = 0; return () => n >= ate || n++ < de ? false : true; };
  const semTela = falha(telas), semFoto = falha(fotos), semArquivo = falha(arquivos);
  tela.getImageData = function (x, y, w, h) {
    const lido = real.ler.call(this, x, y, w, h);
    if (w === 1 && h === 1 && this.canvas.height > 3000 && (this.canvas.height < soAltas || semTela())) lido.data.fill(0);
    return lido;
  };
  globalThis.createImageBitmap = (...args) => semFoto() ? Promise.reject(new DOMException('The source image could not be decoded.', 'InvalidStateError')) : real.abrir.apply(globalThis, args);
  arquivo.convertToBlob = function (...args) {
    return semArquivo() ? Promise.reject(new DOMException('Readback of the source image has failed.', 'NotReadableError')) : real.gravar.apply(this, args);
  };
}, faltas);

test('falta memória por um instante: a imagem sai inteira', () => comNavegador({}, async (nav) => {
  const pagina = await nav.pagina(`${srv.base}/longa`);
  await faltarMemoria(nav, { telas: [1, 3], fotos: [4, 6], arquivos: [0, 1] });
  const { viewer, erro } = await nav.capturar(pagina, { limite: 20000 });
  assert.ok(viewer, erro);
  assert.deepEqual((await defeitosDaImagem(viewer, 'longa')).defeitos, []);
  assert.equal(await avisosDe(viewer), '');
}));

test('a memória não volta: entrega o que deu e avisa, ou explica, e a captura seguinte funciona', () => comNavegador({}, async (nav) => {
  const pagina = await nav.pagina(`${srv.base}/longa`), antes = await estado(pagina);

  // Só cabe a primeira parte da imagem, que é a mais alta. Contar as telas não serve: em máquina lenta, a barra
  // amarela do Chrome entra depois da primeira foto, e a captura recomeça com uma tela nova.
  await faltarMemoria(nav, { soAltas: 16000 });
  let r = await nav.capturar(pagina, { limite: 20000 });
  assert.ok(r.viewer, r.erro);
  assert.match(await avisosDe(r.viewer), /Faltou memória.*parou antes do fim/);
  const { vistos } = analisarRegua((await lerColunas(r.viewer, [20])).colunas[0], null);
  assert.ok(vistos.length > 5, 'a parte pronta não foi entregue');
  assert.deepEqual(vistos, PAGINAS.longa.blocos.slice(0, vistos.length).map(([n]) => n));
  assert.deepEqual(await estado(pagina), antes);

  await faltarMemoria(nav, { telas: [0, Infinity] });   // nem a primeira
  r = await nav.capturar(pagina, { limite: 20000 });
  assert.match(r.erro, /Faltou memória/);
  assert.deepEqual(await estado(pagina), antes);

  await faltarMemoria(nav, { arquivos: [0, Infinity] }); // falta só na hora de gravar, com o resultado já aberto
  r = await nav.capturar(pagina, { limite: 20000 });
  assert.match(await r.viewer?.evaluate(() => document.getElementById('carregando').textContent) ?? r.erro, /Faltou memória/);

  await faltarMemoria(nav);                             // a memória voltou: o recado antigo não pode atrapalhar
  r = await nav.capturar(pagina, { limite: 20000 });
  assert.ok(r.viewer, r.erro);
  assert.deepEqual((await defeitosDaImagem(r.viewer, 'longa')).defeitos, []);
}));

test('duas telas com escalas diferentes: a janela muda de tela no meio da captura', () => comNavegador({
  escala: null, argumentos: ['--screen-info={1920x1080 devicePixelRatio=1}{1920x1080 devicePixelRatio=1.5}']
}, async (nav) => {
  const pagina = await nav.pagina(`${srv.base}/longa`), telas = [{ left: 10, top: 10 }, { left: 2100, top: 10 }];
  const escalaDaPagina = () => pagina.evaluate(() => devicePixelRatio);
  for (const [de, para, escala] of [[1, 1, 1.5], [0, 1, 1.5], [1, 0, 1]]) {
    await nav.redimensionar(pagina, telas[de]);
    await dormir(500);
    const ignorar = nav.viewers();
    await nav.clicarIcone(pagina);
    if (de !== para) {
      await nav.fotografando(4);
      await nav.redimensionar(pagina, telas[para]);
    }
    const { viewer, erro } = await nav.esperarResultado({ limite: 20000, ignorar });
    assert.ok(viewer, erro);
    assert.equal(await escalaDaPagina(), escala, 'a janela não mudou de tela');
    assert.deepEqual((await defeitosDaImagem(viewer, 'longa', escala)).defeitos, [], `da tela ${de + 1} para a ${para + 1}`);
  }
}));

test('outra extensão com quadro na página (gerenciador de senha)', () => comNavegador({ outras: [path.join(AQUI, 'apoio/outra-extensao')] }, async (nav) => {
  const r = await capturarEConferir(nav, srv.base, 'suave');
  assert.deepEqual(r.defeitos, []);
}));

test('a extensão é recarregada no meio: a página volta ao normal sozinha', () => comNavegador({}, async (nav) => {
  const pagina = await nav.pagina(`${srv.base}/longa`);
  await pagina.evaluate(() => scrollTo(0, 900));
  const antes = await estado(pagina);
  await nav.clicarIcone(pagina);
  await nav.fotografando(4);
  await nav.sw.evaluate(() => chrome.runtime.reload()).catch(() => {});
  await dormir(1200);
  assert.deepEqual(await estado(pagina), antes);
}));

test('página que não responde à limpeza: o resultado sai assim mesmo, e a fila anda', () => comNavegador({}, async (nav) => {
  const pagina = await nav.pagina(`${srv.base}/longa`);
  // Uma página travada de vez não responde nem a isto, e esperar sem prazo calava a extensão em todas as abas.
  await nav.sw.evaluate(() => { chrome.scripting.removeCSS = () => new Promise(() => {}); });
  const { viewer, erro } = await nav.capturar(pagina, { limite: 20000 });
  assert.ok(viewer, erro);
  assert.deepEqual((await defeitosDaImagem(viewer, 'longa')).defeitos, []);
}));

test('janela anônima: captura certa e nada gravado no perfil normal', () => comNavegador({}, async (nav) => {
  const pagina = await nav.anonima(`${srv.base}/comum`);
  const { viewer, erro } = await nav.capturar(pagina, { limite: 20000 });
  assert.ok(viewer, erro);
  assert.deepEqual((await defeitosDaImagem(viewer, 'comum')).defeitos, []);
  assert.equal(await viewer.evaluate(async () => (await chrome.tabs.getCurrent()).incognito), true, 'o resultado deve abrir na própria janela anônima');
  const normal = await nav.pagina(`chrome-extension://${nav.id}/viewer.html`);
  const guardadas = await normal.evaluate(async () => {
    const banco = (await indexedDB.databases()).find((b) => b.name === 'pagina-inteira');
    if (!banco) return 0;
    const db = await new Promise((ok) => { const p = indexedDB.open(banco.name); p.onsuccess = () => ok(p.result); });
    return new Promise((ok) => { const p = db.transaction('capturas').objectStore('capturas').count(); p.onsuccess = () => ok(p.result); });
  });
  assert.equal(guardadas, 0, 'a captura anônima ficou guardada no perfil normal');
}));
