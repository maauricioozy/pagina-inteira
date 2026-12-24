// Página enorme, rolagem infinita e lista lenta: a imagem sai em partes, e a captura sabe a hora de esperar e a de parar.
import { test, before, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { abrir } from './apoio/navegador.mjs';
import { ligarServidor } from './apoio/servidor.mjs';
import { capturarEConferir } from './apoio/conferir.mjs';

let nav, srv;
before(async () => { srv = await ligarServidor(); nav = await abrir(); });
after(async () => { await nav.fechar(); await srv.desligar(); });
afterEach(async () => { for (const p of nav.ctx.pages().slice(1)) await p.close().catch(() => {}); });

test('90 mil pixels de altura, em partes que se encaixam', async () => {
  const r = await capturarEConferir(nav, srv.base, 'enorme', { limite: 60000 });
  assert.deepEqual(r.defeitos, []);
  assert.equal(r.partes.reduce((s, [, h]) => s + h, 0), 90060);
  assert.ok(r.partes.every(([, h]) => h <= 16000));
});

test('rolagem que termina: vai até o fim de verdade', async () => {
  const r = await capturarEConferir(nav, srv.base, 'infinita?limite=30&demora=500', { limite: 60000 });
  assert.deepEqual(r.defeitos, []);
  assert.deepEqual(r.avisos, []);
  assert.equal(r.partes.reduce((s, [, h]) => s + h, 0), 30 * 700 + 1);
});

// A lista só mantém na página as linhas à vista, e cada uma passa um tempo sem o conteúdo. Quem fotografa antes não tem
// segunda chance: quando ele chega, a linha já saiu da página.
for (const [caso, endereco] of [
  ['linhas de folga acima e abaixo da tela', 'lista-virtual?folga=3&demora=600'],
  ['tabela que rola por dentro', 'tabela-virtual?folga=1&demora=700'],
  ['cada linha num tempo, com o aviso "Carregando"', 'lista-virtual?demora=300-700&aviso=Carregando'],
  ['a linha pronta entra no lugar da que dizia "Carregando"', 'lista-virtual?demora=300-700&troca&aviso=Carregando']
]) {
  test(`lista que enche devagar, ${caso}: nenhuma linha falta nem sai pela metade`, async () => {
    const r = await capturarEConferir(nav, srv.base, endereco);
    assert.deepEqual(r.defeitos, []);
    assert.deepEqual(r.avisos, []);
  });
}

test('rolagem sem fim: para no limite e avisa', async () => {
  const r = await capturarEConferir(nav, srv.base, 'infinita', { limite: 90000 });
  assert.deepEqual(r.defeitos, []);
  assert.match(r.avisos.join(' '), /120\.000 pixels/);
});
