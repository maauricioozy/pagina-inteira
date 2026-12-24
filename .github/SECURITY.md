# Segurança

Encontrou uma falha? Conte em particular: na página do projeto, abra **Security** e clique em [**Report a vulnerability**](https://github.com/maauricioozy/pagina-inteira/security/advisories/new). Só o autor lê. Informe a versão, o que dá para fazer com a falha e como repetir.

Não envie captura com dado pessoal, e não abra uma issue pública sobre o assunto antes da correção.

## O que a extensão já faz

- Só enxerga a aba em que você clicou, e só depois do clique.
- Não conversa com a internet. O `manifest.json` proíbe, e um teste automático confere.
- Solta o depurador do Chrome quando a captura termina, é cancelada ou falha.
- Guarda só as cinco capturas mais recentes, por até sete dias. O que é capturado em janela anônima não vai para o perfil normal.
- Não usa biblioteca de terceiros nem baixa código.

## O que ela não faz

- Não protege as capturas de quem usa a sua conta do computador. As recentes ficam sem senha no perfil do Chrome, e a imagem ou o PDF que você baixa é um arquivo comum.
- Não percebe se alguém mexer nos arquivos dela. A extensão roda direto da pasta que você extraiu, e quem consegue gravar nessa pasta consegue mudar o que ela faz. Guarde a pasta em um lugar só seu, e baixe só da [página de versões](https://github.com/maauricioozy/pagina-inteira/releases) deste projeto.

A versão mais recente é a que recebe correções.
