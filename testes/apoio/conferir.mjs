// Confere uma captura contra o que a página de teste deveria mostrar, linha por linha.
import { PAGINAS, COR } from './paginas.mjs';
import { lerColunas, analisarRegua, medirBorrao, contarMarcas, trechosDeCor } from './navegador.mjs';

/** Estado da página que a captura não pode mudar. Usa o protocolo direto: vale até em página que proíbe scripts. */
export async function estado(pagina) {
  const cdp = await pagina.context().newCDPSession(pagina);
  const { result } = await cdp.send('Runtime.evaluate', {
    returnByValue: true,
    expression: `({ x: Math.round(scrollX), y: Math.round(scrollY), sujeira: /data-pi|--pi-/.test(document.documentElement.outerHTML) || [...document.querySelectorAll('body *')].some((n) => n.shadowRoot && /data-pi/.test(n.shadowRoot.innerHTML)),
      caixas: [...document.querySelectorAll('body *')].filter((n) => n.scrollTop).map((n) => ({ caixa: n.tagName, topo: Math.round(n.scrollTop), resto: Math.round(n.scrollHeight - n.scrollTop), falta: Math.round(n.scrollHeight - n.scrollTop - n.clientHeight) })) })`
  });
  await cdp.detach();
  return result.value;
}

/**
 * A página voltou ao que era? Em conversa que ganhou mensagens antigas em cima, vale a distância até o fim do
 * conteúdo, ou continuar no fim. A barra amarela do Chrome, de uns 52 px, abre e fecha devagar e encolhe a caixa:
 * dentro dessa altura, a conversa encosta de novo no fim assim que a barra some.
 */
export function mesmoEstado(a, b) {
  const perto = (m, n) => Math.abs(m - n) < 2;
  return a.x === b.x && a.y === b.y && a.sujeira === b.sujeira && a.caixas.length === b.caixas.length && a.caixas.every((c, i) => {
    const d = b.caixas[i];
    return c.caixa === d.caixa && (perto(c.topo, d.topo) || perto(c.resto, d.resto) || (c.falta < 56 && d.falta < 56));
  });
}

/**
 * Devolve a lista de defeitos da imagem (vazia quando está perfeita).
 * `falta`: altura da janela menos a da página, já de volta ao normal. Serve para saber que altura a janela tinha na
 * hora da foto (a barra amarela do Chrome a encolhe) nas páginas que abrem com uma capa do tamanho dela.
 */
export async function defeitosDaImagem(viewer, nome, dpr = 1, falta = 0) {
  const p = { ...PAGINAS[nome.split('?')[0]] };
  const defeitos = [];
  const px = (v) => Math.round(v * dpr);
  const x0 = px(p.x || 0);
  // colunas lidas: código da régua, listra da régua, e as faixas onde ficam as marcas coloridas
  const lido = await lerColunas(viewer, [x0 + px(20), x0 + px(44), -px(12), -px(27), p.x ? px(4) : -2, -px(70), -px(72) - 15, -px(200)]);
  if (p.antes === 'tela') p.antes = lido.partes.reduce((s, [, h]) => s + h, 0) / dpr + falta;
  // Antes da régua pode haver cabeçalho ou vídeo, e uma cor deles pode imitar o código dela.
  const antes = px(p.antes || 0) * 4, [codigo, listra] = lido.colunas.map((c) => c.slice(antes)), resto = lido.colunas.slice(2);
  if (p.blocos || p.infinita) {
    const regua = analisarRegua(codigo, p.infinita ? null : p.blocos, { escala: dpr });
    defeitos.push(...regua.defeitos);
    if (!regua.lidas) defeitos.push('a régua não apareceu');
    else if (regua.primeira > 2) defeitos.push(`a régua começou ${regua.primeira} px abaixo do lugar`);
    const borrao = medirBorrao(listra, codigo);
    if (borrao > 0.002) defeitos.push(`borrado em ${(borrao * 100).toFixed(1)}% das linhas`);
  }
  for (const [marca, vezes] of Object.entries(p.marcas || {})) {
    const achou = Math.max(...resto.map((c) => contarMarcas(c, COR[marca]).trechos));
    if (![vezes].flat().includes(achou)) defeitos.push(`marca ${marca}: apareceu ${achou}x, esperado ${[vezes].flat().join(' ou ')}`);
  }
  if (p.faixas) {
    // Faixa que muda de cor o tempo todo: cortada pela emenda, ela sairia com duas cores.
    const alturas = trechosDeCor(resto[5]).map((n) => Math.round(n / dpr)).filter((n) => n > 4);
    const certas = alturas.filter((h) => Math.abs(h - p.faixas.altura) <= 1).length;
    if (certas !== p.faixas.quantas || alturas.length !== p.faixas.quantas) defeitos.push(`faixas inteiras: ${certas} de ${p.faixas.quantas} (alturas: ${alturas.join(', ')})`);
  }
  if (p.fundo) {
    const parte = contarMarcas(resto[3], p.fundo).linhas / (resto[3].length / 4);
    if (parte < 0.98) defeitos.push(`o fundo fixo só cobre ${Math.round(parte * 100)}% da altura`);
  }
  if (p.liso || p.padrao) {
    // Fundo atrás do conteúdo, longe do cabeçalho e do rodapé. Em degradê, a cor muda quase nada de uma linha
    // para a outra; em desenho que se repete, cada linha é igual à de um período depois. O resto é emenda à mostra.
    const c = resto[5], passo = p.padrao ? px(p.padrao) : 1, fim = c.length / 4 - px(80) - passo, saltos = [];
    for (let y = px((p.antes || 0) + 20); y < fim; y++) {
      const d = Math.max(...[0, 1, 2].map((i) => Math.abs(c[y * 4 + i] - c[(y + passo) * 4 + i])));
      if (d > (p.liso || 40) && (!saltos.length || y - saltos.at(-1) > passo + 2)) saltos.push(y);
    }
    if (saltos.length) defeitos.push(`o fundo tem ${saltos.length} degrau(s): ${saltos.slice(0, 8).join(', ')}`);
  }
  if (p.largura) {
    const largura = lido.partes[0][0];
    if (Math.abs(largura - px(p.largura)) > 1) defeitos.push(`largura ${largura}, esperado ${px(p.largura)}`);
  }
  return { defeitos, ...lido };
}

/** Captura uma página de teste e devolve tudo que saiu errado. */
export async function capturarEConferir(nav, base, nome, { zoom = 1, escala = 1, limite = 45000 } = {}) {
  const pagina = await nav.pagina(`${base}/${nome}`, { zoom: zoom === 1 ? undefined : zoom });
  const antes = await estado(pagina);
  const r = await nav.capturar(pagina, { limite });
  if (r.erro) return { pagina, ...r, defeitos: [`erro: ${r.erro}`] };
  const falta = PAGINAS[nome.split('?')[0]].antes === 'tela' ? await pagina.evaluate(() => innerHeight - document.documentElement.scrollHeight) : 0;
  const { defeitos, avisos, partes, info } = await defeitosDaImagem(r.viewer, nome, escala * zoom, falta);
  const depois = await estado(pagina);
  if (!mesmoEstado(antes, depois)) defeitos.push(`a página não voltou ao que era: ${JSON.stringify(antes)} virou ${JSON.stringify(depois)}`);
  return { pagina, ...r, defeitos, avisos, partes, info };
}
