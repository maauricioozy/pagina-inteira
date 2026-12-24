// Página enorme e rolagem infinita: a imagem sai em partes e a captura sabe a hora de parar.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { abrir } from './apoio/navegador.mjs';
import { ligarServidor } from './apoio/servidor.mjs';
import { capturarEConferir } from './apoio/conferir.mjs';

let nav, srv;
before(async () => { srv = await ligarServidor(); nav = await abrir(); });
after(async () => { await nav.fechar(); await srv.desligar(); });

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

test('rolagem sem fim: para no limite e avisa', async () => {
  const r = await capturarEConferir(nav, srv.base, 'infinita', { limite: 90000 });
  assert.deepEqual(r.defeitos, []);
  assert.match(r.avisos.join(' '), /120\.000 pixels/);
});
