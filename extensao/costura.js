// Emenda as fotos em imagens prontas. Tudo em pixels reais da tela: nada é esticado, então a letra sai
// tão nítida quanto na página. Só a parte atual fica na memória; as anteriores já viraram arquivo.

import { SemMemoria, dormir } from './motores.js';

const ALTURA_PARTE = 16000;   // acima disso muitos programas não abrem a imagem
const AREA_PARTE = 40e6;      // em pixels: cada parte ocupa no máximo 160 MB enquanto é montada

/**
 * Uma tela opaca, já pintada de `cor`. Quando falta memória, o Chrome entrega uma tela surda: ela aceita os
 * desenhos, não guarda nada e não avisa. Como na tela opaca todo ponto é opaco, basta ler um de volta.
 */
export function telaNova(largura, altura, cor, leitura) {
  const c = new OffscreenCanvas(largura, altura).getContext('2d', { alpha: false, willReadFrequently: leitura });
  if (!c) return null;
  c.fillStyle = cor;
  c.fillRect(0, 0, largura, altura);
  return c.getImageData(0, 0, 1, 1).data[3] ? c : null;
}

export class Costura {
  partes = [];                // { blob, largura, altura }
  pronto = 0;                 // linhas que já viraram arquivo e não mudam mais
  #largura;
  #altura;                    // altura de cada parte
  #fundo;
  #telas = new Map();         // parte -> tela ainda aberta
  #previsao;
  #gravando = [];

  constructor({ largura, fundo, previsao }) {
    this.#largura = largura;
    this.#altura = Math.min(ALTURA_PARTE, Math.floor(AREA_PARTE / largura));
    this.#fundo = fundo;
    this.#previsao = previsao;
  }

