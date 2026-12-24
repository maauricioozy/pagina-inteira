// Leitor mínimo dos PDFs que a extensão gera: folhas, textos do rodapé, links e pixels das imagens.
import zlib from 'node:zlib';

export function lerPdf(bytes) {
  const cru = bytes.toString('latin1');
  const inicio = Number(cru.match(/startxref\s+(\d+)\s+%%EOF\s*$/)[1]);
  const [, total] = cru.slice(inicio).match(/^xref\n0 (\d+)\n/);
  const linhas = cru.slice(inicio).split('\n').slice(3, 2 + Number(total));
  const objetos = linhas.map((l, i) => {
    const pos = Number(l.slice(0, 10));
    if (!cru.startsWith(`${i + 1} 0 obj\n`, pos)) throw new Error(`a tabela do PDF aponta o objeto ${i + 1} para o lugar errado`);
    const corpo = cru.slice(pos, cru.indexOf('endobj', pos));
    const tamanho = corpo.match(/\/Length (\d+) >>\nstream\n/);
    if (!tamanho) return { dic: corpo };
    const de = pos + corpo.indexOf('stream\n') + 7;
    return { dic: corpo.slice(0, corpo.indexOf('stream\n')), dados: bytes.subarray(de, de + Number(tamanho[1])) };
  });
  const obj = (ref) => objetos[Number(ref) - 1];
  const folhas = obj(cru.match(/\/Root (\d+)/)[1]).dic && obj(2).dic.match(/\/Kids \[([^\]]*)\]/)[1].match(/\d+(?= 0 R)/g).map((n) => {
    const { dic } = obj(n);
    const imagem = obj(dic.match(/\/I (\d+) 0 R/)[1]);
    const num = (campo) => Number(imagem.dic.match(new RegExp(`/${campo} (\\d+)`))[1]);
    const desenho = obj(dic.match(/\/Contents (\d+)/)[1]).dados.toString('latin1');
    return {
      papel: dic.match(/\/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/).slice(1).map(Number),
      largura: num('Width'), altura: num('Height'),
      filtro: imagem.dic.match(/\/Filter \/(\w+)/)[1], dados: imagem.dados,
      textos: [...desenho.matchAll(/<([0-9a-f]+)> Tj/g)].map((m) => Buffer.from(m[1], 'hex').toString('latin1')),
      link: obj(dic.match(/\/Annots \[(\d+)/)[1]).dic.match(/\/URI \(((?:\\.|[^)])*)\)/)?.[1]
    };
  });
  const titulo = cru.match(/\/Title <FEFF([0-9a-f]*)>/)[1].match(/.{4}/g).map((h) => String.fromCharCode(parseInt(h, 16))).join('');
  return { folhas, titulo };
}

/** Pixels RGB de uma folha gravada sem perda. */
export function pixels({ dados, largura, altura }) {
  const cru = zlib.inflateSync(dados), n = largura * 3, saida = Buffer.alloc(n * altura);
  for (let y = 0; y < altura; y++) {
    const tipo = cru[y * (n + 1)], de = y * (n + 1) + 1, para = y * n;
    for (let i = 0; i < n; i++) {
      const a = i >= 3 ? saida[para + i - 3] : 0, b = y ? saida[para + i - n] : 0, c = i >= 3 && y ? saida[para + i - n - 3] : 0;
      let previsto = 0;
      if (tipo === 1) previsto = a;
      else if (tipo === 2) previsto = b;
      else if (tipo === 3) previsto = (a + b) >> 1;
      else if (tipo === 4) {
        const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
        previsto = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      saida[para + i] = (cru[de + i] + previsto) & 255;
    }
  }
  return saida;
}
