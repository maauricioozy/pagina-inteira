// Guarda as capturas no próprio navegador (IndexedDB da extensão). O service worker grava e a tela de
// resultado lê. Ficam só as cinco mais recentes, por até uma semana; nada sai do computador.

const NOME = 'pagina-inteira', LOJA = 'capturas', MANTER = 5, VALIDADE = 7 * 86400000;

function abrir() {
  return new Promise((ok, erro) => {
    const pedido = indexedDB.open(NOME, 2);
    pedido.onupgradeneeded = () => {
      const db = pedido.result;
      if (db.objectStoreNames.contains(LOJA)) db.deleteObjectStore(LOJA); // formato da versão 1
      db.createObjectStore(LOJA, { keyPath: 'id' });
    };
    pedido.onsuccess = () => ok(pedido.result);
    pedido.onerror = () => erro(pedido.error);
  });
}

async function usar(modo, fazer) {
  const db = await abrir();
  try {
    return await new Promise((ok, erro) => {
      const t = db.transaction(LOJA, modo);
      const pedido = fazer(t.objectStore(LOJA));
      t.oncomplete = () => ok(pedido?.result);
      t.onerror = t.onabort = () => erro(t.error);
    });
  } finally {
    db.close();
  }
}

export const ler = (id) => usar('readonly', (l) => l.get(id));

export async function guardar(captura) {
  await usar('readwrite', (l) => l.put(captura));
  await limpar();
}

/** Apaga o que passou da conta. O id é a hora da captura, então a ordem das chaves é a do tempo. */
export async function limpar() {
  const ids = (await usar('readonly', (l) => l.getAllKeys())).sort();
  const velhas = ids.filter((id, i) => i < ids.length - MANTER || Date.now() - id > VALIDADE);
  if (velhas.length) await usar('readwrite', (l) => { velhas.forEach((id) => l.delete(id)); });
}
