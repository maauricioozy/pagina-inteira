// Cada página de teste imita um tipo de site que costuma quebrar capturas. A régua colorida da
// esquerda denuncia qualquer linha que falte, repita ou saia borrada.
//
// Um grupo por processo: GRUPO=1/3 roda o primeiro terço das páginas.
import { test, before, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { abrir } from './apoio/navegador.mjs';
import { ligarServidor } from './apoio/servidor.mjs';
import { PAGINAS } from './apoio/paginas.mjs';
import { capturarEConferir } from './apoio/conferir.mjs';

const FORA = ['quadro-dentro', 'quadro-exemplo', 'quadro-ocupado', 'csp.css', 'imagem'];
const LENTAS = ['enorme', 'infinita'];       // vão por último, em testes/longas.test.mjs
const [parte, total] = (process.env.GRUPO || '1/1').split('/').map(Number);
const nomes = Object.keys(PAGINAS).filter((n) => !FORA.includes(n) && !LENTAS.includes(n)).filter((_, i) => i % total === parte - 1);

const AVISOS = { sequestrada: /desfaz a rolagem/ };

let nav, srv;
before(async () => { srv = await ligarServidor(); nav = await abrir(); });
after(async () => { await nav.fechar(); await srv.desligar(); });
afterEach(async () => { for (const p of nav.ctx.pages().slice(1)) await p.close().catch(() => {}); });

for (const nome of nomes) {
  test(`${nome}: ${PAGINAS[nome].sobre}`, async () => {
    const r = await capturarEConferir(nav, srv.base, nome);
    assert.deepEqual(r.defeitos, []);
    if (AVISOS[nome]) assert.match(r.avisos.join(' '), AVISOS[nome]);
    else assert.deepEqual(r.avisos, []);
  });
}
