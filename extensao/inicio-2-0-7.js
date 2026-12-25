// O Chrome começa por aqui. O nome deste arquivo leva a versão de propósito: quem troca os arquivos da pasta com o Chrome
// fechado só recebe o código novo se este nome também for novo. Com o mesmo nome, ele seguiria com o antigo, que guardou.

import './background.js';

// Sem isto, uma tela de resultado que volta aberta com o Chrome deixaria este código esperando até ela ser fechada.
self.addEventListener('install', () => self.skipWaiting());
