// A tela de resultado: mostra a imagem e salva em PNG, em PDF ou na área de transferência.

import { ler } from './banco.js';
import { montarPdf } from './pdf.js';
import { atualizada } from './versao.js';

const $ = (id) => document.getElementById(id);
const id = new URLSearchParams(location.search).get('id');
const imagens = [];
let captura, larguraReal;

// ---------- a captura chega ----------

const recente = Date.now() - Number(id) < 15 * 60000;

/** Esta tela abre antes de a imagem ficar pronta. O service worker avisa quando termina de gravar. */
async function buscar() {
  let acordar = () => {};
  chrome.runtime.onMessage.addListener((m) => { if (m.tipo === 'pronta' && m.id === id) acordar(); });
  const prazo = Date.now() + (recente ? 60000 : 0);
  for (;;) {
    const achada = id && await ler(id);
    if (achada || Date.now() >= prazo) return achada;
    await new Promise((ok) => { acordar = ok; setTimeout(ok, 400); });
  }
}

const numero = (n, casas = 0) => n.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas });

function mostrar() {
  const { titulo, url, partes, largura, altura, avisos, ms } = captura;
  // Um pixel da imagem ocupa um pixel da tela, então a letra aparece tão nítida quanto na página.
  larguraReal = largura / devicePixelRatio;
  const bytes = partes.reduce((s, p) => s + p.blob.size, 0);
  document.title = `${titulo || 'Captura'} · Página Inteira`;
  $('titulo').textContent = titulo || 'Página sem título';
  if (url) $('url').textContent = $('url').href = url;
  $('info').textContent = [
    `${numero(largura)} × ${numero(altura)} pixels`,
    ...(partes.length > 1 ? [`${partes.length} imagens`] : []),
    `${numero(bytes / 1048576, 1)} MB`, `pronta em ${numero(ms / 1000, 1)} s`
  ].join(' · ');
  $('info').title = JSON.stringify({ modo: captura.modo, motor: captura.motor, telas: captura.telas, tempos: captura.tempos });

  for (const aviso of avisos) {
    const p = document.createElement('p');
    p.className = 'aviso';
    p.textContent = aviso;
    $('avisos').append(p);
  }

  partes.forEach((p, i) => {
    if (partes.length > 1) $('partes').append(divisa(i));
    const img = new Image();
    img.alt = partes.length > 1 ? `Parte ${i + 1} da captura` : 'Captura da página';
    img.decoding = 'async';
    img.style.width = larguraReal + 'px';
    img.style.aspectRatio = `${p.largura} / ${p.altura}`;
    img.src = URL.createObjectURL(p.blob);
    img.onclick = ampliar;
    imagens.push(img);
    $('partes').append(img);
  });

  if (partes.length > 1) $('baixar').textContent = `Baixar ${partes.length} imagens`;
  $('direto').hidden = captura.modo !== 'rolando' || !captura.tabId;
  $('carregando').remove();
  $('sobre').hidden = false;
  medirLargura();
  addEventListener('resize', medirLargura);
  for (const b of ['baixar', 'copiar', 'pdf']) $(b).disabled = false;
}

function divisa(i) {
  const d = document.createElement('div');
  d.className = 'divisa';
  d.append(`Parte ${i + 1} de ${captura.partes.length}`);
  for (const [texto, fazer] of [['Baixar', () => baixarPartes([i])], ['Copiar', () => copiar(i)]]) {
    const b = document.createElement('button');
    b.className = 'discreto';
    b.textContent = texto;
    b.onclick = fazer;
    d.append(b);
  }
  return d;
}

function medirLargura() {
  const janela = document.documentElement.clientWidth;
  document.body.style.setProperty('--janela', janela + 'px');
  if (!document.body.classList.toggle('grande', larguraReal > janela + 1)) document.body.classList.remove('real');
}

/** Imagem mais larga que a janela: o clique mostra em tamanho real, no ponto clicado. */
function ampliar(e) {
  if (!document.body.classList.contains('grande')) return;
  const r = this.getBoundingClientRect(), fx = (e.clientX - r.left) / r.width, fy = (e.clientY - r.top) / r.height;
  document.body.classList.toggle('real');
  const n = this.getBoundingClientRect();
  scrollBy(n.left + n.width * fx - e.clientX, n.top + n.height * fy - e.clientY);
}

// ---------- salvar ----------

/** Mesmo padrão de sempre: Downloads\Página Inteira\exemplo.com_2026-12-31_235959.png */
function nomeDoArquivo(resto) {
  const d = new Date(captura.criada), dois = (n) => String(n).padStart(2, '0');
  let casa = '';
  try { casa = new URL(captura.url).hostname.replace(/^www\./, ''); } catch { /* página sem endereço */ }
  casa = (casa || captura.titulo || 'pagina').replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_').replace(/^[.\s]+|[.\s]+$/g, '').slice(0, 80) || 'pagina';
  return `Página Inteira/${casa}_${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}_${dois(d.getHours())}${dois(d.getMinutes())}${dois(d.getSeconds())}${resto}`;
}

