// Codificador de PNG mínimo (só para as páginas de teste), sem dependência externa.
import zlib from 'node:zlib';

const TABELA = Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n >>> 0;
});
const crc = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = TABELA[(c ^ b) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const pedaco = (tipo, dados) => {
  const corpo = Buffer.concat([Buffer.from(tipo), dados]);
  const saida = Buffer.alloc(dados.length + 12);
  saida.writeUInt32BE(dados.length, 0);
  corpo.copy(saida, 4);
  saida.writeUInt32BE(crc(corpo), dados.length + 8);
  return saida;
};

/** pintar(x, y) devolve [r, g, b] */
export function png(largura, altura, pintar) {
  const linhas = Buffer.alloc((largura * 3 + 1) * altura);
  let p = 0;
  for (let y = 0; y < altura; y++) {
    linhas[p++] = 0;
    for (let x = 0; x < largura; x++) for (const c of pintar(x, y)) linhas[p++] = c;
  }
  const cab = Buffer.alloc(13);
  cab.writeUInt32BE(largura, 0);
  cab.writeUInt32BE(altura, 4);
  cab.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pedaco('IHDR', cab), pedaco('IDAT', zlib.deflateSync(linhas, { level: 1 })), pedaco('IEND', Buffer.alloc(0))
  ]);
}

export const LARGURA_REGUA = 48; // px CSS: 40 de código + 8 de listra preto e branco

/**
 * Régua: cada linha de pixel carrega o número do bloco e o número da própria linha.
 * R = bloco, G = 4 bits de conferência + 4 bits altos da linha, B = 8 bits baixos da linha.
 * As 8 colunas da direita alternam preto e branco a cada linha: se a imagem for reamostrada, vira cinza.
 */
export function regua(bloco, altura) {
  return png(LARGURA_REGUA, altura, (x, y) => {
    if (x >= 40) return y % 2 ? [255, 255, 255] : [0, 0, 0];
    return corDaLinha(bloco, y);
  });
}

/** Imita uma foto: manchas suaves com granulado, que o PNG quase não consegue comprimir. */
export function foto(n, largura, altura) {
  let sorte = n * 7919 + 1;
  return png(largura, altura, (x, y) => {
    sorte = (sorte * 1103515245 + 12345) & 0x7fffffff;
    const luz = 128 + 60 * Math.sin(x / 90 + n) + 50 * Math.cos(y / 70 - n);
    return [luz + ((sorte >> 8) & 15), luz * 0.8 + ((sorte >> 13) & 15), 200 - luz * 0.5 + ((sorte >> 18) & 15)].map((v) => Math.max(0, Math.min(255, v | 0)));
  });
}

export function corDaLinha(bloco, linha) {
  const b = bloco & 255;
  return [b, (((b * 7 + linha) & 15) << 4) | ((linha >> 8) & 15), linha & 255];
}
