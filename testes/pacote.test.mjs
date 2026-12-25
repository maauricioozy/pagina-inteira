// O que vai para o computador da pessoa: permissões, arquivos, e a troca por uma versão nova.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { EXTENSAO, abrir, copiaDaExtensao } from './apoio/navegador.mjs';
import { ligarServidor } from './apoio/servidor.mjs';
import { defeitosDaImagem } from './apoio/conferir.mjs';

const ler = (nome) => readFileSync(path.join(EXTENSAO, nome), 'utf8');
const manifesto = JSON.parse(ler('manifest.json'));
const arquivos = readdirSync(EXTENSAO, { recursive: true }).map((n) => n.replaceAll('\\', '/'));
const codigo = arquivos.filter((n) => /\.(js|css|html)$/.test(n));

test('pede só as quatro permissões explicadas no README, e nenhum acesso permanente a sites', () => {
  assert.deepEqual([...manifesto.permissions].sort(), ['activeTab', 'debugger', 'downloads', 'scripting']);
  for (const campo of ['host_permissions', 'optional_permissions', 'optional_host_permissions', 'content_scripts', 'externally_connectable', 'web_accessible_resources']) {
    assert.equal(manifesto[campo], undefined, campo);
  }
});

test('a versão do manifesto e a do código são a mesma', () => {
  assert.equal(ler('versao.js').match(/VERSAO = '([^']+)'/)[1], manifesto.version);
});

test('o Chrome dá o atalho anunciado a quem acabou de instalar', async () => {
  // Combinação que o próprio Chrome usa é recusada sem aviso. Foi o que aconteceu com Alt+Shift+P, que virou "criar grupo de abas".
  const nav = await abrir(), anunciado = manifesto.commands._execute_action.suggested_key.default;
  try {
    assert.ok((await nav.sw.evaluate(() => chrome.commands.getAll()))[0].shortcut, `${anunciado} foi recusado`);
    assert.ok(manifesto.action.default_title.includes(anunciado), 'o texto do ícone anuncia outro atalho');
  } finally { await nav.fechar(); }
});

test('nenhum código vem de fora, e o Chrome barra qualquer conversa da extensão com a internet', async () => {
  for (const nome of codigo) assert.doesNotMatch(ler(nome), /https?:\/\/(?!www\.w3\.org)|\beval\(|new Function/, nome);
  const srv = await ligarServidor(), nav = await abrir();
  try {
    const sair = (url) => fetch(url, { mode: 'no-cors' }).then(() => 'saiu', () => 'barrado');
    const pagina = await nav.pagina(`${srv.base}/curta`);
    assert.equal(await pagina.evaluate(sair, `${srv.base}/comum`), 'saiu', 'o endereço de teste precisa funcionar fora da extensão');
    assert.equal(await nav.sw.evaluate(sair, `${srv.base}/comum`), 'barrado');
    const { viewer } = await nav.capturar(pagina);
    assert.equal(await viewer.evaluate(sair, `${srv.base}/comum`), 'barrado');
  } finally {
    await nav.fechar();
    await srv.desligar();
  }
});

test('todo arquivo citado existe, e não sobra código sem uso', () => {
  const usados = new Set(['manifest.json']);
  const usar = (nome) => {
    if (usados.has(nome)) return;
    assert.ok(existsSync(path.join(EXTENSAO, nome)), `falta ${nome}`);
    usados.add(nome);
    if (/\.(js|css|html)$/.test(nome)) for (const [, outro] of ler(nome).matchAll(/['"`](?:\.\/)?([\w/-]+\.(?:js|css|html|png))\b/g)) usar(outro);
  };
  for (const [, nome] of JSON.stringify(manifesto).matchAll(/"([\w/-]+\.(?:js|html|png))"/g)) usar(nome);
  assert.deepEqual(arquivos.filter((n) => /\.(js|css|html|png)$/.test(n) && !usados.has(n)), []);
});

for (const caso of ['', ', com a janelinha presa ao ícone', ', mesmo trocando de aba durante o aviso']) test(`arquivos trocados por uma versão nova${caso}: a extensão recomeça sozinha e captura`, async () => {
  const presa = caso.includes('presa'), troca = caso.includes('trocando');
  // Até a 2.0.3 a janelinha ficava presa ao ícone pelo manifesto, e era ela quem recebia o clique.
  const antiga = copiaDaExtensao((m) => { m.version = '1.9.0'; if (presa) m.action.default_popup = 'popup.html'; });
  writeFileSync(path.join(antiga.pasta, 'versao.js'), ler('versao.js').replace(manifesto.version, '1.9.0'));
  const srv = await ligarServidor(), nav = await abrir({ extensao: antiga.pasta });
  try {
    await nav.telaDeExtensoes();
    const pagina = await nav.pagina(`${srv.base}/curta`);
    if (!presa) assert.ok((await nav.capturar(pagina)).viewer);
    cpSync(EXTENSAO, antiga.pasta, { recursive: true, filter: (de) => !de.endsWith('.pdf') });
    const reiniciou = nav.ctx.waitForEvent('serviceworker', { timeout: 15000 });
    await nav.clicarIcone(pagina);
    if (troca) {
      const aviso = async () => (await nav.popup())?.evaluate(() => document.getElementById('status').textContent).catch(() => null);
      for (let i = 0; i < 100 && !/atualizada/.test(await aviso()); i++) await new Promise((ok) => setTimeout(ok, 20));
      await (await nav.ctx.newPage()).bringToFront(); // a janelinha fecha antes da hora
    }
    assert.equal(await (await reiniciou).evaluate(() => chrome.runtime.getManifest().version), manifesto.version);
    const { viewer, erro } = await nav.capturar(pagina);
    assert.ok(viewer, erro);
    assert.deepEqual((await defeitosDaImagem(viewer, 'curta')).defeitos, []);
  } finally {
    await nav.fechar();
    await srv.desligar();
    antiga.apagar();
  }
});
