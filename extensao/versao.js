// Igual à versão do manifest.json. O Chrome só relê o manifesto quando a extensão é recarregada, mas
// relê as telas toda vez que abre uma. Se as duas versões não batem, os arquivos da pasta foram
// atualizados e a extensão precisa recomeçar.
export const VERSAO = '2.0.1';

export const atualizada = () => chrome.runtime.getManifest().version !== VERSAO;
