<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/capa-escuro.png">
    <img src="docs/capa-claro.png" alt="Página Inteira. A página toda em uma imagem só.">
  </picture>
</p>

Extensão do Chrome que captura a página toda, do começo ao fim, em uma imagem ou em PDF. É para quem precisa guardar ou mostrar uma página inteira sem juntar vários prints na mão.

<p>
  <a href="LICENSE"><img src="https://img.shields.io/badge/licen%C3%A7a-MIT-0f7b6c?style=flat-square" alt="Licença MIT"></a>
  <img src="https://img.shields.io/badge/Chrome%20141%20ou%20mais%20novo-141416?style=flat-square" alt="Chrome 141 ou mais novo">
  <a href="https://github.com/maauricioozy/pagina-inteira/releases/latest"><img src="https://img.shields.io/github/v/release/maauricioozy/pagina-inteira?style=flat-square&label=vers%C3%A3o&color=0f7b6c" alt="Versão mais recente"></a>
  <a href="https://github.com/maauricioozy/pagina-inteira/actions/workflows/testes.yml"><img src="https://img.shields.io/github/actions/workflow/status/maauricioozy/pagina-inteira/testes.yml?branch=main&style=flat-square&label=testes&color=0f7b6c" alt="Situação dos testes"></a>
</p>

