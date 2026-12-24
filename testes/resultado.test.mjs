// A tela de resultado: baixar, copiar, PDF, ampliar, refazer e as mensagens quando algo falha.
import { test, before, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { abrir, analisarRegua, medirBorrao } from './apoio/navegador.mjs';
import { ligarServidor } from './apoio/servidor.mjs';
import { PAGINAS } from './apoio/paginas.mjs';
import { lerPdf, pixels } from './apoio/pdf.mjs';

const DATA = String.raw`\d{4}-\d\d-\d\d_\d{6}`;
let nav, srv, pasta;
before(async () => {
  srv = await ligarServidor();
  pasta = mkdtempSync(path.join(tmpdir(), 'pagina-inteira-baixados-'));
  nav = await abrir({ baixados: pasta });
  await nav.baixarDeVerdade();
});
after(async () => { await nav.fechar(); await srv.desligar(); rmSync(pasta, { recursive: true, force: true }); });
afterEach(async () => { for (const p of nav.ctx.pages().slice(1)) await p.close().catch(() => {}); });

async function resultado(nome) {
  const pagina = await nav.pagina(`${srv.base}/${nome}`);
  const { viewer, erro } = await nav.capturar(pagina);
  assert.ok(viewer, erro);
  await viewer.bringToFront();
  return { pagina, viewer };
}
/** Clica e devolve a mensagem que aparece no pé da tela. */
async function clicar(viewer, seletor) {
  await viewer.evaluate(() => { document.getElementById('toast').hidden = true; });
  await viewer.click(seletor);
  await viewer.waitForFunction(() => !document.getElementById('toast').hidden, null, { timeout: 30000 });
  return viewer.textContent('#toast span');
}
/** Ctrl+V em uma página comum: devolve o tamanho da imagem colada. */
async function colar(pagina) {
  await pagina.bringToFront();
  await pagina.evaluate(() => {
    globalThis.colou = new Promise((ok, erro) => addEventListener('paste', (e) => {
      createImageBitmap(e.clipboardData.files[0]).then(({ width, height }) => ok([width, height]), erro);
    }, { once: true }));
    document.body.contentEditable = true;
    document.body.focus();
  });
  await pagina.keyboard.press('Control+V');
  return pagina.evaluate(() => Promise.race([globalThis.colou, new Promise((ok) => setTimeout(ok, 8000, 'nada foi colado'))]));
}
const salvos = () => { const p = path.join(pasta, 'Página Inteira'); return existsSync(p) ? readdirSync(p).sort() : []; };
const medidasPng = (arquivo) => { const b = readFileSync(path.join(pasta, 'Página Inteira', arquivo)); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };

test('baixar: arquivo na subpasta, com site e data no nome, e só avisa depois de salvo', async () => {
  const { viewer } = await resultado('comum');
  assert.match(await clicar(viewer, '#baixar'), /Imagem salva em Downloads/);
  const novo = salvos().at(-1);
  assert.match(novo, new RegExp(`^127\\.0\\.0\\.1_${DATA}\\.png$`));
  assert.equal(medidasPng(novo)[1], 8460);
  assert.equal(await viewer.isVisible('#pasta'), true);
});

test('imagem em partes: baixa todas, e copia a que está na tela', async () => {
  const { viewer, pagina } = await resultado('longa');
  const antes = salvos();
  assert.match(await clicar(viewer, '#baixar'), /2 imagens salvas/);
  const novos = salvos().filter((n) => !antes.includes(n));
  assert.match(novos.join(' '), new RegExp(`^127\\.0\\.0\\.1_${DATA}_parte1de2\\.png 127\\.0\\.0\\.1_${DATA}_parte2de2\\.png$`));
  assert.deepEqual(novos.map((n) => medidasPng(n)[1]), [16000, 5660]);
  await viewer.evaluate(() => scrollTo(0, 1e6));
  assert.match(await clicar(viewer, '#copiar'), /Parte 2 de 2 copiada/);
  assert.equal((await colar(pagina))[1], 5660);
});

test('copiar: a imagem inteira vai para a área de transferência', async () => {
  const { viewer, pagina } = await resultado('curta');
  assert.match(await clicar(viewer, '#copiar'), /Imagem copiada/);
  assert.deepEqual(await colar(pagina), await viewer.evaluate(() => { const i = document.querySelector('#partes img'); return [i.naturalWidth, i.naturalHeight]; }));
});

/** O PDF da página "comum": todas as linhas em folhas A4, sem borrar e sem cortar letra ou figura. */
function conferirPdf(arquivo, endereco) {
  const { folhas, titulo } = lerPdf(readFileSync(arquivo));
  assert.equal(titulo, 'Página longa comum');
  assert.equal(folhas.reduce((s, f) => s + f.altura, 0), 8460);
  const codigo = [], listra = [];
  folhas.forEach((f, i) => {
    assert.deepEqual(f.papel, [595.28, 841.89]);
    assert.equal(f.filtro, 'FlateDecode', 'página de texto precisa entrar sem perda');
    assert.equal(f.textos[0], endereco);
    assert.match(f.textos[1], new RegExp(`^\\d\\d/\\d\\d/\\d{4}   ${i + 1} de ${folhas.length}$`));
    assert.equal(f.link, endereco);
    const rgb = pixels(f), ponto = (x, y) => [...rgb.subarray((y * f.largura + x) * 3, (y * f.largura + x) * 3 + 3)];
    for (let y = 0; y < f.altura; y++) { codigo.push(...ponto(20, y), 255); listra.push(...ponto(44, y), 255); }
    if (i === folhas.length - 1) return;
    const ultima = Array.from({ length: f.largura - 60 }, (_, x) => ponto(x + 60, f.altura - 1).join());
    assert.equal(new Set(ultima).size, 1, `a folha ${i + 1} corta alguma coisa ao meio`);
  });
  assert.deepEqual(analisarRegua(Buffer.from(codigo), PAGINAS.comum.blocos).defeitos, []);
  assert.equal(medirBorrao(Buffer.from(listra), Buffer.from(codigo)), 0);
}

test('PDF: folhas A4 com todas as linhas, sem borrar e sem cortar letra ou figura', async () => {
  const { viewer, pagina } = await resultado('comum');
  assert.match(await clicar(viewer, '#pdf'), /PDF salvo em Downloads/);
  const arquivo = salvos().find((n) => n.endsWith('.pdf'));
  assert.match(arquivo, new RegExp(`^127\\.0\\.0\\.1_${DATA}\\.pdf$`));
  conferirPdf(path.join(pasta, 'Página Inteira', arquivo), pagina.url());
});

test('PDF em computador sem placa de vídeo: o texto também entra sem perda', async () => {
  const baixados = mkdtempSync(path.join(tmpdir(), 'pagina-inteira-sem-placa-'));
  const outro = await abrir({ baixados, argumentos: ['--disable-gpu'] });
  try {
    await outro.baixarDeVerdade();
    const pagina = await outro.pagina(`${srv.base}/comum`);
    const { viewer, erro } = await outro.capturar(pagina);
    assert.ok(viewer, erro);
    await viewer.bringToFront();
    assert.match(await clicar(viewer, '#pdf'), /PDF salvo em Downloads/);
    const [arquivo] = readdirSync(path.join(baixados, 'Página Inteira'));
    conferirPdf(path.join(baixados, 'Página Inteira', arquivo), pagina.url());
  } finally {
    await outro.fechar();
    rmSync(baixados, { recursive: true, force: true });
  }
});

test('PDF de fotos usa JPEG para não ficar gigante', async () => {
  const { viewer } = await resultado('fotos');
  assert.match(await clicar(viewer, '#pdf'), /PDF salvo/);
  const { folhas } = lerPdf(readFileSync(path.join(pasta, 'Página Inteira', salvos().filter((n) => n.endsWith('.pdf')).at(-1))));
  const imagem = await viewer.evaluate(async () => (await (await fetch(document.querySelector('#partes img').src)).blob()).size);
  assert.ok(folhas.some((f) => f.filtro === 'DCTDecode'));
  assert.ok(folhas.reduce((s, f) => s + f.dados.length, 0) < imagem / 2);
});

test('imagem mais larga que a janela: clique amplia para o tamanho real, outro clique volta', async () => {
  const { viewer } = await resultado('larga');
  const medir = () => viewer.evaluate(() => {
    const i = document.querySelector('#partes img').getBoundingClientRect(), b = document.getElementById('baixar').getBoundingClientRect();
    return { imagem: Math.round(i.width * devicePixelRatio), janela: document.documentElement.clientWidth, botao: b.right };
  });
  const antes = await medir();
  assert.equal(antes.imagem, antes.janela);
  await viewer.click('#partes img', { position: { x: antes.janela * 0.9, y: 300 } });
  const real = await medir();
  assert.equal(real.imagem, 2400);
  assert.ok(await viewer.evaluate(() => scrollX) > 900, 'a ampliação deve ir para o ponto clicado');
  assert.ok(real.botao <= real.janela, 'os botões continuam na tela');
  await viewer.click('#partes img', { position: { x: 1600, y: 500 } });
  assert.equal((await medir()).imagem, antes.janela);
});

test('capturar sem rolar refaz a mesma página; com a página fechada, explica', async () => {
  const { viewer, pagina } = await resultado('comum');
  const ignorar = nav.viewers();
  await viewer.click('#direto');
  const { viewer: nova, erro } = await nav.esperarResultado({ ignorar, limite: 20000 });
  assert.ok(nova, erro);
  assert.equal(JSON.parse(await nova.getAttribute('#info', 'title')).modo, 'semRolar');
  await pagina.close();
  await viewer.bringToFront();
  assert.match(await clicar(viewer, '#direto'), /foi fechada ou mudou de endereço/);
});

test('capturar sem rolar assim que a imagem aparece, em disco lento: o pedido não se perde', async () => {
  // A captura grava a imagem e depois apaga as antigas. Aqui essa segunda parte demora, e a imagem já está na tela.
  await nav.sw.evaluate(() => {
    const abrir = IDBFactory.prototype.open;
    let vezes = 0;
    IDBFactory.prototype.open = function (...a) {
      const banco = abrir.apply(this, a), lento = {};
      if (++vezes < 2) return banco;
      IDBFactory.prototype.open = abrir;
      banco.onsuccess = () => setTimeout(() => { lento.result = banco.result; lento.onsuccess(); }, 1500);
      return lento;
    };
  });
  const { viewer } = await resultado('comum');
  const ignorar = nav.viewers();
  await viewer.click('#direto');
  const { viewer: nova, erro } = await nav.esperarResultado({ ignorar, limite: 20000 });
  assert.ok(nova, erro);
  assert.equal(JSON.parse(await nova.getAttribute('#info', 'title')).modo, 'semRolar');
});

test('download que não acontece não é dado como salvo', async () => {
  const { viewer } = await resultado('curta');
  await nav.cdp.send('Browser.setDownloadBehavior', { behavior: 'deny' });
  try {
    assert.doesNotMatch(await clicar(viewer, '#baixar'), /salva/);
    assert.equal(await viewer.isEnabled('#baixar'), true);
  } finally {
    await nav.cdp.send('Browser.setDownloadBehavior', { behavior: 'default' });
  }
});

test('guarda só as cinco capturas mais recentes, e explica quando uma não existe mais', async () => {
  const { viewer } = await resultado('curta');
  const guardadas = await viewer.evaluate(async () => {
    const { guardar, ler } = await import(chrome.runtime.getURL('banco.js'));
    const agora = Date.now();
    for (let i = 1; i <= 7; i++) await guardar({ id: String(agora + i), erro: 'teste' });
    return (await Promise.all([1, 2, 3, 4, 5, 6, 7].map((i) => ler(String(agora + i))))).map(Boolean);
  });
  assert.deepEqual(guardadas, [false, false, true, true, true, true, true]);
  const antiga = await nav.ctx.newPage();
  await antiga.goto(`chrome-extension://${nav.id}/viewer.html?id=1000`);
  await antiga.waitForSelector('#carregando.erro');
  assert.match(await antiga.textContent('#carregando'), /não está mais guardada/);
});
