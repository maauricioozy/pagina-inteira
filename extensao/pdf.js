// Monta um PDF em folhas A4 a partir da captura, sem biblioteca nenhuma.
//
// O corte de cada folha procura uma faixa vazia perto do pé: entre dois blocos, entre dois parágrafos,
// entre duas linhas. Figura que não cabe no resto da folha passa inteira para a próxima. As imagens
// entram sem perda e só viram JPEG quando são fotos, que sem perda ficariam muitas vezes maiores.

import { SemMemoria } from './motores.js';
import { telaNova } from './costura.js';

const A4 = { l: 595.28, a: 841.89 };              // em pontos
const MARGEM = 28, PE = 24;                       // pontos: cerca de 1 cm em volta, mais o rodapé
const PROCURA = 0.45;                             // parte de baixo da folha onde o corte pode cair

export async function montarPdf(captura, aoProgresso = () => {}) {
  const { largura, altura, partes, dpr = 1 } = captura;
  // Ocupa a largura da folha, mas não estica captura estreita além do tamanho que ela tem na tela.
  const escala = Math.min((A4.l - 2 * MARGEM) / largura, 0.75 / dpr);
  const porFolha = Math.floor((A4.a - 2 * MARGEM - PE) / escala);
  const fonte = new Fonte(partes, largura);
  const folhas = [];
  const previstas = Math.max(1, Math.ceil(altura / porFolha));
  try {
    for (let y = 0; y < altura;) {
      const limite = Math.min(altura, y + porFolha);
      const corte = limite < altura ? await melhorCorte(fonte, y, limite, porFolha, dpr) : limite;
      const tela = await fonte.recorte(y, corte - y);
      folhas.push({ ...(await comprimir(tela)), l: largura * escala, a: (corte - y) * escala });
      tela.canvas.width = tela.canvas.height = 0;
      y = corte;
      aoProgresso(folhas.length, Math.max(previstas, folhas.length + (y < altura ? 1 : 0)));
    }
  } finally {
    fonte.fechar();
  }
  return escrever(folhas, captura);
}

/** Lê qualquer trecho da captura, mesmo quando ele começa numa imagem e termina na seguinte. */
class Fonte {
  #abertas = new Map();
  constructor(partes, largura) {
    let y = 0;
    this.partes = partes.map((p) => { const de = y; y += p.altura; return { ...p, de }; });
    this.largura = largura;
    this.altura = y;
  }