**[Baixar](https://github.com/maauricioozy/pagina-inteira/releases/latest/download/pagina-inteira.zip)** · **[Instalar](#instalar)** · **[Como usar](#como-usar)** · **[English](README.en.md)**

<p align="center">
  <img src="docs/demo.gif" alt="Um clique no ícone, a página rola sozinha e a imagem inteira abre em outra aba. Depois, um clique salva o PDF.">
</p>

<p align="center"><sub>Gravado em um Chrome de teste, no tempo real. A loja foi inventada para a demonstração, e o ponteiro e a legenda foram desenhados na montagem.</sub></p>

## O que ela faz

### Captura o que não cabe na tela

Um clique, e a extensão rola a página, espera cada parte aparecer e junta tudo. Cabeçalho, menu e botão que acompanham a rolagem saem uma vez só, no lugar certo.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/telas/inteira-escuro.png">
  <img src="docs/telas/inteira-claro.png" alt="À esquerda, a parte da página que cabe na tela. À direita, a imagem que a extensão entrega, com a página do começo ao fim.">
</picture>

### Funciona em aplicativo que rola por dentro

Em painel, conversa e sistema da empresa, a janela fica parada e só o meio rola. A extensão encontra essa parte e junta tudo, mantendo a barra de cima e o menu.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/telas/aplicativo-escuro.png">
  <img src="docs/telas/aplicativo-claro.png" alt="À esquerda, um painel de pedidos que mostra só os primeiros da lista. À direita, a imagem com os 32 pedidos.">
</picture>

### Mostra o andamento e deixa parar

A janelinha diz quanto falta. **Parar aqui** entrega o que já foi capturado, e **Cancelar** devolve a página ao que era. Você também pode trocar de aba: a captura continua.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/telas/janelinha-escuro.png">
  <img src="docs/telas/janelinha-claro.png" alt="Janelinha da extensão durante a captura, com a porcentagem e os botões Parar aqui e Cancelar, e depois com o recado de captura cancelada.">
</picture>

### Abre o resultado pronto para usar

A imagem abre em outra aba. Você copia, baixa em PNG ou gera o PDF. Se algo ficou de fora, a tela diz o quê.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/telas/resultado-escuro.png">
  <img src="docs/telas/resultado-claro.png" alt="Tela de resultado, com os botões Copiar, Baixar PDF e Baixar imagem acima da página capturada.">
</picture>

### Gera PDF sem cortar linha

As folhas saem em A4, e o corte cai no espaço entre linhas de texto e entre figuras.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/telas/pdf-escuro.png">
  <img src="docs/telas/pdf-claro.png" alt="As folhas A4 do PDF, lado a lado, com cada corte entre um bloco e outro da página.">
</picture>

## Instalar

Você precisa do Chrome 141 ou mais novo, no Windows. Não precisa de conta nem de senha de administrador.

1. Baixe o [pagina-inteira.zip](https://github.com/maauricioozy/pagina-inteira/releases/latest/download/pagina-inteira.zip).
2. Clique com o botão direito no arquivo, escolha **Extrair Tudo** e guarde a pasta em um lugar fixo, como **Documentos**. O Chrome usa a extensão direto dela, então não apague nem mude de lugar depois.
3. No Chrome, digite `chrome://extensions` na barra de endereço e aperte Enter.
4. Ligue o **Modo do desenvolvedor**, no canto superior direito, e deixe ligado.
5. Clique em **Carregar sem compactação** e escolha a pasta `extensao`, que está dentro da pasta extraída.
6. Procure o ícone da Página Inteira ao lado da barra de endereço. Se ele não estiver lá, clique no quebra-cabeça e depois no alfinete dela.

> **Por que o Modo do desenvolvedor?** A extensão ainda não está na loja do Chrome, e ele só aceita extensão de uma pasta com esse modo ligado. Se você desligar, ela para.

### Atualizar e desinstalar

- **Atualizar:** baixe a versão nova, extraia por cima da pasta antiga e clique no botão de recarregar do cartão da Página Inteira, em `chrome://extensions`. As abas de resultado abertas se fecham, então baixe antes o que quiser guardar.
- **Desinstalar:** em `chrome://extensions`, clique em **Remover** e apague a pasta. O que você salvou em `Downloads\Página Inteira` continua lá.

## Como usar

| Você quer | Faça assim |
|---|---|
| Capturar a página | Clique no ícone ou aperte `Alt+Shift+F` |
| Continuar trabalhando enquanto ela captura | Troque de aba ou feche a janelinha |
| Ficar só com o que já foi capturado | **Parar aqui** |
| Desistir | **Cancelar**, ou `Esc` na página |
| Salvar em PNG | **Baixar imagem** ou `Ctrl+S`. Vai para `Downloads\Página Inteira` |
| Salvar em PDF | **Baixar PDF** |
| Colar em outro programa | **Copiar** ou `Ctrl+C`, e depois `Ctrl+V` |
| Refazer uma página que saiu estranha | **Saiu errado? Capturar sem rolar** |
| Trocar o atalho | Abra `chrome://extensions/shortcuts` |
| Capturar um arquivo do computador | Em `chrome://extensions`, **Saiba mais** na Página Inteira, ligue **Permitir acesso a URLs de arquivo** |
| Usar em janela anônima | No mesmo lugar, ligue **Permitir na navegação anônima** |

## Privacidade

- **Nada sai do seu computador.** Não há servidor, cadastro nem estatística, e a extensão é proibida de conversar com a internet pelo próprio arquivo de configuração dela. Um teste automático confere isso.
- Ela só enxerga a aba em que você clicou no ícone, e só depois do clique.
- As cinco capturas mais recentes ficam guardadas dentro do Chrome por até sete dias, para a tela de resultado abrir de novo. Remover a extensão apaga tudo.
- O que você captura em janela anônima não fica guardado no perfil normal.

### Por que ela pede cada permissão

| Permissão | Para que serve | O que o Chrome avisa |
|---|---|---|
| `activeTab` | Ver a aba em que você clicou, e só ela | Nada |
| `scripting` | Rolar a página, esconder o cabeçalho repetido e devolver tudo ao lugar | Nada |
| `downloads` | Salvar na pasta `Página Inteira` e saber se o arquivo chegou ao disco | "Gerenciar seus downloads" |
| `debugger` | Fotografar rápido, mesmo com a aba atrás de outra | "Acessar back-end do depurador de página" e "Ler e mudar seus dados em qualquer site" |

> **O aviso do `debugger` assusta, e com razão.** Em mãos erradas, essa permissão dá acesso a tudo o que a página mostra. Aqui ela serve para tirar a foto: o jeito comum do Chrome só permite duas por segundo e para quando você troca de aba. A mesma página de teste levou 2,5 s com ela e 7,7 s sem. Enquanto captura, o Chrome mostra uma barra no alto dizendo que a Página Inteira começou a depurar o navegador. A barra some no fim.

Quem prefere não dar essa permissão pode tirar `"debugger"` da lista em `extensao/manifest.json` antes de instalar. A extensão continua funcionando, mais devagar e só com a aba à frente.

## Limites

O que ela não faz:

- Em página interna do Chrome, na loja de extensões e em PDF aberto no navegador, salva só a parte que está na tela, e avisa. Nesses casos, espere a imagem abrir antes de trocar de aba.
- Quadro de outro site dentro da página, mapa e editor que desenham a própria tela saem como estão aparecendo.
- Foto, vídeo ou desenho preso atrás da página inteira se repete a cada tela. O conteúdo sai completo.
- O texto do PDF é imagem: não dá para selecionar nem pesquisar.
- Página sem fim para em 120 mil pixels, com aviso. Página muito alta sai dividida em imagens de até 16 mil pixels, que se encaixam.
- Janela minimizada pausa a captura até você abrir de novo, porque o Chrome não desenha página minimizada.
- Com o computador no limite, gerando um vídeo por exemplo, deixe a página à frente. O Chrome quase não dá vez a uma aba de trás, e a captura pode demorar muito ou parar com um aviso.
- Clique com a página ainda em branco precisa ser repetido quando ela aparecer. É regra do Chrome.
- Barra que o site só cria ou só mostra depois do clique pode faltar na imagem, sem aviso. Espere a página terminar de abrir.
- Com pouca memória livre, ela entrega o que coube e avisa. Se faltar muita, o Chrome derruba a captura, e a página volta ao normal. Uma página de 90 mil pixels pede perto de 330 MB com o Windows em 100% e de 820 MB em 200%.

O que não foi testado:

- Gmail, Notion e WhatsApp Web com conta aberta. Foram testadas páginas próprias com a mesma estrutura e sites públicos sem login.
- Mac, Linux e Windows 10. Os testes rodaram no Windows 11, com as versões 141 e 161 do navegador.
- Edge, Brave, Opera e outros navegadores com o mesmo motor.

## Perguntas comuns

<details>
<summary><b>Preciso saber programar?</b></summary>

Não. É baixar, extrair e carregar a pasta no Chrome.
</details>

<details>
<summary><b>Cliquei e nada aconteceu.</b></summary>

Espere a página aparecer e clique de novo. Se ela já estava aberta antes de você instalar ou atualizar a extensão, também funciona, sem precisar recarregar a página.

Acabou de trocar os arquivos por uma versão nova? Clique no botão de recarregar do cartão da Página Inteira, em `chrome://extensions`.
</details>

<details>
<summary><b>Quanto tempo leva?</b></summary>

No computador dos testes, uma página de cinco telas levou 2 segundos e uma de cem telas, 5. Site de verdade costuma demorar mais, porque ela espera as imagens chegarem da internet: de 2 a 26 segundos nos onze que foram medidos.
</details>

<details>
<summary><b>Por que a imagem saiu em partes?</b></summary>

Muitos programas não abrem imagem com mais de 16 mil pixels de altura. Acima disso a extensão divide, e as partes se encaixam sem sobra nem falta. O PDF sai em um arquivo só.
</details>

<details>
<summary><b>A captura saiu errada. E agora?</b></summary>

Clique em **Saiu errado? Capturar sem rolar**, na tela de resultado. Esse modo desloca a página em vez de rolar e resolve sites que mexem na rolagem. Se continuar errado, [conte o problema](https://github.com/maauricioozy/pagina-inteira/issues/new/choose) com o endereço da página, se for pública, e a versão do seu Chrome. Não envie imagem com dado pessoal.
</details>

## Para quem programa

JavaScript puro, sem biblioteca e sem etapa de build.

```text
extensao/            a extensão, pronta para carregar no Chrome
  inicio-*.js        por onde o Chrome começa. O nome leva a versão, para ele nunca ficar com o código antigo
  background.js      recebe o clique, põe as capturas em fila e abre o resultado
  captura.js         a captura do começo ao fim: rolar, fotografar, conferir e repetir se algo mudou
  pagina.js          o que age dentro da página: acha o que rola, prende o que se repete e devolve tudo ao lugar
  motores.js         os dois jeitos de fotografar, com o depurador e sem ele
  costura.js         emenda as fotos pixel por pixel
  pdf.js             monta o PDF
  banco.js           guarda as capturas recentes
  popup.*, viewer.*  a janelinha e a tela de resultado
testes/              os testes e as páginas que eles usam
docs/                as imagens desta página e as licenças de terceiros
```

A foto é tirada antes de a página terminar de carregar e conferida depois. Se algo mudou naquela tela, ela é refeita. É isso que deixa a captura rápida sem perder imagem que chega atrasada.

### Testes

Precisam do Node 20.11 ou mais novo, e foram rodados com o 26. Eles abrem um Chromium separado, com perfil temporário, e não tocam no seu Chrome.

```powershell
cd testes
npm install
npm run preparar
npm test
```

São 197 testes. Cada página de teste tem uma régua colorida que guarda o número de cada linha, e o teste lê a imagem capturada para achar linha que faltou, repetiu ou saiu borrada. `npm run paginas` abre essas páginas em `http://127.0.0.1:8123`, para repetir qualquer caso à mão.

Quer melhorar alguma coisa? Comece pelo [CONTRIBUTING.md](.github/CONTRIBUTING.md). Achou uma falha de segurança? Veja o [SECURITY.md](.github/SECURITY.md).

## Licença e créditos

Código aberto sob a [licença MIT](LICENSE): use, mude e distribua, mantendo o aviso de autoria. A extensão não leva código, fonte nem imagem de terceiros. Os testes usam o Playwright, e os detalhes estão em [LICENCAS-DE-TERCEIROS.md](docs/LICENCAS-DE-TERCEIROS.md). Este projeto não tem ligação com o Google.

Feito por Maurício Ribeiro.

<!-- outros-projetos -->
## Outros projetos

Todos de graça, em português e com o código aberto.

<table>
<tr>
<td width="50%"><a href="https://github.com/maauricioozy/caneta-de-tela"><picture><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/maauricioozy/caneta-de-tela/main/docs/capa-escuro.png"><img src="https://raw.githubusercontent.com/maauricioozy/caneta-de-tela/main/docs/capa-claro.png" alt="Caneta de tela: Risque, explique e copie qualquer coisa da tela."></picture></a></td>
<td width="50%"><a href="https://github.com/maauricioozy/voz-local"><picture><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/maauricioozy/voz-local/main/docs/capa-escuro.png"><img src="https://raw.githubusercontent.com/maauricioozy/voz-local/main/docs/capa-claro.png" alt="Voz Local: Fale. O texto aparece onde o cursor está."></picture></a></td>
</tr>
<tr>
<td width="50%"><a href="https://github.com/maauricioozy/limites-das-ias"><picture><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/maauricioozy/limites-das-ias/main/docs/capa-escuro.png"><img src="https://raw.githubusercontent.com/maauricioozy/limites-das-ias/main/docs/capa-claro.png" alt="Limites das IAs: Quanto ainda resta no Claude, no Codex e no Antigravity."></picture></a></td>
<td width="50%"><a href="https://github.com/maauricioozy/dublador-ao-vivo"><picture><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/maauricioozy/dublador-ao-vivo/main/docs/capa-escuro.png"><img src="https://raw.githubusercontent.com/maauricioozy/dublador-ao-vivo/main/docs/capa-claro.png" alt="Dublador ao Vivo: O vídeo fala inglês. Você ouve em português."></picture></a></td>
</tr>
<tr>
<td width="50%"><a href="https://github.com/maauricioozy/vigia-de-sites"><picture><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/maauricioozy/vigia-de-sites/main/docs/capa-escuro.png"><img src="https://raw.githubusercontent.com/maauricioozy/vigia-de-sites/main/docs/capa-claro.png" alt="Vigia de Sites: Seu site caiu? Você fica sabendo antes do cliente."></picture></a></td>
<td width="50%"><a href="https://github.com/maauricioozy/kanban-atividades"><picture><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/maauricioozy/kanban-atividades/main/docs/capa-escuro.png"><img src="https://raw.githubusercontent.com/maauricioozy/kanban-atividades/main/docs/capa-claro.png" alt="Kanban de atividades: Tudo o que você precisa fazer, em um quadro só."></picture></a></td>
</tr>
<tr>
<td width="50%"><a href="https://github.com/maauricioozy/invictus-prospect-template"><picture><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/maauricioozy/invictus-prospect-template/main/docs/capa-escuro.png"><img src="https://raw.githubusercontent.com/maauricioozy/invictus-prospect-template/main/docs/capa-claro.png" alt="Prospecção B2B (Invictus): Uma lista de empresas da cidade pronta para ligar."></picture></a></td>
<td width="50%"><a href="https://github.com/maauricioozy/negativacao-ia"><picture><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/maauricioozy/negativacao-ia/main/docs/capa-escuro.png"><img src="https://raw.githubusercontent.com/maauricioozy/negativacao-ia/main/docs/capa-claro.png" alt="Negativação IA: O termo que só gasta sai da campanha com o seu ok."></picture></a></td>
</tr>
<tr>
<td width="50%"><a href="https://github.com/maauricioozy/agent-skills-ptbr"><picture><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/maauricioozy/agent-skills-ptbr/main/docs/capa-escuro.png"><img src="https://raw.githubusercontent.com/maauricioozy/agent-skills-ptbr/main/docs/capa-claro.png" alt="Skills em português: Métodos prontos para o seu agente trabalhar melhor."></picture></a></td>
</tr>
</table>
<!-- fim-outros-projetos -->
