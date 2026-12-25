# Histórico de mudanças

## 2.0.7 (25/12/2026)

- Quem trocava os arquivos por uma versão nova e fechava o Chrome sem recarregar a extensão continuava com o código antigo, às vezes com o ícone sem responder ao clique. Agora o Chrome já abre na versão nova, e as telas de resultado continuam abertas.

## 2.0.6 (25/12/2026)

- Página com vídeo, mapa ou anúncio de outro site ficava muito lenta se você trocasse de aba durante a captura. Em portal de notícia, levava de 40 segundos a um minuto. Agora leva cerca de 20 segundos.
- Se a página trava de vez no meio da captura, agora aparece um aviso. Antes, a extensão ficava calada, e as capturas das outras abas esperavam sem fim.

## 2.0.5 (24/12/2026)

- Vídeo, mapa ou anúncio de outro site, dentro da página, podia sair em branco. Agora a captura espera ele aparecer.
- Em computador ocupado, trocar de aba durante o aviso de versão nova podia deixar a extensão sem recomeçar. Agora ela recomeça sozinha.

## 2.0.4 (24/12/2026)

- Trocar de aba logo depois do clique não perde mais a captura nem tenta a aba errada.
- Trocar de aba no meio de uma página longa não deixa mais a captura parada.
- O atalho agora é `Alt+Shift+F`. O anterior, `Alt+Shift+P`, é do próprio Chrome e não funcionava para quem acabava de instalar.
- Em página protegida ou PDF, que só podem ser fotografados com a aba à frente, sair antes da hora mostra um aviso, e não a foto de outra aba.
- Mapa, vídeo ou anúncio que a página só mostra depois de carregado não sai mais em branco em computador lento.
- Depois de trocar os arquivos por uma versão nova, a extensão recomeça mesmo se o aviso for fechado antes da hora.

## 2.0.3 (24/12/2026)

- A barra fixa do alto não some mais em site que abre com ela atrás da foto de capa e só depois a traz para a frente.
- Bloco que entra em cena com animação sai inteiro. Antes, podia sair transparente, sem aviso.

## 2.0.2 (24/12/2026)

Primeira versão pública. As anteriores foram de uso próprio.

- Captura a página do começo ao fim com um clique. Cabeçalho, menu e botão que acompanham a rolagem saem uma vez só.
- Funciona em aplicativo que rola por dentro, em conversa que busca mensagens antigas e em página mais larga que a janela.
- Espera as imagens e as linhas de lista que demoram a chegar, e refaz a tela que mudou durante a captura.
- Continua se você trocar de aba ou cobrir o Chrome. Com a janela minimizada, espera você abrir de novo.
- Letra nítida com zoom no navegador e com o Windows de 100% a 200%.
- Janelinha com o andamento, **Parar aqui** e **Cancelar**, que devolve a página ao que era.
- Resultado em outra aba, para copiar, baixar em PNG ou gerar PDF em A4, com o corte no espaço entre as linhas.
- Avisa quando algo ficou de fora, e só diz que salvou depois de o arquivo chegar ao disco.
- Nada sai do computador: a extensão é proibida de conversar com a internet.
