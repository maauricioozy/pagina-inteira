# Licenças de terceiros

**A extensão não leva nada de terceiros.** Tudo o que está em `extensao/` foi escrito para este projeto, inclusive os ícones, e usa só o que já vem no Chrome. As letras são as do próprio computador, sem fonte embutida.

## Usado só por quem roda os testes

Nada disto está no repositório nem vai no ZIP. O `npm install` baixa o Playwright, e o `npm run preparar` baixa o navegador e as duas ferramentas que vêm com ele.

| Item | Para que serve | Autoria | Licença |
|---|---|---|---|
| [Playwright](https://github.com/microsoft/playwright) 1.66.1, com o `playwright-core` | Abrir e conduzir o navegador de teste | Microsoft Corporation, com partes do projeto Puppeteer | [Apache 2.0](https://github.com/microsoft/playwright/blob/main/LICENSE) |
| [Chrome for Testing](https://github.com/GoogleChromeLabs/chrome-for-testing) | O navegador em que os testes rodam | Google e autores do Chromium | [Licenças do Chromium](https://source.chromium.org/chromium/chromium/src/+/main:LICENSE), abertas em `chrome://credits` |
| [FFmpeg](https://ffmpeg.org) | Vem com o Playwright, para gravar vídeo. Os testes não usam | Colaboradores do FFmpeg | LGPL 2.1, com o texto na pasta baixada |
| winldd | Vem com o Playwright, para conferir peças do Windows | Equipe do Playwright | O pacote baixado não traz arquivo de licença |
| [Node.js](https://github.com/nodejs/node) 20.11 ou mais novo | Rodar os testes. Você instala à parte | OpenJS Foundation e colaboradores | [MIT](https://github.com/nodejs/node/blob/main/LICENSE) |

As páginas de teste, o vídeo `testes/apoio/cores.webm` e as duas páginas da demonstração foram feitos para este projeto.

## Nas imagens desta página

As fotos e o GIF mostram a janela do navegador de teste e a letra Segoe UI, do Windows. São capturas de tela: nenhum arquivo de fonte acompanha o projeto. Chrome é marca do Google, e este projeto não tem ligação com ele.
