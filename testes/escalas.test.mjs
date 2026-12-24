// Zoom do navegador e escala do Windows (125%, 150%, 175%) sem borrar nem pular linha.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { abrir } from './apoio/navegador.mjs';
import { ligarServidor } from './apoio/servidor.mjs';
import { capturarEConferir } from './apoio/conferir.mjs';

const CASOS = [
  { escala: 1, zooms: [0.5, 0.8, 0.9, 1.1, 1.25, 1.5, 2] },
  { escala: 1.25, zooms: [1, 0.8, 1.1] },
  { escala: 1.5, zooms: [1, 0.67, 1.25] },
  { escala: 1.75, zooms: [1] },
  { escala: 2, zooms: [1, 0.75] }
].filter((c) => !process.env.ESCALA || c.escala === Number(process.env.ESCALA));
const ZOOM = process.env.ZOOM && Number(process.env.ZOOM);

let srv;
before(async () => { srv = await ligarServidor(); });
after(() => srv.desligar());

for (const { escala, zooms } of CASOS) {
  test(`escala do Windows em ${escala * 100}%`, { timeout: 240000 }, async (t) => {
    const nav = await abrir({ escala });
    try {
      for (const zoom of zooms.filter((z) => !ZOOM || z === ZOOM)) {
        for (const nome of ['comum', 'app', 'sequestrada']) {
          await t.test(`zoom ${Math.round(zoom * 100)}%, página ${nome}`, async () => {
            const r = await capturarEConferir(nav, srv.base, nome, { escala, zoom });
            assert.deepEqual(r.defeitos, []);
            for (const p of nav.ctx.pages().slice(1)) await p.close();
          });
        }
      }
    } finally { await nav.fechar(); }
  });
}
