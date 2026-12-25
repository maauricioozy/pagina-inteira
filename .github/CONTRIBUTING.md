# Como contribuir

Toda ajuda vale: contar o que não funcionou, sugerir uma ideia, corrigir um texto ou escrever código.

## Contar um problema ou dar uma ideia

Abra uma [issue](https://github.com/maauricioozy/pagina-inteira/issues/new/choose) e escolha o formulário. Escreva com as suas palavras. O relato mais útil é o de uma página que saiu errada, com o endereço dela, se for pública. Um print ajuda, desde que você cubra nomes e dados pessoais. Falha de segurança tem um caminho próprio, em [SECURITY.md](SECURITY.md).

## Mudar o código

1. Faça um fork e crie um ramo.
2. Carregue a pasta `extensao` no Chrome, como explica o [README](../README.md#instalar). Depois de cada mudança, clique no botão de recarregar do cartão dela, em `chrome://extensions`.
3. Rode os testes, com o Node 20.11 ou mais novo. São 197, em um navegador separado do seu e sem abrir janela. No computador do autor, levam uns 5 minutos:

   ```powershell
   cd testes
   npm install
   npm run preparar
   npm test
   ```

   Para testar uma página só, use o nome dela: `node --test --test-name-pattern="^conversa:" paginas.test.mjs`.

4. Abra o pull request contando o que muda para quem usa.

Para a Página Inteira continuar simples e confiável:

- **Sem biblioteca e sem etapa de build.** O que está em `extensao` é o que roda no Chrome.
- **Página que saiu errada vira página de teste.** Ela entra em `testes/apoio/paginas.mjs`, com a mesma estrutura do site e conteúdo inventado. O teste precisa falhar antes da correção e passar depois.
- **Nenhuma permissão a mais.** Um teste confere a lista. Se não houver outro jeito, explique o motivo e atualize a tabela dos dois README.
- **Nada sai do computador.** O `manifest.json` proíbe a extensão de conversar com a internet, e outro teste confere.
- **Mudou algo em `extensao`? Suba a versão** em `manifest.json`, em `versao.js` e no nome do arquivo `inicio-2-0-7.js`, que o `manifest.json` cita. É pelo número que ela percebe que os arquivos foram trocados, e é pelo nome novo que o Chrome larga o código antigo ao abrir. Um teste confere os três.
- **As cores ficam no começo de `extensao/tela.css`,** no claro e no escuro. Use as variáveis de lá.

Ao participar, você concorda com o [código de conduta](CODE_OF_CONDUCT.md).
