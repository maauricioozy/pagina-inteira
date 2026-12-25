// A janelinha: conta o que está acontecendo na aba do endereço dela. Fechar não interrompe nada, porque
// quem começa e faz a captura é o service worker.

import { atualizada } from './versao.js';

const $ = (id) => document.getElementById(id);

const RECADOS = {
  fila: ['Esperando a captura anterior', 'Esta começa assim que a outra terminar.'],
  filaParada: ['Esperando a captura anterior', 'Ela está em pausa porque a janela dela foi minimizada. Abra aquela janela para ela terminar.'],
  preparando: ['Preparando a página', 'Pode fechar esta janelinha ou trocar de aba: a captura continua.'],
  capturando: ['Capturando a página', 'O aviso de depuração no alto do Chrome é normal e some no fim.'],
  esperando: ['Esperando a página carregar', 'Ainda há imagens ou conteúdo chegando.'],
  conversa: ['Subindo até o começo da conversa', 'As mensagens antigas chegam aos poucos. “Parar aqui” captura as que já carregaram.'],
  pausado: ['Captura em pausa', 'Volte para a aba da página. Deste jeito o Chrome só fotografa a aba que está à frente.'],
  minimizada: ['Captura em pausa', 'A janela da página foi minimizada. Abra a janela para a captura continuar.'],
  montando: ['Montando a imagem', 'A página já voltou ao normal.'],
  pronto: ['Pronto', '']
};

function mostrar(e) {
  const erro = e.fase === 'erro';
  const [titulo, nota] = erro ? [e.motivo === 'cancelada' ? 'Captura cancelada' : 'Não deu certo', e.mensagem] : RECADOS[e.fase];
  $('status').textContent = titulo;
  $('nota').textContent = nota;
  $('nota').className = erro ? 'erro' : '';
  document.body.dataset.telas = e.telas || 0;

  if (e.fase === 'capturando') {
    const parte = Math.min(0.99, e.feito / e.total);
    $('barra').dataset.parte = '';
    $('barra').style.setProperty('--parte', parte);
    $('barra').setAttribute('aria-valuenow', Math.round(parte * 100));
    $('quanto').textContent = Math.round(parte * 100) + '%';
  } else if (e.fase !== 'esperando') {
    delete $('barra').dataset.parte;
    $('barra').removeAttribute('aria-valuenow');
    $('quanto').textContent = '';
  }
  $('barra').hidden = erro;
  $('parar').hidden = !['capturando', 'esperando', 'conversa', 'pausado', 'minimizada'].includes(e.fase);
  $('cancelar').hidden = erro || e.fase === 'montando' || e.fase === 'pronto';
  $('tentar').hidden = !erro || e.motivo === 'carregando'; // aí só um clique novo no ícone dá acesso à página
  $('tentar').textContent = e.motivo === 'cancelada' ? 'Capturar de novo' : 'Tentar de novo';
  if (e.fase === 'pronto') window.close();
}

if (atualizada()) {
  $('status').textContent = 'A Página Inteira foi atualizada';
  $('nota').textContent = 'Ela vai recomeçar na versão nova. Clique no ícone outra vez.';
  $('cancelar').hidden = true;
  const recomecar = () => chrome.runtime.reload();
  setTimeout(recomecar, 1600);
  // Quem clica de novo ou troca de aba antes disso fecha a janelinha. No "pagehide" já seria tarde: o pedido se perde.
  document.addEventListener('visibilitychange', () => { if (document.hidden) recomecar(); });
} else {
  const porta = chrome.runtime.connect({ name: 'janelinha' });
  porta.onMessage.addListener(mostrar);
  $('cancelar').onclick = () => { $('cancelar').disabled = true; porta.postMessage({ tipo: 'cancelar' }); };
  $('parar').onclick = () => { $('parar').disabled = true; porta.postMessage({ tipo: 'parar' }); };
  $('tentar').onclick = () => {
    $('cancelar').disabled = $('parar').disabled = false;
    porta.postMessage({ tipo: 'comecar' });
  };
  porta.postMessage({ tipo: 'abrir', tabId: Number(new URLSearchParams(location.search).get('aba')) });
}