/** Só termina quando o arquivo está mesmo no disco. */
async function salvar(blob, nome) {
  const url = URL.createObjectURL(blob);
  try {
    const baixa = await chrome.downloads.download({ url, filename: nome, saveAs: false });
    await new Promise((ok, erro) => {
      const ver = (estado, motivo) => {
        if (estado === 'complete') ok();
        else if (estado === 'interrupted') erro(new Error(motivo));
        else return;
        chrome.downloads.onChanged.removeListener(ouvir);
      };
      const ouvir = (m) => { if (m.id === baixa && m.state) ver(m.state.current, m.error?.current); };
      chrome.downloads.onChanged.addListener(ouvir);
      chrome.downloads.search({ id: baixa }).then(([d]) => ver(d?.state, d?.error));
    });
    return baixa;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function explicarErro(e) {
  if (/USER_CANCELED/.test(e.message)) return 'Você cancelou o download.';
  if (/NO_SPACE/.test(e.message)) return 'Não coube no disco. Libere espaço e tente de novo.';
  if (/ACCESS_DENIED|BLOCKED|SECURITY/.test(e.message)) return 'O Windows ou o antivírus não deixou salvar na pasta de downloads.';
  return `O Chrome não conseguiu salvar o arquivo (${e.message}).`;
}

/** Trava o botão enquanto trabalha, para um clique repetido não salvar duas vezes. */
async function ocupado(botao, fazer) {
  const texto = botao.textContent;
  botao.disabled = true;
  try {
    await fazer((t) => { botao.textContent = t; });
  } finally {
    botao.textContent = texto;
    botao.disabled = false;
  }
}

const baixarPartes = (quais) => ocupado($('baixar'), async (contar) => {
  const { partes } = captura;
  let ultima;
  try {
    for (const [n, i] of quais.entries()) {
      if (quais.length > 1) contar(`Salvando ${n + 1} de ${quais.length}`);
      ultima = await salvar(partes[i].blob, nomeDoArquivo(partes.length > 1 ? `_parte${i + 1}de${partes.length}.png` : '.png'));
    }
    avisar(`${quais.length > 1 ? `${quais.length} imagens salvas` : 'Imagem salva'} em Downloads, pasta Página Inteira`, ultima);
  } catch (e) {
    avisar(explicarErro(e));
  }
});

const baixarPdf = () => ocupado($('pdf'), async (contar) => {
  try {
    contar('Montando PDF');
    const pdf = await montarPdf(captura, (feitas, total) => contar(`Página ${feitas} de ${total}`));
    avisar('PDF salvo em Downloads, pasta Página Inteira', await salvar(pdf, nomeDoArquivo('.pdf')));
  } catch (e) {
    console.error(e);
    avisar(/^[A-Z_]+$/.test(e.message) ? explicarErro(e) : `Não consegui montar o PDF (${e.message}).`);
  }
});

/** A parte que ocupa mais espaço na tela agora. */
function aVista() {
  const area = imagens.map((i) => { const r = i.getBoundingClientRect(); return Math.min(innerHeight, r.bottom) - Math.max(0, r.top); });
  return area.indexOf(Math.max(...area));
}

const copiar = (i = aVista()) => ocupado($('copiar'), async (contar) => {
  const { partes } = captura;
  contar('Copiando');
  try {
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': partes[i].blob })]);
    avisar(partes.length > 1 ? `Parte ${i + 1} de ${partes.length} copiada` : 'Imagem copiada. É só colar.');
  } catch {
    avisar('O Chrome não deixou copiar. Clique na imagem com o botão direito e escolha “Copiar imagem”.');
  }
});

let some;
function avisar(texto, arquivo) {
  $('toast').firstElementChild.textContent = texto;
  $('pasta').hidden = arquivo == null;
  $('pasta').onclick = () => chrome.downloads.show(arquivo);
  $('toast').hidden = false;
  clearTimeout(some);
  some = setTimeout(() => { $('toast').hidden = true; }, 6000);
}

// ---------- botões e atalhos ----------

$('baixar').onclick = () => baixarPartes(captura.partes.map((_, i) => i));
$('copiar').onclick = () => copiar();
$('pdf').onclick = baixarPdf;
$('direto').onclick = async () => {
  const r = await chrome.runtime.sendMessage({ tipo: 'refazer', tabId: captura.tabId, semRolar: true }).catch(() => null);
  if (!r?.ok) avisar('A página original foi fechada ou mudou de endereço. Volte a ela e clique no ícone da extensão.');
};
addEventListener('keydown', (e) => {
  if (!captura?.partes || !(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey) return;
  const tecla = e.key.toLowerCase();
  if (tecla === 's') { e.preventDefault(); $('baixar').click(); }
  if (tecla === 'c' && !String(getSelection())) { e.preventDefault(); copiar(); }
});

function parar(texto) {
  $('carregando').className = 'erro';
  $('carregando').textContent = texto;
}

if (atualizada()) parar('A Página Inteira foi atualizada. Volte à página que você quer capturar e clique no ícone da extensão.');
else {
  captura = await buscar();
  if (captura?.partes) mostrar();
  else if (captura) parar(captura.erro);
  else if (recente) parar('A captura não terminou. Volte à página e clique no ícone da extensão para tentar de novo.');
  else parar('Esta captura não está mais guardada. A extensão mantém só as cinco mais recentes, por até uma semana.');
}