  async recorte(y, h) {
    const c = telaNova(this.largura, h, '#fff');
    if (!c) throw new SemMemoria();
    for (const p of this.partes) {
      const de = Math.max(y, p.de), ate = Math.min(y + h, p.de + p.altura);
      if (p.de + p.altura <= y) { this.#abertas.get(p)?.close(); this.#abertas.delete(p); }
      if (ate <= de) continue;
      if (!this.#abertas.has(p)) this.#abertas.set(p, await createImageBitmap(p.blob));
      c.drawImage(this.#abertas.get(p), 0, de - p.de, this.largura, ate - de, 0, de - y, this.largura, ate - de);
    }
    return c;
  }

  fechar() { for (const b of this.#abertas.values()) b.close(); this.#abertas.clear(); }
}

/**
 * Onde cortar entre `y` e `limite`. A nota de cada linha vem da parte dela que não tem a cor de fundo:
 * espaço vazio dá zero, texto dá pouco, figura dá muito. O que existe em todas as linhas (um menu
 * lateral, por exemplo) não conta, e a raiz quadrada faz um título curto pesar quase como uma linha
 * cheia. Entra também a vizinhança, para o vão entre dois blocos ganhar do vão entre duas linhas e um
 * título não se separar do texto dele, e a distância até o pé, para não desperdiçar papel.
 */
async function melhorCorte(fonte, y, limite, porFolha, dpr) {
  const zona = Math.min(limite - y - 1, Math.floor(porFolha * PROCURA));
  const perto = Math.round(3 * dpr), folga = Math.round(30 * dpr);
  const de = Math.max(0, limite - zona - folga), h = Math.min(fonte.altura, limite + folga) - de;
  const w = fonte.largura, c = await fonte.recorte(de, h);
  const { data } = c.getImageData(0, 0, w, h);
  c.canvas.width = c.canvas.height = 0;
  const ocupa = new Float64Array(h), cores = new Uint16Array(4096);
  for (let l = 0; l < h; l++) {
    let mais = 0;
    cores.fill(0);
    for (let i = l * w * 4, fim = i + w * 4; i < fim; i += 4) {
      const vezes = ++cores[(data[i] >> 4) << 8 | (data[i + 1] >> 4) << 4 | data[i + 2] >> 4];
      if (vezes > mais) mais = vezes;
    }
    ocupa[l] = 1 - mais / w;
  }
  const sempre = Math.min(...ocupa);
  const soma = new Float64Array(h + 1);          // soma acumulada das notas, para tirar média de faixa
  ocupa.forEach((o, l) => { soma[l + 1] = soma[l] + Math.sqrt(o - sempre); });
  const media = (l, r) => { const a = Math.max(0, l - r), b = Math.min(h, l + r); return (soma[b] - soma[a]) / (b - a); };
  let melhor = limite, nota = Infinity;
  for (let corte = limite; corte >= limite - zona; corte--) {
    const l = corte - de, n = media(l, perto) + 0.5 * media(l, folga) + 0.15 * (limite - corte) / zona;
    if (n < nota) { nota = n; melhor = corte; }
  }
  return melhor;
}

async function comprimir(c) {
  const { width: largura, height: altura } = c.canvas, exata = await semPerda(c);
  const jpeg = exata.length > 300e3 && await c.canvas.convertToBlob({ type: 'image/jpeg', quality: 0.92 });
  if (jpeg && exata.length > jpeg.size * 4) return { largura, altura, dados: [new Uint8Array(await jpeg.arrayBuffer())], filtro: '/Filter /DCTDecode' };
  return { largura, altura, dados: [exata], filtro: `/Filter /FlateDecode /DecodeParms << /Predictor 15 /Colors 3 /BitsPerComponent 8 /Columns ${largura} >>` };
}

/**
 * De cada ponto fica só a diferença para o da esquerda, quase sempre zero, e o resto se compacta. O PNG do Chrome
 * não serve aqui: sem placa de vídeo ele traz a transparência junto, que o PDF não aceita. Vai aos poucos, para
 * a folha de uma captura muito larga não ocupar a memória três vezes.
 */
async function semPerda(c) {
  const { width: w, height: h } = c.canvas, { readable, writable } = new CompressionStream('deflate');
  const pronto = new Response(readable).arrayBuffer(), entrada = writable.getWriter();
  for (let y = 0; y < h; y += 256) {
    const { data } = c.getImageData(0, y, w, Math.min(256, h - y)), linhas = new Uint8Array(data.length * 3 / 4 + data.length / w / 4);
    for (let i = 0, p = 0; i < data.length;) {
      linhas[p++] = 1; // "esta linha guarda diferenças para a esquerda"
      for (let r = 0, g = 0, b = 0, fim = i + w * 4; i < fim; i += 4) {
        linhas[p++] = data[i] - r;
        linhas[p++] = data[i + 1] - g;
        linhas[p++] = data[i + 2] - b;
        [r, g, b] = [data[i], data[i + 1], data[i + 2]];
      }
    }
    await entrada.write(linhas);
  }
  await entrada.close();
  return new Uint8Array(await pronto);
}

// ---------- o arquivo ----------

const ESPECIAIS = { '€': 128, '…': 133, '‘': 145, '’': 146, '“': 147, '”': 148, '•': 149, '–': 150, '—': 151, '™': 153 };
const latino = (s) => [...s].map((c) => { const n = c.codePointAt(0); return n < 128 || (n > 159 && n < 256) ? n : ESPECIAIS[c] || 63; });
/** Texto para a folha, na codificação da fonte Helvetica que todo leitor de PDF já tem. */
const texto = (s) => '<' + latino(s).map((n) => n.toString(16).padStart(2, '0')).join('') + '>';
/** Texto para as propriedades do arquivo: aceita qualquer alfabeto. */
const unicode = (s) => '<FEFF' + Array.from({ length: s.length }, (_, i) => s.charCodeAt(i).toString(16).padStart(4, '0')).join('') + '>';
const n2 = (n) => String(Math.round(n * 100) / 100);

function escrever(folhas, { titulo, url = '', criada }) {
  const pedacos = [], posicoes = [];
  let tamanho = 0;
  const por = (x) => { const b = typeof x === 'string' ? new TextEncoder().encode(x) : x; pedacos.push(b); tamanho += b.length; };
  const objeto = (n, corpo, dados) => {
    posicoes[n] = tamanho;
    por(`${n} 0 obj\n`);
    if (dados) {
      por(`<< ${corpo} /Length ${dados.reduce((s, d) => s + d.length, 0)} >>\nstream\n`);
      dados.forEach(por);
      por('\nendstream');
    } else por(corpo);
    por('\nendobj\n');
  };

  const quando = new Date(criada), dois = (n) => String(n).padStart(2, '0');
  const dia = `${quando.getFullYear()}${dois(quando.getMonth() + 1)}${dois(quando.getDate())}${dois(quando.getHours())}${dois(quando.getMinutes())}${dois(quando.getSeconds())}`;
  let endereco = url;
  try { endereco = decodeURI(url); } catch { /* endereço com código inválido: vai como veio */ }
  if (endereco.length > 84) endereco = endereco.slice(0, 83) + '…';
  const pagina = (i) => 5 + i * 4; // cada folha usa quatro objetos: página, desenho, imagem e link

  por('%PDF-1.4\n');
  por(new Uint8Array([37, 226, 227, 207, 211, 10])); // avisa aos programas que o arquivo não é texto
  objeto(1, '<< /Type /Catalog /Pages 2 0 R /Lang (pt-BR) /ViewerPreferences << /DisplayDocTitle true >> >>');
  objeto(2, `<< /Type /Pages /Count ${folhas.length} /Kids [${folhas.map((_, i) => `${pagina(i)} 0 R`).join(' ')}] >>`);
  objeto(3, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  objeto(4, `<< /Title ${unicode(titulo || url || 'Captura')} /Creator ${unicode('Página Inteira')} /CreationDate (D:${dia}) >>`);
  folhas.forEach((f, i) => {
    const x = (A4.l - f.l) / 2, y = A4.a - MARGEM - f.a, base = MARGEM - 4;
    const direita = `${quando.toLocaleDateString('pt-BR')}   ${i + 1} de ${folhas.length}`;
    const xDireita = A4.l - MARGEM - larguraDoTexto(direita, 7.5);
    objeto(pagina(i), `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${A4.l} ${A4.a}] /Resources << /Font << /F 3 0 R >> /XObject << /I ${pagina(i) + 2} 0 R >> >> /Contents ${pagina(i) + 1} 0 R /Annots [${pagina(i) + 3} 0 R] >>`);
    objeto(pagina(i) + 1, '', [new TextEncoder().encode(
      `q ${n2(f.l)} 0 0 ${n2(f.a)} ${n2(x)} ${n2(y)} cm /I Do Q\n` +
      `0.42 0.42 0.44 rg BT /F 7.5 Tf ${MARGEM} ${base} Td ${texto(endereco)} Tj ET\n` +
      `BT /F 7.5 Tf ${n2(xDireita)} ${base} Td ${texto(direita)} Tj ET`)]);
    objeto(pagina(i) + 2, `/Type /XObject /Subtype /Image /Width ${f.largura} /Height ${f.altura} /ColorSpace /DeviceRGB /BitsPerComponent 8 ${f.filtro}`, f.dados);
    const link = /^https?:/.test(url) ? `/A << /S /URI /URI (${url.replace(/[\\()]/g, '\\$&')}) >>` : '';
    objeto(pagina(i) + 3, `<< /Type /Annot /Subtype /Link /Border [0 0 0] /Rect [${MARGEM} ${base - 3} ${n2(MARGEM + larguraDoTexto(endereco, 7.5))} ${base + 8}] ${link} >>`);
  });
  const inicio = tamanho, total = posicoes.length;
  por(`xref\n0 ${total}\n0000000000 65535 f \n` + posicoes.slice(1).map((p) => String(p).padStart(10, '0') + ' 00000 n \n').join(''));
  por(`trailer\n<< /Size ${total} /Root 1 0 R /Info 4 0 R >>\nstartxref\n${inicio}\n%%EOF\n`);
  return new Blob(pedacos, { type: 'application/pdf' });
}

let regua;
function larguraDoTexto(s, corpo) {
  regua ??= new OffscreenCanvas(1, 1).getContext('2d');
  regua.font = `${corpo * 10}px Helvetica, Arial, sans-serif`;
  return regua.measureText(s).width / 10;
}