  get largura() { return this.#largura; }

  /** Se faltar memória, a parte anterior, que já está completa, vira arquivo antes da hora e devolve a dela. */
  async #nova(altura, k) {
    for (let vez = 0; vez < 5; vez++) {
      const c = telaNova(this.#largura, altura, this.#fundo, true);
      if (c) return c;
      await this.concluirAte(k * this.#altura);
      await Promise.all(this.#gravando);
      await dormir(200 * vez);
    }
    throw new SemMemoria();
  }

  /** Abre a parte com a altura prevista e aumenta se a página crescer. */
  async #tela(k, ate) {
    let c = this.#telas.get(k);
    if (c && c.canvas.height >= ate) return c;
    const prevista = Math.min(this.#altura, Math.max(1, Math.ceil(this.#previsao - k * this.#altura)));
    const altura = c ? Math.min(this.#altura, Math.max(ate, c.canvas.height * 2)) : Math.max(ate, prevista);
    const nova = await this.#nova(altura, k);
    if (c) {
      nova.drawImage(c.canvas, 0, 0);
      c.canvas.width = c.canvas.height = 0;
    }
    this.#telas.set(k, nova);
    return nova;
  }

  /** Copia um retângulo da foto para a linha `y` da imagem final. `estica` repete uma linha só. */
  async desenhar(foto, sx, sy, w, h, x, y, estica = false) {
    if (w <= 0) return;
    while (h > 0) {
      const k = Math.floor(y / this.#altura), dy = y - k * this.#altura;
      const cabe = Math.min(h, this.#altura - dy);
      const c = await this.#tela(k, dy + cabe);
      c.imageSmoothingEnabled = false;
      c.drawImage(foto, sx, sy, w, estica ? 1 : cabe, x, dy, w, cabe);
      y += cabe;
      h -= cabe;
      if (!estica) sy += cabe;
    }
  }

  /** As linhas antes de `y` não mudam mais: as partes completas viram arquivo e saem da memória. */
  async concluirAte(y) {
    for (const k of [...this.#telas.keys()].sort((a, b) => a - b)) {
      if ((k + 1) * this.#altura > y) break;
      this.pronto = (k + 1) * this.#altura;
      await this.#gravar(k, this.#altura);
    }
  }

  async #gravar(k, altura) {
    let c = this.#telas.get(k);
    this.#telas.delete(k);
    if (c.canvas.height !== altura) {
      const exata = await this.#nova(altura, k);
      exata.drawImage(c.canvas, 0, 0);
      c.canvas.width = c.canvas.height = 0;
      c = exata;
    }
    const { canvas } = c;
    const tarefa = emArquivo(canvas).then((blob) => {
      this.partes[k] = { blob, largura: this.#largura, altura };
      canvas.width = canvas.height = 0;
    });
    tarefa.catch(() => {}); // quem espera pela parte recebe o erro
    this.#gravando.push(tarefa);
    // Uma parte grava enquanto a próxima é montada; duas ao mesmo tempo já pesam na memória.
    if (this.#gravando.length > 1) await this.#gravando.shift();
  }

  /**
   * Já existe letra ou figura neste pedaço da imagem? Fundo liso e moldura de "carregando" quase não
   * trocam de cor ao longo da linha. Parte que já virou arquivo responde que não: na dúvida, vale refazer.
   */
  temConteudo(x, y, w, h) {
    const k = Math.floor(y / this.#altura), c = this.#telas.get(k);
    x = Math.max(0, x);
    y -= k * this.#altura;
    w = Math.min(w, this.#largura - x);
    h = Math.min(h, (c?.canvas.height ?? 0) - y);
    if (w < 1 || h < 1) return false;
    const { data } = c.getImageData(x, y, w, h);
    let linhas = 0;
    for (let l = 0; l < h; l++) if (trocasNaLinha(data, w, l, 60, 8) > 7) linhas++;
    return linhas > h * 0.15;
  }

  /** Devolve as partes em ordem. Se faltar memória aqui, devolve as que já tinham virado arquivo. */
  async terminar(altura) {
    try {
      for (const k of [...this.#telas.keys()].sort((a, b) => a - b)) {
        const h = Math.min(this.#altura, altura - k * this.#altura);
        if (h > 0) await this.#gravar(k, h);
        else this.#telas.delete(k);
      }
      await Promise.all(this.#gravando);
      return this.partes;
    } catch (e) {
      await Promise.allSettled(this.#gravando);
      const falta = [...this.partes, null].findIndex((p) => !p);
      if (!falta) throw e;
      return this.partes.slice(0, falta);
    }
  }

  descartar() {
    for (const c of this.#telas.values()) c.canvas.width = c.canvas.height = 0;
    this.#telas.clear();
  }
}

async function emArquivo(canvas) {
  for (let vez = 1; vez < 6; vez++) {
    try { return await canvas.convertToBlob({ type: 'image/png' }); } catch { await dormir(200 * vez); }
  }
  throw new SemMemoria();
}

/** Compara a mesma faixa da página em duas fotos: quantos pontos são diferentes em cada linha. */
export function diferencas(a, ax, ay, b, bx, by, w, h) {
  const c = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true });
  c.drawImage(a, ax, ay, w, h, 0, 0, w, h);
  c.globalCompositeOperation = 'difference';
  c.drawImage(b, bx, by, w, h, 0, 0, w, h);
  const { data } = c.getImageData(0, 0, w, h), linhas = new Uint32Array(h);
  for (let l = 0; l < h; l++) {
    for (let i = l * w * 4, fim = i + w * 4; i < fim; i += 4) if (data[i] + data[i + 1] + data[i + 2] > 60) linhas[l]++;
  }
  return linhas;
}

/**
 * Onde emendar: a linha mais próxima de `perto` com `folga` linhas iguais nas duas fotos dos dois lados.
 * Quando não há nenhuma, `certa` é false e a linha é a de menor diferença em volta.
 */
export function escolherEmenda(linhas, perto, folga) {
  let melhor = perto, menos = Infinity;
  for (let d = 0; d < linhas.length; d++) {
    for (const l of [perto + d, perto - d]) {
      if (l < folga || l > linhas.length - folga) continue;
      let soma = 0;
      for (let k = l - folga; k < l + folga; k++) if (linhas[k] > 2) soma += linhas[k];
      if (!soma) return { linha: l, certa: true };
      if (soma < menos) { menos = soma; melhor = l; }
    }
  }
  return { linha: melhor, certa: false };
}

/** Quantas vezes a cor muda de um ponto para o vizinho nesta linha. Para de contar quando chega a `basta`. */
function trocasNaLinha(data, w, linha, forte, basta) {
  let trocas = 0;
  for (let i = linha * w * 4 + 4, fim = (linha + 1) * w * 4; i < fim && trocas < basta; i += 4) {
    if (Math.abs(data[i] - data[i - 4]) + Math.abs(data[i + 1] - data[i - 3]) + Math.abs(data[i + 2] - data[i - 2]) > forte) trocas++;
  }
  return trocas;
}

/** A linha mais lisa de um trecho da foto: serve para continuar uma coluna lateral sem repetir texto. */
export function linhaLisa(foto, x, y, w, h) {
  if (w <= 0 || h <= 0) return y;
  const c = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true });
  c.drawImage(foto, x, y, w, h, 0, 0, w, h);
  const { data } = c.getImageData(0, 0, w, h);
  let melhor = h - 1, menos = Infinity;
  for (let l = h - 1; l >= 0; l--) {
    const trocas = trocasNaLinha(data, w, l, 24, menos);
    if (trocas < menos) {
      menos = trocas;
      melhor = l;
      if (!trocas) break;
    }
  }
  return y + melhor;
}
