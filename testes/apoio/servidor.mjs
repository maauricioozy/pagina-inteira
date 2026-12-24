// Servidor local das páginas de teste. Rode `npm run paginas` para abrir e testar à mão.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { foto, png, regua } from './png.mjs';
import { PAGINAS } from './paginas.mjs';

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

/** PDF mínimo de 3 páginas, para testar a captura com o leitor de PDF do Chrome aberto. */
function pdfDeTeste() {
  const texto = (n) => `BT /F1 48 Tf 72 700 Td (Pagina ${n} do PDF de teste) Tj ET`;
  const objetos = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [4 0 R 6 0 R 8 0 R] /Count 3 >>', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  for (let n = 1; n <= 3; n++) {
    objetos.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${objetos.length + 2} 0 R >>`);
    objetos.push(`<< /Length ${texto(n).length} >>\nstream\n${texto(n)}\nendstream`);
  }
  let s = '%PDF-1.4\n';
  const pos = objetos.map((o, i) => { const p = s.length; s += `${i + 1} 0 obj\n${o}\nendobj\n`; return p; });
  const xref = s.length;
  s += `xref\n0 ${objetos.length + 1}\n0000000000 65535 f \n` + pos.map((p) => String(p).padStart(10, '0') + ' 00000 n \n').join('');
  return Buffer.from(s + `trailer\n<< /Size ${objetos.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`, 'latin1');
}

/** Qualquer endereço aceita ?atraso=ms: a resposta inteira demora esse tempo. */
export async function ligarServidor(porta = 0) {
  const cache = new Map();
  const pedidos = [];
  const srv = http.createServer(async (req, res) => {
    const u = new URL(req.url, 'http://local');
    pedidos.push(u.pathname + u.search);
    const atraso = Number(u.searchParams.get('atraso') || 0);
    if (atraso) await esperar(atraso);
    const mandar = (tipo, corpo, cab = {}) => { res.writeHead(200, { 'content-type': tipo, 'cache-control': 'no-store', ...cab }); res.end(corpo); };

    let m = u.pathname.match(/^\/regua\/(\d+)-(\d+)\.png$/);
    if (m) {
      if (!cache.has(m[0])) cache.set(m[0], regua(+m[1], +m[2]));
      return mandar('image/png', cache.get(m[0]));
    }
    m = u.pathname.match(/^\/cor\/([0-9a-f]{6})\/(\d+)x(\d+)\.png$/);
    if (m) {
      const cor = [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16));
      return mandar('image/png', png(+m[2], +m[3], (x, y) => ((x >> 4) + (y >> 4)) % 2 ? cor : cor.map((c) => Math.max(0, c - 18))));
    }
    m = u.pathname.match(/^\/foto\/(\d+)\/(\d+)x(\d+)\.png$/);
    if (m) {
      if (!cache.has(m[0])) cache.set(m[0], foto(+m[1], +m[2], +m[3]));
      return mandar('image/png', cache.get(m[0]));
    }
    if (u.pathname === '/cores.webm') return mandar('video/webm', await readFile(new URL('./cores.webm', import.meta.url)));
    if (u.pathname === '/documento.pdf') return mandar('application/pdf', pdfDeTeste());
    const nome = u.pathname.slice(1) || 'indice';
    if (nome === 'indice') {
      return mandar('text/html; charset=utf-8', '<!doctype html><meta charset="utf-8"><title>Páginas de teste</title><style>body{font:16px/1.6 system-ui;max-width:760px;margin:40px auto;padding:0 20px}</style><h1>Páginas de teste</h1><ul>' +
        Object.entries(PAGINAS).map(([k, p]) => `<li><a href="/${k}">${k}</a>: ${p.sobre || ''}</li>`).join('') + '</ul>');
    }
    const pag = PAGINAS[nome];
    if (!pag) { res.writeHead(404); return res.end('não existe'); }
    const corpo = typeof pag.corpo === 'function' ? pag.corpo(u) : pag.corpo;
    if (u.searchParams.has('falta')) {
      // ?falta=ms&depois=N: a página chega em dois pedaços, e o segundo (a partir do bloco N + 1) demora.
      const corte = corpo.split('<section').slice(0, 1 + Number(u.searchParams.get('depois'))).join('<section').length;
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
      res.write(corpo.slice(0, corte));
      await esperar(Number(u.searchParams.get('falta')));
      return res.end(corpo.slice(corte));
    }
    mandar(pag.tipo || 'text/html; charset=utf-8', corpo, pag.cabecalhos);
  });
  await new Promise((r) => srv.listen(porta, '127.0.0.1', r));
  const base = `http://127.0.0.1:${srv.address().port}`;
  return { base, pedidos, desligar: () => new Promise((r) => { srv.closeAllConnections?.(); srv.close(r); }) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { base } = await ligarServidor(Number(process.env.PORTA || 8123));
  console.log(`Páginas de teste em ${base}  (Ctrl+C para parar)`);
}
