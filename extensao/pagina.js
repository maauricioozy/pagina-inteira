// O que roda dentro da página, no mundo isolado da extensão (os scripts do site não enxergam nada daqui).
//
// Aqui tudo é síncrono. Quem espera é o service worker, porque existe página que proíbe scripts
// (CSP sandbox, como os arquivos brutos do GitHub) e nela nenhum relógio, promessa ou evento
// dispara. Assim a captura nunca fica presa esperando a página.
//
// Nada do que muda aqui sobrevive à captura: restaurar() desfaz tudo, e roda sozinho se a extensão
// cair no meio do caminho.
(() => {
  globalThis.__paginaInteira?.restaurar();

  const RAIZ = document.documentElement;
  const HTML = 'http://www.w3.org/1999/xhtml';
  const TECLAS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown', 'Home', 'End', ' ']);
  const PROMESSAS = ['data-src', 'data-lazy-src', 'data-original', 'data-lazy', 'data-srcset'];

  // Cópia do que importa em pagina.css: o CSS inserido pela extensão não entra em árvores de sombra.
  const CSS_SOMBRA =
    '[data-pi-marca="oculto"],[data-pi-marca="oculto"] *,[data-pi-marca="casca"] *{visibility:hidden!important;transition:none!important}' +
    '[data-pi-marca="oculto"]{opacity:0!important}' +
    '[data-pi-marca="solto"]{position:relative!important;inset:auto!important;transition:none!important}' +
    '[data-pi-palco]{will-change:transform!important}[data-pi-fundo]{background-attachment:scroll!important}[data-pi-preso],[data-pi-camada]{transition:none!important}' +
    '[data-pi-camada="solta"],[data-pi-camada="solta"] *{pointer-events:auto!important}' +
    '[data-pi-rola]{scroll-behavior:auto!important;scroll-snap-type:none!important;overflow-anchor:none!important}' +
    '[data-pi-rola="lisa"]{scrollbar-color:transparent transparent!important}';

  let ativa = false;
  let alvo = null;              // quem rola: { tipo, el, janela, doc, quadro, invertido }
  let desloca = null;           // modo sem rolagem: { y, altura, caixa }
  let volta = null;             // como devolver a rolagem ao ponto onde a pessoa estava
  let abertaNoFim = null;       // a caixa que, antes de tudo, estava rolada até o fim: conversa aberta na última mensagem
  let cancelar = false;
  let porta = null, escudo = null, observador = null;

  let nos = null, mudouArvore = true;       // todos os elementos, relidos só quando a página muda
  let precisaVarrer = true, ultimaFase = '';
  let mutacao = -1e9, mexeram = -1e9;       // quando algo mudou: o que está à vista e qualquer coisa
  let rolou = 0, paradas = 0;               // quando a captura rolou pela última vez, e quantas vezes
  let entrada = -1e9;                       // quando entrou ou se completou conteúdo novo à vista
  let chegada = -1e9;                       // quando algo que a pessoa lê ou vê mudou à vista: texto, imagem, bloco novo
  let conferida = 0;
  let vistoAte = 0, mudancas = [];          // até que linha a imagem já foi aceita, e o que mudou desde a última conferida
  let correu = false, saltou = false;       // foi à frente e voltou: o site pode ter refeito o que já estava na imagem
  let trocas = new Map(), recicla = false;  // onde o site cria e apaga elementos: lista que só mantém o que está à vista
  let linhas = new Map();                   // as que uma dessas listas acabou de criar, e desde quando
  let saido = new WeakMap();                // quanto conteúdo o site já tirou de cada lugar
  let maximo = 0, cresce = false;           // até onde dava para rolar, e se a página cresce aos lotes (portal, rede social)
  let acima = false;                        // entrou conteúdo acima do começo da imagem: conversa que busca mensagens antigas
  let invisiveis = new Map(), quebradas = 0, surgiram = 0; // blocos que o site só mostra ao chegar perto
  let aparece = new Map();                  // tipo de bloco escondido -> o site mostra ao rolar? botão que espera o mouse, não
  let devendo = new Map();                  // o que não chegou a tempo: se chegar depois, a foto dele ficou velha
  const inquietos = new WeakMap();          // quantas vezes cada elemento mudou
  const novatos = new WeakSet();            // elementos que o site criou durante a captura
  const desistidos = new WeakSet();         // imagens e quadros que não chegaram a tempo
  const pinturas = new WeakMap();           // quadro de outro site -> até quando esperar ele ser pintado (0: ainda carrega, ou o site o esconde)
  let marcados = new Set(), folhas = new Map(), pausadas = [], videos = [], fundos = new Map();
  let presos = new Set(), regras = new Map(), etiqueta = 0; // peças que ficam como saíram na foto, e as folhas de estilo que as prendem
  let porDesenhar = false, espera = 0;      // animação levada ao fim que o navegador ainda não desenhou, e desde quando a captura espera por isso
  let aceitou = false;                      // a foto anterior valeu, e as peças que deslizam ainda não foram presas
  let agitados = new Set(), seguros = new Set(); // os que não sossegam: os que se mexeram desde a última conferida, e os parados só para a foto
  const teimosos = new WeakSet();           // os que não deu para segurar
  let camadas = new Map();                  // fundos presos na janela -> onde cada um fica em cada abertura da página
  let falsas = [];                          // os mesmos fundos, feitos com ::before e ::after
  let cobertas = new Set(), espiou = 0;     // barras que a capa cobria na foto do alto, e quando foi a última olhada lá em cima
  const resolvidas = new WeakSet();         // as que já estão naquela foto ou já fizeram a captura recomeçar
  let antigos = null, recentes = new Map(); // { style, class } que cada elemento tinha na última foto aceita e na última conferida, se mudou desde então
  let trocados = new Set();                 // onde o conteúdo mudou desde a última foto aceita
  let ancoras = [], novas = [];             // pontos de referência da última foto aceita e da que está sendo tirada
  let trilho = [];                          // os de todas as fotos aceitas: dizem em que linha da imagem cada um ficou
  let andado = 0, desvio = 0;               // quanto a página andou em relação à imagem: agora e na última foto aceita

  const estilo = (n) => getComputedStyle(n);
  const pai = (n) => n.parentElement || n.getRootNode()?.host || null;
  const temCor = (c) => !!c && c !== 'transparent' && !/(,|\/)\s*0\)$/.test(c);
  const naTela = (r) => r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth;
  const contem = (de, n) => {
    for (let p = n; p; p = p.parentNode || p.host) if (p === de) return true;
    return false;
  };
  const sombraDe = (n) => {
    if (n.shadowRoot) return n.shadowRoot;
    if (n.namespaceURI === HTML && n.localName.includes('-')) {
      try { return chrome.dom.openOrClosedShadowRoot(n); } catch { /* elemento sem sombra */ }
    }
    return null;
  };

  function elementos() {
    if (nos && !mudouArvore) return nos;
    nos = [];
    const entrar = (raiz) => {
      for (const n of raiz.querySelectorAll('*')) {
        nos.push(n);
        const s = sombraDe(n);
        if (!s) continue;
        if (!folhas.has(s)) adotar(s);
        entrar(s);
      }
    };
    entrar(document);
    if (alvo?.quadro) entrar(alvo.doc);
    mudouArvore = !observador;
    return nos;
  }

  function adotar(sombra) {
    folhas.set(sombra, null);
    if (!observador) return;
    observar(sombra);
    try {
      const f = new CSSStyleSheet();
      f.replaceSync(CSS_SOMBRA);
      sombra.adoptedStyleSheets = [...sombra.adoptedStyleSheets, f];
      folhas.set(sombra, f);
    } catch { /* sombra de outro documento: segue sem a folha */ }
  }

  // ---------- quem rola ----------

  /** Área visível do elemento, em px CSS da janela. dx/dy: canto do quadro onde ele está. */
  function areaVisivel(n, dx = 0, dy = 0) {
    const r = n.getBoundingClientRect();
    const w = Math.max(0, Math.min(innerWidth, r.right + dx) - Math.max(0, r.left + dx));
    const h = Math.max(0, Math.min(innerHeight, r.bottom + dy) - Math.max(0, r.top + dy));
    return { w, h, area: w * h };
  }

  function melhorCaixa(lista, doc, dx, dy) {
    const principal = doc.scrollingElement || doc.documentElement;
    let melhor = null;
    for (const n of lista) {
      if (n === principal || n.clientHeight < 120) continue;
      const extra = n.scrollHeight - n.clientHeight;
      if (extra < 24) continue;
      const cs = estilo(n);
      if (!/auto|scroll|overlay/.test(cs.overflowY) || cs.visibility === 'hidden') continue;
      const v = areaVisivel(n, dx, dy);
      if (v.w < innerWidth * 0.3 || v.h < innerHeight * 0.4) continue;
      if (!melhor || v.area > melhor.area) melhor = { el: n, extra, area: v.area, invertido: cs.display.includes('flex') && cs.flexDirection === 'column-reverse' };
    }
    return melhor;
  }

  function acharAlvo() {
    const se = document.scrollingElement || RAIZ;
    const extraDoc = se.scrollHeight - se.clientHeight;
    const tela = innerWidth * innerHeight;
    const documento = { tipo: 'documento', el: se, janela: window, doc: document };

    let caixa = melhorCaixa(elementos(), document, 0, 0);
    let quadroAlheio = null;
    for (const q of elementos()) {
      if (q.localName !== 'iframe' && q.localName !== 'frame') continue;
      const { area } = areaVisivel(q);
      if (area < tela * 0.4 || (caixa && caixa.area > area)) continue;
      let doc = null;
      try { doc = q.contentDocument; } catch { /* quadro de outro site */ }
      if (!doc?.documentElement) { quadroAlheio = q.src || 'sem endereço'; continue; }
      const r = q.getBoundingClientRect();
      const dentro = doc.scrollingElement || doc.documentElement;
      const extra = dentro.scrollHeight - dentro.clientHeight;
      const interna = melhorCaixa(doc.querySelectorAll('*'), doc, r.left + q.clientLeft, r.top + q.clientTop);
      const comum = { quadro: q, doc, janela: doc.defaultView };
      if (interna && interna.extra > extra * 2) caixa = { ...interna, ...comum };
      else if (extra >= 24) caixa = { el: dentro, extra, area, ...comum };
    }

    // A janela só perde a vez quando quase não rola, ou quando a caixa toma conta da tela.
    if (caixa) {
      const domina = caixa.area >= tela * 0.72 && caixa.extra > extraDoc * 2;
      if (domina || extraDoc < innerHeight * 0.3) return { janela: window, doc: document, ...caixa, tipo: 'elemento' };
    }
    return extraDoc < 24 && quadroAlheio ? { ...documento, quadroAlheio } : documento;
  }

  /** Página travada por aviso ou menu aberto: o conteúdo existe, mas ninguém consegue rolar. */
  function destravar() {
    const b = document.body;
    if (b?.localName !== 'body') return;
    const cs = estilo(b), travado = /hidden|clip/;
    if (cs.position !== 'fixed' && !travado.test(cs.overflowY) && !travado.test(estilo(RAIZ).overflowY)) return;
    if (Math.max(b.scrollHeight, b.getBoundingClientRect().height) <= innerHeight + 24) return;
    if (melhorCaixa(elementos(), document, 0, 0)?.area > innerWidth * innerHeight * 0.5) return; // é um app, não uma trava
    const se = document.scrollingElement || RAIZ;
    RAIZ.setAttribute('data-pi-destravada', '');
    if (se.scrollHeight - se.clientHeight < 24) RAIZ.removeAttribute('data-pi-destravada');
  }

  function posicao() {
    const el = alvo.el;
    if (desloca) {
      // A altura medida no começo, mais o que a página cresceu depois.
      const altura = desloca.altura + Math.max(0, RAIZ.offsetHeight - desloca.caixa);
      return { y: desloca.y, x: 0, max: Math.max(0, altura - regiao().h) };
    }
    const max = Math.max(0, el.scrollHeight - el.clientHeight);
    if (alvo.tipo === 'documento') return { y: scrollY, x: scrollX, max };
    return { y: alvo.invertido ? el.scrollTop + max : el.scrollTop, x: 0, max };
  }

  function ir(y, x = 0) {
    const estava = posicao().y;
    levar(y, x);
    if (Math.abs(posicao().y - estava) > 0.5) {
      rolou = performance.now();
      paradas++;
    }
  }

  function levar(y, x) {
    if (desloca) {
      // Sempre em pixel inteiro da tela, senão a letra borra e a emenda erra por uma linha.
      desloca.y = Math.round(Math.min(Math.max(0, y), posicao().max) * devicePixelRatio) / devicePixelRatio;
      RAIZ.style.setProperty('--pi-desloca', -desloca.y + 'px');
    } else if (alvo.tipo === 'documento') {
      window.scrollTo({ left: x, top: y, behavior: 'instant' });
    } else {
      alvo.el.scrollTo({ top: alvo.invertido ? y - posicao().max : y, behavior: 'instant' });
    }
  }

  /** Janela que ainda rola um pouco em volta da caixa: depois da primeira foto, mostra a caixa inteira. */
  function enquadrar(fase) {
    if (alvo.tipo !== 'elemento') return;
    if (fase === 'primeira' || fase === 'unica') { window.scrollTo({ top: 0, left: 0, behavior: 'instant' }); return; }
    const r = (alvo.quadro || alvo.el).getBoundingClientRect();
    if (r.bottom > innerHeight + 1 && r.top > 0) window.scrollBy({ top: Math.min(r.top, r.bottom - innerHeight), behavior: 'instant' });
  }

  /** Retângulo do que rola, em px CSS da janela, sem as barras de rolagem. */
  function regiao() {
    const vv = window.visualViewport;
    const jw = vv ? vv.width * vv.scale : RAIZ.clientWidth, jh = vv ? vv.height * vv.scale : innerHeight;
    if (alvo.tipo === 'documento') return { x: 0, y: 0, w: jw, h: jh };
    const n = alvo.el;
    let dx = 0, dy = 0, r;
    if (alvo.quadro) {
      const q = alvo.quadro.getBoundingClientRect();
      dx = q.left + alvo.quadro.clientLeft;
      dy = q.top + alvo.quadro.clientTop;
    }
    if (alvo.quadro && n === (alvo.doc.scrollingElement || alvo.doc.documentElement)) {
      const v = alvo.janela.visualViewport;
      r = { x: dx, y: dy, w: v.width, h: v.height };
    } else {
      const b = n.getBoundingClientRect(), cs = estilo(n);
      const px = (p) => parseFloat(cs[p]) || 0;
      const bv = px('borderTopWidth') + px('borderBottomWidth'), bh = px('borderLeftWidth') + px('borderRightWidth');
      const barraV = n.offsetWidth - n.clientWidth - Math.round(bh), barraH = n.offsetHeight - n.clientHeight - Math.round(bv);
      r = {
        x: b.left + px('borderLeftWidth') + (cs.direction === 'rtl' && barraV > 1 ? barraV : 0) + dx,
        y: b.top + px('borderTopWidth') + dy,
        w: b.width - bh - (barraV > 1 ? barraV : 0),
        h: b.height - bv - (barraH > 1 ? barraH : 0)
      };
    }
    const x0 = Math.max(0, r.x), y0 = Math.max(0, r.y);
    return { x: x0, y: y0, w: Math.max(1, Math.min(jw, r.x + r.w) - x0), h: Math.max(1, Math.min(jh, r.y + r.h) - y0) };
  }

  // ---------- o que existe em cada ponto da tela ----------

  const abrirEscudo = (aberto) => escudo?.style.setProperty('pointer-events', aberto ? 'none' : 'auto', 'important');

  /** Tudo que existe no ponto, de cima para baixo, entrando em sombras e no quadro escolhido. */
  function pilha(x, y) {
    const achados = [];
    const entrar = (raiz, px, py, nivel) => {
      for (const n of raiz.elementsFromPoint(px, py)) {
        if (n === escudo || achados.includes(n)) continue;
        if (nivel < 10) {
          if (alvo?.quadro === n) {
            const r = n.getBoundingClientRect();
            entrar(alvo.doc, px - r.left - n.clientLeft, py - r.top - n.clientTop, nivel + 1);
          } else {
            const s = sombraDe(n);
            if (s && s !== raiz) entrar(s, px, py, nivel + 1);
          }
        }
        if (!achados.includes(n)) achados.push(n);
      }
    };
    entrar(document, x, y, 0);
    return achados;
  }

  /** Só o elemento de cima. */
  function noPonto(x, y) {
    let raiz = document, n = null;
    for (let i = 0; i < 12; i++) {
      const e = raiz.elementFromPoint(x, y);
      if (!e || e === n || e === escudo) break;
      n = e;
      if (alvo?.quadro === n) {
        const r = n.getBoundingClientRect();
        x -= r.left + n.clientLeft;
        y -= r.top + n.clientTop;
        raiz = alvo.doc;
      } else {
        raiz = sombraDe(n);
        if (!raiz) break;
      }
    }
    return n;
  }

  // ---------- cabeçalhos, barras e avisos que flutuam ----------

  function marcar(n, valor, nome = 'data-pi-marca') {
    if (n.getAttribute(nome) === valor) return 0;
    n.setAttribute(nome, valor);
    marcados.add(n);
    return 1;
  }

  /** "Fixo" dentro de elemento com transform rola junto com a página: é conteúdo, não cabeçalho. */
  function presoNaJanela(n) {
    for (let p = pai(n); p && p !== RAIZ; p = pai(p)) {
      const c = estilo(p);
      if ([c.transform, c.perspective, c.filter, c.backdropFilter, c.translate, c.scale, c.rotate].some((v) => v && v !== 'none') ||
        /transform|perspective|filter/.test(c.willChange) || /paint|layout|strict|content/.test(c.contain)) return false;
    }
    return true;
  }

  /** Camada fixa que só aparece pela janela de uma seção recortada (efeito de cortina): devolve a seção. */
  function palcoDe(n) {
    for (let p = pai(n); p && p !== RAIZ && p !== document.body; p = pai(p)) {
      const cs = estilo(p);
      if (cs.position === 'fixed') return null;
      if (cs.clipPath !== 'none' || (cs.clip !== 'auto' && cs.position === 'absolute')) return p;
    }
    return null;
  }

  /**
   * Site que desliza a página por conta própria: tudo mora numa camada fixa do tamanho da tela, e um script
   * empurra o conteúdo atrás da rolagem, sempre um pouco atrasado.
   */
  function ehPagina(n, r) {
    if (r.width < innerWidth * 0.9 || r.height < innerHeight * 0.9) return false;
    return Math.max(n.scrollHeight, r.height) > (posicao().max + innerHeight) * 0.6 && peso(n) > peso(document.body) * 0.6;
  }

  /** Durante a captura, a camada vira página comum e rola junto com a janela. */
  function desprender(n) {
    marcar(n, 'pagina');
    presos.add(n);
    for (const f of n.children) if (f.getBoundingClientRect().height > innerHeight * 1.2) { marcar(f, 'folha'); presos.add(f); }
    return 1;
  }

  const doTamanhoDaTela = (w, h) => w >= innerWidth * 0.9 && h >= innerHeight * 0.9;

  /** Camada que fica atrás do conteúdo: fundo da página, foto da capa, rodapé que se revela no fim. Essa não pode sumir. */
  function ficaAtras(n, r, cs, fase) {
    const z = parseInt(cs.zIndex, 10);
    if (z < 0) return true;
    if (!doTamanhoDaTela(r.width, r.height)) {
      if (r.width < 8 || r.height < 8) return false;
      return [[0.5, 0.5], [0.1, 0.1], [0.9, 0.1], [0.1, 0.9], [0.9, 0.9]].every(([fx, fy]) => {
        const p = pilha(r.left + r.width * fx, r.top + r.height * fy), meu = p.findIndex((e) => contem(n, e));
        return p.slice(0, meu < 0 ? p.length : meu).some(tapa);
      });
    }
    if (cs.pointerEvents === 'none') return !(z > 0);
    const coberta = () => {
      let pontos = 0;
      for (const fy of [0.2, 0.4, 0.6, 0.8]) for (const fx of [0.2, 0.5, 0.8]) {
        const topo = noPonto(innerWidth * fx, innerHeight * fy);
        if (topo && !contem(n, topo)) pontos++;
      }
      return pontos >= 2;
    };
    if (coberta()) return true;
    if (fase !== 'primeira') return false;
    // No alto da página nada a cobre ainda: espia um pouco abaixo.
    const { y, x } = posicao();
    levar(y + innerHeight * 0.6, x);
    const cobre = coberta();
    levar(y, x);
    return cobre;
  }

  /** O elemento cobre a área que rola? (papel de parede atrás da conversa não conta) */
  function cobre(n, r, caixa) {
    const g = regiao();
    const x0 = Math.max(r.left, g.x), x1 = Math.min(r.right, g.x + g.w), y0 = Math.max(r.top, g.y), y1 = Math.min(r.bottom, g.y + g.h);
    if (x1 - x0 < 2 || y1 - y0 < 2) return false;
    for (const [fx, fy] of [[0.5, 0.5], [0.15, 0.2], [0.85, 0.8], [0.5, 0.1], [0.5, 0.9]]) {
      const p = pilha(x0 + (x1 - x0) * fx, y0 + (y1 - y0) * fy);
      const meu = p.findIndex((e) => contem(n, e)), dela = p.findIndex((e) => contem(caixa, e));
      if (meu >= 0 && (dela < 0 || meu < dela)) return true;
    }
    return false;
  }

  /**
   * 'unica': página que cabe na tela. A foto é o que a pessoa vê; não esconde nada.
   * 'primeira': a foto do topo. O cabeçalho aparece; o que flutua na metade de baixo (aviso de
   *   cookies, bolha de atendimento) já some, porque cairia no meio da imagem.
   * 'outras': some tudo que é fixo, menos fundo decorativo. Coluna lateral fixa perde o conteúdo e
   *   mantém a cor, para a faixa continuar até o fim.
   * Elemento grudado (sticky) volta para o lugar natural desde o começo.
   */
  function arrumarFlutuantes(fase) {
    if (!precisaVarrer && fase === ultimaFase) return 0;
    precisaVarrer = false;
    ultimaFase = fase;
    const caixa = alvo.tipo === 'elemento' ? alvo.el : null;
    const meio = innerHeight * 0.5, novos = [];
    const vestidos = [...(antigos || [])].filter(([, a]) => a.class !== undefined).map(([m]) => m);
    let mudou = 0;
    for (const n of elementos()) {
      if (n === escudo) continue;
      const cs = estilo(n), p = cs.position;
      if (cs.backgroundImage !== 'none') {
        anotarFundo(n, cs.backgroundImage);
        // Fundo preso na tela sai em outra posição a cada foto. No corpo da página só dá para soltar o que não é foto.
        if (fase !== 'unica' && cs.backgroundAttachment.includes('fixed') && ((n !== RAIZ && n !== document.body) || !ehFoto(cs))) mudou += marcar(n, '', 'data-pi-fundo');
        // No aplicativo que rola por dentro, o fundo da caixa e o de quem está em volta dela também ficam parados.
        if (fase !== 'unica' && caixa && !alvo.quadro && !camadas.has(n) && contem(n, caixa) && !ehFoto(cs)) camadas.set(n, { papel: true });
      }
      if ((cs.opacity < 0.1 || cs.visibility === 'hidden') && (p === 'static' || p === 'relative') && !invisiveis.has(n) && invisiveis.size < 500 &&
        !desistidos.has(n) && aparece.get(tipoDe(n)) !== false && !n.closest('[data-pi-marca]') && (cs.opacity < 0.1 || (pai(n) && estilo(pai(n)).visibility !== 'hidden'))) {
        invisiveis.set(n, { nitidez: 0, quando: 0, tipo: tipoDe(n) });
      }
      if (desloca || fase === 'unica' || (p !== 'fixed' && p !== 'sticky' && !(caixa && p === 'absolute'))) continue;
      const marca = n.getAttribute('data-pi-marca');
      if (marca && marca !== 'solto') continue;
      if (p === 'sticky') { mudou += marcar(n, 'solto'); continue; }
      if (caixa && (contem(n, caixa) || (alvo.quadro && contem(n, alvo.quadro)))) continue;
      if (camadas.has(n)) continue;
      const r = n.getBoundingClientRect();
      if (p === 'absolute') {
        if (!contem(caixa, n) && cs.backgroundImage !== 'none' && r.width >= regiao().w * 0.9 && r.height >= regiao().h * 0.9 && soCores(n) && !cobre(n, r, caixa)) {
          camadas.set(n, { tipo: p, aberturas: [] });
          continue;
        }
        if (contem(caixa, n) || (fase === 'primeira' && r.top < meio) || !cobre(n, r, caixa)) continue;
        mudou += marcar(n, 'oculto');
        continue;
      }
      if (!presoNaJanela(n) || [...camadas.keys()].some((c) => contem(c, n) && !camadas.get(c).papel)) continue;
      const palco = palcoDe(n);
      if (palco) {
        mudou += marcar(palco, '', 'data-pi-palco');
        if (n.style.transform) mudou += marcar(n, 'folha'); // o empurrão do script era para compensar a janela
        continue;
      }
      if (fase === 'primeira' && !caixa && ehPagina(n, r)) { mudou += desprender(n); continue; }
      if (n.ownerDocument === document) {
        // Véu colorido na frente de tudo (granulado, vinheta) também acompanha a página inteira.
        const veu = cs.pointerEvents === 'none' && cs.zIndex > 0 && cs.opacity > 0.01 && doTamanhoDaTela(r.width, r.height) && !opaca(cs.backgroundColor) && soCores(n);
        if (veu || ficaAtras(n, r, cs, fase)) { camadas.set(n, { tipo: p, veu, aberturas: [] }); continue; }
      }
      if (fase === 'primeira') {
        if (r.width > 0 && r.height > 0 && r.top >= meio) mudou += marcar(n, 'oculto');
        continue;
      }
      const coluna = !caixa && r.height >= innerHeight * 0.85 && r.width < innerWidth * 0.45 && r.top <= innerHeight * 0.15;
      const marcaNova = coluna && temCor(cs.backgroundColor) ? 'casca' : 'oculto';
      if (vestidos.some((m) => contem(m, n))) novos.push([n, marcaNova]);
      else mudou += marcar(n, marcaNova);
    }
    mudou += novos.length;
    for (const [n, marcaNova] of devolver(novos)) marcar(n, marcaNova);
    if (fase !== 'unica' && !caixa && !desloca && document.body) acharFalsas();
    return mudou;
  }

  /** Fundo da página inteira feito com ::before ou ::after, quase sempre no corpo da página. */
  function acharFalsas() {
    for (const n of [RAIZ, document.body, ...document.body.children].slice(0, 80)) for (const parte of ['before', 'after']) {
      const cs = getComputedStyle(n, '::' + parte);
      if (cs.position !== 'fixed' || !/^(""|'')$/.test(cs.content) || cs.opacity < 0.01 || cs.visibility === 'hidden' || ehFoto(cs) || falsas.some((f) => f.n === n && f.parte === parte)) continue;
      if (doTamanhoDaTela(parseFloat(cs.width), parseFloat(cs.height)) && !(cs.zIndex >= 0 && opaca(cs.backgroundColor))) falsas.push({ n, parte });
    }
  }

  // ---------- fundos presos na janela ----------
  //
  // Degradê da página toda, foto da capa, título que espera a seção passar: cada foto mostraria a camada em
  // outra posição, e a emenda viraria um degrau. Cada trecho da página em que ela aparece é uma abertura. Dentro
  // dela a camada fica parada, no lugar em que a pessoa a veria com a abertura no meio da tela.

  const opaca = (c) => temCor(c) && !/rgba|\//.test(c);
  /** Foto de fundo se ajusta à caixa, e esticar a caixa borraria a foto. Cor, degradê e desenho que se repete podem esticar. */
  const ehFoto = (cs) => cs.backgroundImage.includes('url(') && (/cover|contain|%/.test(cs.backgroundSize) || cs.backgroundRepeat.includes('no-repeat'));
  const soCores = (n) => !temConteudo(n) && !n.querySelector('iframe') && ![n, ...n.querySelectorAll('*')].some((e) => ehFoto(estilo(e)));

  /** Este elemento esconde o que está atrás dele? Os outros fixos não contam: eles somem nas próximas fotos. */
  function tapa(n) {
    if (n === RAIZ || (n === document.body && !temCor(estilo(RAIZ).backgroundColor))) return false;
    const cs = estilo(n), fundo = cs.backgroundImage;
    if (!opaca(cs.backgroundColor) && !/^(img|video|canvas|iframe)$/.test(n.localName) && (fundo === 'none' || /rgba|\/ /.test(fundo))) return false;
    for (let p = n; p; p = pai(p)) if (estilo(p).position === 'fixed') return false;
    return true;
  }

  /** Em que trechos da tela, de cima para baixo, a camada aparece: [de, ate], em px da janela. */
  function trechosDe(n) {
    const g = regiao(), r = n.getBoundingClientRect(), x0 = Math.max(r.left, g.x), lado = Math.min(r.right, g.x + g.w) - x0;
    const cima = Math.max(r.top, g.y), baixo = Math.min(r.bottom, g.y + g.h), y0 = Math.ceil(cima) + 1, y1 = Math.floor(baixo) - 2, trechos = [];
    if (lado < 8 || y1 - y0 < 8) return trechos;
    const noAlto = (x, y) => {
      for (const e of pilha(x, y)) if (contem(n, e)) return true; else if (tapa(e)) return false;
      return false;
    };
    const aparece = (y) => [0.004, 0.25, 0.5, 0.75, 0.996].some((f) => noAlto(x0 + lado * f, y));
    const divisa = (sim, nao) => {
      while (Math.abs(sim - nao) > 0.5) if (aparece((sim + nao) / 2)) sim = (sim + nao) / 2; else nao = (sim + nao) / 2;
      return (sim + nao) / 2;
    };
    const vezes = Math.ceil((y1 - y0) / 30);
    let antes = y0, de = null;
    for (let i = 0; i <= vezes; i++) {
      const y = y0 + (y1 - y0) * i / vezes, sim = aparece(y);
      if (sim && de === null) de = i ? divisa(y, antes) : cima;
      if (!sim && de !== null) { trechos.push([de, divisa(antes, y)]); de = null; }
      antes = y;
    }
    if (de !== null) trechos.push([de, baixo]);
    return trechos;
  }

  /** A abertura inteira de que o trecho faz parte, em px da página: rola por um instante, sem desenhar nada, até achar as pontas. */
  function aberturaDe(n, [de, ate], limite) {
    const { y, x, max } = posicao(), g = regiao(), r = n.getBoundingClientRect(), prazo = performance.now() + 300;
    const cima = Math.max(r.top, g.y), baixo = Math.min(r.bottom, g.y + g.h);
    let inicio = y + de - g.y, fim = y + ate - g.y;
    for (const lado of [1, -1]) {
      for (let p = y, ponta = lado > 0 ? ate : de; fim - inicio < limite && performance.now() < prazo;) {
        if (lado > 0 ? ponta < baixo || p >= max : ponta > cima || p <= 0) break;
        levar(p + lado * (baixo - cima) * 0.9, x);
        p = posicao().y;
        const onde = (lado > 0 ? fim : inicio) - p + g.y, t = trechosDe(n).find(([a, b]) => a <= onde + 2 && b >= onde - 2);
        if (!t) break;
        ponta = t[lado > 0 ? 1 : 0];
        if (lado > 0) fim = Math.max(fim, p + ponta - g.y); else inicio = Math.min(inicio, p + ponta - g.y);
      }
    }
    levar(y, x);
    return { inicio, fim };
  }

  /** Decide onde a camada fica nesta abertura. `topo` null: foto maior do que dá para esticar, segue presa na tela. */
  function resolver(n, c, trecho, r) {
    const g = regiao(), { max } = posicao(), cores = c.veu || soCores(n);
    const { inicio, fim } = c.veu ? { inicio: 0, fim: max + g.h } : aberturaDe(n, trecho, cores ? Infinity : r.height * 1.3);
    const o = { de: inicio - andado, ate: fim - andado, topo: null, alto: null };
    if (fim - inicio <= r.height + 1) {
      const noMeio = Math.min(Math.max(0, (inicio + fim - g.h) / 2), max) + r.top - g.y;
      o.topo = Math.min(Math.max(noMeio, fim - r.height), inicio) - andado;
    } else if (cores || fim - inicio < r.height * 1.3) {
      // Fundo que passa por trás da barra de cima e da de baixo do aplicativo continua passando.
      const sobra = Math.max(0, g.y - r.top);
      o.topo = o.de - sobra;
      o.alto = fim - inicio + sobra + Math.max(0, r.bottom - g.y - g.h);
    }
    c.aberturas.push(o);
    return o;
  }

  /**
   * Camada pequena que aparece na página toda não é fundo, é barra. Muito site abre com o cabeçalho atrás da capa e só
   * o traz para a frente quando acaba de se montar. Vale para ela a regra das outras: aparece na foto do alto e some
   * nas seguintes.
   */
  function virouBarra(n, c, r) {
    camadas.delete(n);
    if (ultimaFase === 'primeira' && r.top < innerHeight * 0.5) { resolvidas.add(n); return; }
    marcar(n, 'oculto');
    if (c.aberturas.length > 1 || resolvidas.has(n)) return;
    cobertas.add(n);
    espiou = 0;
  }

  /** A barra que a capa cobria na foto do alto já se vê lá em cima? Então aquela foto ficou velha. */
  function barraNoAlto(noFim) {
    if (!cobertas.size || mexeram < espiou || (!noFim && performance.now() - espiou < 300)) return false;
    espiou = performance.now();
    const { y, x } = posicao(), lista = [...cobertas].filter((n) => n.isConnected);
    for (const n of lista) { n.removeAttribute('data-pi-marca'); marcar(n, 'solta', 'data-pi-camada'); }
    levar(0, x);
    const chegaram = lista.filter((n) => n.getBoundingClientRect().top < innerHeight * 0.5 && trechosDe(n).length);
    levar(y, x);
    for (const n of lista) { marcar(n, 'oculto'); marcar(n, '', 'data-pi-camada'); }
    for (const n of chegaram) { cobertas.delete(n); resolvidas.add(n); }
    return chegaram.length > 0;
  }

  /**
   * Põe cada camada no lugar para esta foto. `outra`: altura da tela em que começa uma abertura que pede a camada
   * em outra posição, e por isso outra foto. `presa`: há foto de fundo que vai mesmo se repetir a cada tela.
   */
  function assentarCamadas() {
    const g = regiao(), { y, max } = posicao(), soma = y - andado - g.y; // ponto da tela + soma = linha da imagem
    let outra = null, presa = false;
    for (const [n, c] of camadas) {
      const cs = estilo(n);
      if (c.papel) {
        // Degradê sem tamanho próprio ocupa a caixa: aqui ele passa a ocupar a página inteira.
        c.y ??= cs.backgroundPositionY.split(',');
        c.estica ??= cs.backgroundSize === 'auto' && !cs.backgroundImage.includes('url(');
        regra(n, 'data-pi-camada', [['background-position-y', c.y.map((v) => `calc(${v} - ${y - andado}px)`).join(',')],
          ...(c.estica ? [['background-size', `100% ${max + g.h - andado + g.y}px`]] : [])]);
        continue;
      }
      if (!n.isConnected || cs.position !== c.tipo) { n.removeAttribute('data-pi-camada'); continue; }
      marcar(n, c.veu ? '' : 'solta', 'data-pi-camada');
      const r = n.getBoundingClientRect();
      const vistas = (c.veu ? [[g.y, g.y + g.h]] : trechosDe(n)).map((t) => {
        const [de, ate] = t.map((v) => v + soma), o = c.aberturas.find((a) => a.de < ate && a.ate > de) || resolver(n, c, t, r);
        if (o.alto && ate > o.ate + 2) { // a página cresceu
          const fim = (c.veu ? max + g.h : aberturaDe(n, t, Infinity).fim) - andado;
          o.alto += fim - o.ate;
          o.ate = fim;
        }
        return { o, de: t[0] - g.y - 1 };
      });
      const i = vistas.findIndex(({ o }) => o.ate > vistoAte + 1), { o } = vistas.at(i) || {};
      marcar(n, '', 'data-pi-camada');
      if (!o) continue;
      const proxima = i < 0 ? null : vistas.slice(i + 1).find((v) => v.o.topo !== o.topo);
      if (proxima) outra = Math.min(outra ?? Infinity, proxima.de);
      if (o.topo === null) {
        if (r.height < g.h * 0.9) virouBarra(n, c, r); else presa = true;
        continue;
      }
      const medidas = o.alto ? [['top', '0px'], ['bottom', 'auto'], ['height', `${o.alto}px`], ['max-height', 'none']] : [];
      for (let vez = 0, t = 0; vez < 2; vez++) {
        regra(n, 'data-pi-camada', [['translate', `0px ${t}px`], ...medidas]);
        t = Math.round((t + o.topo - soma - n.getBoundingClientRect().top) * devicePixelRatio) / devicePixelRatio;
      }
    }
    // Destes não dá para saber onde aparecem: acompanham a página inteira.
    for (const { n, parte } of falsas) {
      regra(n, 'data-pi-' + parte, [['top', '0px'], ['bottom', 'auto'], ['height', `${max + g.h - andado}px`], ['max-height', 'none'], ['translate', `0px ${andado - y}px`], ['transition', 'none']], '::' + parte);
    }
    return { outra, presa };
  }

  /** Regra só para este elemento, mais forte do que o estilo que o site escreve nele. */
  function regra(n, nome, valores, parte = '') {
    const raiz = n.getRootNode();
    try {
      let f = regras.get(raiz);
      if (!f) {
        f = new (raiz.defaultView || raiz.ownerDocument.defaultView).CSSStyleSheet();
        raiz.adoptedStyleSheets = [...raiz.adoptedStyleSheets, f];
        regras.set(raiz, f);
      }
      n.setAttribute(nome, ++etiqueta);
      f.insertRule(`[${nome}="${etiqueta}"]:not(#pi#pi)${parte}{${valores.map(([p, v]) => `${p}:${v || 'initial'}!important`).join(';')}}`, f.cssRules.length);
      marcados.add(n);
      return true;
    } catch { return false; }
  }

  // ---------- o que desliza conforme a rolagem ----------

  const EFEITO = /^(--|transform$|translate$|scale$|rotate$|opacity$|filter$|clip-path$|background-position|object-position$)/;
  /** O que segura no lugar uma seção que o site solta. Vale prender até o que ele ainda não mexeu: vai mexer ao devolver a seção. */
  const LUGAR = ['position', 'top', 'right', 'bottom', 'left', 'width', 'height', 'max-width', 'max-height', 'transform', 'translate'];
  const RASCUNHO = document.createElement('i').style;
  /** O que o site trocou no estilo do elemento desde que ele era `antes`. */
  function trocou(n, antes) {
    RASCUNHO.cssText = antes;
    return [...new Set([...RASCUNHO, ...n.style])].filter((p) => RASCUNHO.getPropertyValue(p) !== n.style.getPropertyValue(p));
  }
  const valoresDe = (n, props, cs = estilo(n)) => props.map((p) => [p, cs.getPropertyValue(p)]);
  /** O valor de quem já terminou de entrar em cena. */
  const emRepouso = (p, v) => (p === 'opacity' ? v > 0.98 : /^(none|matrix\(1, 0, 0, 1, 0, 0\)|inset\([0px% ]+\))$/.test(v));

  /**
   * Peça que desliza, gira ou some conforme a rolagem sai diferente em cada foto, e a emenda cortaria a peça.
   * Se o começo dela já está na imagem, ela fica até o fim da captura do jeito que saiu na foto. O mesmo vale
   * para a seção que o site solta do lugar e deixa parada na tela. Quem começa abaixo da emenda vem inteiro da
   * foto nova, e quem só estava terminando de entrar em cena merece uma foto melhor: esses ficam livres.
   */
  function prenderEfeitos(aceitou) {
    const g = regiao(), limite = g.h * 0.05 - 1, lista = [];
    const doTopo = (n, r) => r.top - (n.ownerDocument === document ? g.y : 0);
    for (const n of seguros) if (!aceitou || !n.isConnected || doTopo(n, n.getBoundingClientRect()) >= limite) { soltar(n); lista.push(null); }
    const soltos = lista.splice(0).length;
    seguros = new Set();
    if (desloca || recicla || !antigos?.size) return soltos;
    const mexidos = [...antigos].filter(([n, a]) => a.style !== undefined && !a.decidido && !presos.has(n) && n.isConnected && n.style && n !== document.body);
    const soltas = mexidos.filter(([n, a]) => trocou(n, a.style).includes('position')).map(([n]) => n);
    for (const [n, { style: antes }] of mexidos) {
      if (lista.length > 80) break;
      if (n.closest('[data-pi-marca="oculto"],[data-pi-marca="casca"]')) continue;
      const soltou = soltas.includes(n), dentro = soltas.find((s) => s !== n && contem(s, n));
      const props = soltou ? [...new Set([...trocou(n, antes), ...LUGAR])] : trocou(n, antes).filter((p) => EFEITO.test(p));
      const r = n.getBoundingClientRect(), cs = estilo(n);
      if (!props.length || r.height > innerHeight * 2.5 || [...trocados].some((t) => contem(n, t)) || (empurrao(n) === null && !soltou && !dentro)) continue;
      const entrou = !soltou && (props.every((p) => emRepouso(p, cs.getPropertyValue(p))) || null);
      lista.push({ n, antes, agora: n.style.cssText, props, topo: r.top, aVista: naTela(r), entrou, nitidez: Number(cs.opacity), soltou, dentro, calco: soltou && calcoDe(n) });
    }
    if (!lista.length) return soltos;
    for (const { calco } of lista) if (calco) prender(calco, [['display', 'none']]);
    // Volta todos por um instante ao estilo que tinham na foto, mede e devolve.
    for (const l of lista) { l.n.setAttribute('data-pi-preso', ''); l.n.style.cssText = l.antes; }
    for (const l of lista) {
      const { n } = l, cs = estilo(n), r = n.getBoundingClientRect(), topo = doTopo(n, r);
      const viu = cs.opacity >= 0.1 && cs.visibility !== 'hidden' && r.width > 2 && r.height > 2 && r.right > 0 && r.left < innerWidth && estaAVista(n, r);
      l.valores = valoresDe(n, l.props, cs);
      const comecou = l.soltou || Math.min(topo, l.topo - (n.ownerDocument === document ? g.y : 0)) < limite;
      l.fica = viu && comecou && !l.entrou && !(cs.opacity < 0.9 && l.nitidez > Number(cs.opacity) + 0.1) && cs.position !== 'fixed' && (l.aVista || naTela(r));
    }
    for (const { n, agora, valores, fica, dentro, calco } of lista) {
      n.style.cssText = agora;
      // Peça de uma seção solta só para no lugar se a seção parar também.
      if (!fica || (dentro && !lista.some((l) => l.n === dentro && l.fica)) || !prender(n, valores)) {
        n.removeAttribute('data-pi-preso');
        if (calco) soltar(calco);
      }
      antigos.get(n).decidido = true;
    }
    observador?.takeRecords();
    mudancas = mudancas.filter((m) => m.conteudo || !presos.has(m.a));
    return lista.length;
  }

  /**
   * O calço: espaço vazio, ou cópia escondida, que o site põe ao lado de quem ele prendeu na tela, para o resto da
   * página não pular. Quando a peça volta para o lugar dela, o calço sobra.
   */
  function calcoDe(n) {
    return [n.nextElementSibling, n.previousElementSibling].find((v) => {
      const sobra = v ? v.offsetHeight - n.offsetHeight : NaN, cs = v && estilo(v);
      if (!(sobra > -4 && sobra < (novatos.has(v) || antigos.has(v) ? 80 : 4)) || !v.offsetHeight) return false;
      return cs.visibility === 'hidden' || cs.opacity < 0.1 || (!temConteudo(v) && !v.querySelector('iframe') && !temCor(cs.backgroundColor) && cs.backgroundImage === 'none');
    });
  }

  /**
   * Coisas que apareceram presas na janela, com uma classe trocada nelas ou em volta. Menu lateral que na última foto
   * estava no lugar dele volta para lá e fica até o fim, senão a imagem teria só metade dele. Devolve as outras: o
   * cabeçalho que surge, o aviso que abre.
   */
  function devolver(lista) {
    if (!lista.length) return lista;
    const g = regiao(), vestir = (m, v) => (v === null ? m.removeAttribute('class') : m.setAttribute('class', v));
    const roupas = [...antigos].filter(([m, a]) => a.class !== undefined && m.isConnected && lista.some(([n]) => contem(m, n))).map(([m, a]) => [m, a.class, m.getAttribute('class')]);
    const agora = lista.map(([n]) => new Map(valoresDe(n, [...estilo(n)]))), calcos = lista.map(([n]) => calcoDe(n));
    for (const v of calcos) if (v) prender(v, [['display', 'none']]);
    for (const [m, antes] of roupas) vestir(m, antes);
    const lugares = lista.map(([n], i) => {
      const cs = estilo(n), r = n.getBoundingClientRect();
      const estava = cs.position !== 'fixed' && cs.visibility !== 'hidden' && cs.opacity > 0.1 && r.width > 2 && r.height > 2 && r.bottom > g.y && r.top < innerHeight;
      return estava && valoresDe(n, [...cs], cs).filter(([p, v]) => LUGAR.includes(p) || (agora[i].get(p) !== v && !/^(transition|animation)/.test(p)));
    });
    for (const [m, , hoje] of roupas) vestir(m, hoje);
    observador?.takeRecords();
    return lista.filter(([n], i) => {
      if (lugares[i] && prender(n, lugares[i])) return false;
      if (calcos[i]) soltar(calcos[i]);
      return true;
    });
  }

  /** Carrossel, letreiro e peça que segue a rolagem com atraso ficam quietos enquanto a câmera dispara. */
  function segurar() {
    if (desloca || recicla) return;
    for (const n of agitados) {
      if (seguros.size > 60 || !daParaSegurar(n)) continue;
      const props = trocou(n, recentes.get(n)?.style ?? '');
      if (props.length && prender(n, valoresDe(n, props))) seguros.add(n); else teimosos.add(n);
    }
  }
  const daParaSegurar = (n) => !desloca && !recicla && !presos.has(n) && !teimosos.has(n) && n.isConnected && !!n.style && naTela(n.getBoundingClientRect());

  function prender(n, valores) {
    const deu = regra(n, 'data-pi-preso', valores);
    if (deu) presos.add(n);
    return deu;
  }

  function soltar(n) {
    presos.delete(n);
    n.removeAttribute('data-pi-preso');
  }

  /** Efeito feito só com CSS e preso à rolagem da página: quem saiu na foto para no ponto em que saiu. */
  function congelarEfeitos() {
    if (!globalThis.ScrollTimeline) return;
    for (const raiz of [document, ...folhas.keys()]) for (const a of raiz.getAnimations?.() || []) {
      if (!(a.timeline instanceof ScrollTimeline) || pausadas.includes(a) || !naTela(a.effect?.target?.getBoundingClientRect() || {})) continue;
      try {
        const ponto = a.currentTime;
        a.pause();
        a.currentTime = ponto;
        pausadas.push(a);
      } catch { /* animação que não aceita: deixa correr */ }
    }
  }

  // ---------- esperar o que ainda está chegando ----------

  function observar(raiz) {
    observador?.observe(raiz, { childList: true, subtree: true, attributes: true, attributeOldValue: true, characterData: true });
  }

  /**
   * Relógio e carrossel mudam sem ninguém rolar: não dá para esperar que parem. Já quem reage à
   * rolagem muda umas poucas vezes a cada parada, e esse precisa ser esperado sempre. Quem provou uma
   * vez que não para (`nunca`) fica marcado até o fim.
   */
  function naoPara(n, agora, prazo) {
    let h = inquietos.get(n);
    if (!h) inquietos.set(n, h = { desde: agora, vezes: 0, ultima: 0, paradas });
    if (h.ultima !== agora) h.vezes++;
    h.ultima = agora;
    return h.vezes > 12 && agora - h.desde > prazo && h.vezes > 4 * (paradas - h.paradas + 1);
  }

  /** Desenho animado em que cada peça se mexe pouco, mas o conjunto nunca para: vale o conjunto. */
  function regiaoInquieta(n, agora, prazo) {
    let p = n.parentElement;
    for (let i = 0; p && i < 4; i++, p = p.parentElement) {
      const r = p.getBoundingClientRect();
      if (r.width * r.height > innerWidth * innerHeight * 0.6) return false;
      if (naoPara(p, agora, prazo)) return true;
    }
    return false;
  }

  const FIGURA = 'img,svg,picture,video,canvas';
  const temConteudo = (n) => !!n.textContent.trim() || n.matches(FIGURA) || !!n.querySelector(FIGURA);
  /** Quanto conteúdo há aqui: as letras, e cada figura vale por um punhado delas. */
  const peso = (n) => n.textContent.trim().length + 40 * (n.matches(FIGURA) + n.querySelectorAll(FIGURA).length);
  const retrato = (n) => peso(n) + n.textContent.trim().slice(0, 300);
  /** Script, folha de estilo, comentário e espaço em branco entram e saem sem mudar a imagem. */
  const seVe = (n) => (n.nodeType === 1 ? !/^(script|style|link|meta|template|noscript)$/.test(n.localName) : n.nodeType === 3 && !!n.data.trim());
  const soElementos = (lista) => [...lista].filter((n) => n.nodeType === 1 && seVe(n));
  const tipoDe = (n) => n.localName + ' ' + n.getAttribute('class');
  /** Quadro de anúncio ou de outro site: o que acontece dentro dele não passa por aqui. */
  const soQuadro = (n) => n.localName === 'iframe' || (!!n.querySelector('iframe') && !temConteudo(n));
  const novato = (n) => {
    for (let i = 0; n && i < 6; i++, n = n.parentElement) if (novatos.has(n)) return true;
    return false;
  };

  /** Tirou de um lado e pôs do outro, no mesmo lugar, em paradas diferentes: é lista que recicla as linhas. */
  function contarTrocas(onde, { novos, criados, tirados }, agora) {
    let t = trocas.get(onde);
    if (!t) trocas.set(onde, t = { novos: 0, paradas: new Set(), recicla: false, tipos: new Map(), cruas: new Set(), presa: new Set() });
    t.novos += novos;
    if (tirados.length) t.paradas.add(paradas);
    const entraram = criados.filter((n) => n.isConnected), sairam = tirados.filter((n) => !n.isConnected);
    anotarLinhas(t, entraram, agora);
    const lugares = new Map(sairam.length ? entraram.slice(0, 200).map((n) => [lugarDe(n), n]) : []);
    for (const n of sairam) {
      const l = linhas.get(n), nova = l && lugares.get(l.lugar), outra = linhas.get(nova), diferente = outra && retrato(nova) !== retrato(n);
      if (outra && temConteudo(nova) && (l.mudou || diferente)) {
        // Entrou outra no lugar dela: é a mesma linha e, se veio diferente, é porque o conteúdo chegou.
        Object.assign(outra, l);
        if (diferente) encheu(nova, outra, agora);
      } else if (l?.vista === paradas && !l.mudou && !entraram.length) {
        l.tipo.espera = 0; // enfeite: apareceu e sumiu sem ninguém rolar
      } else if (l ? l.foto === 'cedo' && !l.mudou : !t.recicla) {
        t.cruas.add(l ? l.tipo : tipoNa(t, n));
      }
    }
    if (t.novos > 3 && t.paradas.size > 1) recicla = t.recicla = true;
  }

  /*
   * Muita lista dessas cria a linha crua, cinza ou com um "carregando", e só a preenche depois. A foto espera por ela,
   * pelo tempo que as do mesmo tipo costumam levar. De cada linha se anota:
   *   vista: a última parada em que estava à vista;        saiu: a última foto em que apareceu ainda crua;
   *   mudou: quando encheu;                                lugar: onde fica na página;
   *   foto: a foto dela, crua, foi aceita. Foi 'cedo' se ainda não se sabia que linhas desse tipo enchem.
   */
  function anotarLinhas(t, novas, agora, nasceram = true) {
    for (const n of novas.slice(0, 200)) {
      if (!linhas.get(n)?.mudou) linhas.set(n, { lista: t, tipo: tipoNa(t, n), nasceu: agora, nasceram, mudou: 0, vista: -1, saiu: -1, foto: '' });
    }
  }

  function tipoNa(t, n) {
    const vazia = !temConteudo(n), nome = tipoDe(n) + (vazia ? ' vazia' : '');
    if (!t.tipos.has(nome)) t.tipos.set(nome, { vazia, viva: false, encheram: 0, demora: 0, espera: 1500, falhou: 0 });
    return t.tipos.get(nome);
  }

  const lugarDe = (n, r = n.getBoundingClientRect()) => Math.round(r.top + posicao().y) + ' ' + Math.round(r.left);
  /** A que nasce vazia e ganha conteúdo não deixa dúvida. A que já nasce com algo escrito, só se todas elas mudarem logo depois. */
  const enche = (tipo) => !tipo.viva && (tipo.vazia ? tipo.demora > 0 : tipo.encheram > 3 && tipo.espera > 0);
  const outraFoto = (n, l) => devendo.set(n, { linha: true, chegou: () => l.lista.recicla && (l.tipo.vazia || enche(l.tipo)) });

  /** A linha mudou. Da primeira vez é o conteúdo chegando, e esse é o tempo que a lista leva para preencher as desse tipo. */
  function encheu(n, l, agora) {
    const { tipo } = l, idade = agora - l.nasceu;
    if (l.mudou) {
      // Já nasceu escrita, mudou, e continua mudando: é cotação, placar, relógio. Esperar por ela não adianta.
      if (agora - l.mudou > 100 && !tipo.vazia) tipo.viva = true;
      return;
    }
    l.mudou = agora;
    if (idade > 8 && idade < 3000) {
      tipo.encheram++;
      tipo.demora = Math.max(idade, tipo.demora * 0.9);
    }
    if (l.foto) outraFoto(n, l);
  }

  function preencheu(n, agora) {
    for (let i = 0; n && i < 12; i++, n = pai(n)) {
      const l = linhas.get(n);
      if (l && (l.mudou || temConteudo(n))) encheu(n, l, agora);
    }
  }

  /** A captura recomeçou: a volta ao alto refez as linhas das listas, e sem ninguém olhando. O que se sabia delas ainda vale. */
  function relerListas() {
    linhas = new Map();
    for (const [onde, t] of trocas) {
      if (!onde.isConnected) trocas.delete(onde);
      else if (t.recicla ||= t.paradas.size > 0) anotarLinhas(t, soElementos(onde.children), performance.now(), false);
      t.cruas.clear();
    }
  }

  /**
   * Quantas linhas novas à vista a lista ainda vai preencher. Elas têm o tempo que as outras do mesmo tipo costumam levar.
   * A crua tem até um segundo e meio, até a primeira vez que uma delas ficar como nasceu: aí há linha que é assim mesmo.
   */
  function porEncher() {
    const agora = performance.now();
    let quantas = 0;
    for (const [n, l] of linhas) {
      const { tipo, lista } = l, idade = agora - l.nasceu;
      if (!n.isConnected || idade > 6000) {
        linhas.delete(n);
        continue;
      }
      const r = n.getBoundingClientRect();
      l.lugar = lugarDe(n, r);
      if (!naTela(r) || (l.vista !== paradas && !estaAVista(n, r))) continue;
      l.vista = paradas;
      // Lista que se refaz sem parar nunca fica pronta: depois de duas telas perdidas nisso, ninguém mais espera por ela.
      if (!lista.recicla || lista.presa.size > 1 || tipo.viva || l.mudou || l.desistiu) continue;
      const crua = tipo.vazia || enche(tipo), costuma = tipo.demora && tipo.demora * 1.3 + 40;
      const prazo = crua ? Math.max(tipo.espera, costuma) : costuma;
      if (idade < prazo) {
        quantas++;
        if (agora - rolou > 4500) lista.presa.add(paradas);
      } else if (prazo) {
        l.desistiu = true;
        if (tipo.vazia) devendo.set(n, { linha: true, chegou: () => temConteudo(n) });
        else if (tipo.falhou !== paradas) {
          tipo.falhou = paradas;
          tipo.demora *= 0.5;
        }
        if (crua && l.nasceram) tipo.espera = 0;
      }
    }
    return quantas;
  }

  function anotarMutacoes(lista) {
    const agora = performance.now(), saiu = new Set();
    for (const m of lista) for (const t of soElementos(m.removedNodes)) {
      const p = saiu.size < 200 && peso(t);
      if (!p) continue;
      saiu.add(retrato(t));
      saido.set(m.target, (saido.get(m.target) || 0) + p);
    }
    let olhadas = 0, acrescentou = false;
    const mexidos = new Map();    // onde entraram e saíram elementos → quais
    const reescritos = new Map(); // elemento → { atributo: voltou ao valor que tinha? }
    for (const m of lista) {
      const letras = m.type === 'characterData';
      const n = letras ? m.target.parentElement : m.target;
      if (!n || n === escudo || (n === RAIZ && m.attributeName === 'style') || m.attributeName?.startsWith('data-pi')) continue;
      if (m.attributeName === 'style' && presos.has(n)) continue; // o site continua mexendo, mas a tela não muda
      if (/^(style|class)$/.test(m.attributeName)) {
        for (const mapa of [antigos, recentes]) {
          if (mapa && !mapa.has(n)) mapa.set(n, {});
          if (mapa) mapa.get(n)[m.attributeName] ??= m.oldValue || '';
        }
      }
      if (m.type === 'attributes') {
        // Muito site põe a mesma classe de novo a cada rolagem: a página avisa que mudou, mas nada mudou.
        if (!reescritos.has(n)) reescritos.set(n, {});
        if (reescritos.get(n)[m.attributeName] ??= m.oldValue === n.getAttribute(m.attributeName)) continue;
      }
      if (m.type === 'childList') {
        if (m.addedNodes[0] === escudo) continue;
        mudouArvore = true;
      }
      if (!letras) precisaVarrer = true;
      mexeram = agora;
      if (m.type === 'childList' && ![...m.addedNodes, ...m.removedNodes].some(seVe)) continue;
      if (m.type !== 'attributes' && trocados.size < 200) trocados.add(n);
      const criados = soElementos(m.addedNodes);
      for (const a of criados) novatos.add(a);
      // Jogou fora e criou de novo a mesma coisa? Para a imagem, nada mudou.
      const novos = saiu.size ? criados.filter((a) => !saiu.has(retrato(a))) : criados;
      if (m.type !== 'attributes') preencheu(n, agora);
      if (m.type === 'childList') {
        if (!mexidos.has(n)) mexidos.set(n, { novos: 0, criados: [], tirados: [] });
        const t = mexidos.get(n);
        t.novos += novos.length;
        for (const a of criados) t.criados.push(a);
        for (const a of soElementos(m.removedNodes)) t.tirados.push(a);
      }
      acrescentou ||= !!novos[0]?.previousElementSibling;
      if (olhadas > 60 || n.closest('[data-pi-marca="oculto"],[data-pi-marca="casca"]')) continue;
      // Número que sobe sozinho até o valor final merece mais paciência do que um carrossel.
      const prazo = letras || (m.type === 'childList' && !n.childElementCount) ? 2800 : 1200;
      if (inquietos.get(n)?.nunca || naoPara(n, agora, prazo)) {
        inquietos.get(n).nunca = true;
        if (m.attributeName === 'style') agitados.add(n);
        continue;
      }
      if (!novos.length && regiaoInquieta(n, agora, prazo)) {
        if (m.attributeName === 'style') agitados.add(n);
        continue;
      }
      if (criados.length && !novos.length) {
        if (naTela(n.getBoundingClientRect())) mutacao = agora;
        continue;
      }
      const conteudo = letras || m.type === 'childList' || /^(src|srcset|poster)$/.test(m.attributeName);
      // Medidor de audiência adora pendurar etiquetas (data-isto, data-aquilo) no que acabou de entrar.
      const aparencia = conteudo || /^(class|style|hidden)$/.test(m.attributeName);
      // Lugar vazio, ou com um aviso de "carregando", que acabou de receber conteúdo. Carrossel que troca um cartão por outro não conta.
      const veio = novos.length ? novos.reduce((s, a) => s + peso(a), 0) : m.addedNodes.length && !m.removedNodes.length ? peso(n) : 0;
      const enchendo = veio > 3 * (saido.get(n) || 0);
      // Quando entrou conteúdo novo, importa onde ele entrou; senão, onde está quem mudou.
      for (const a of novos.length ? novos.slice(0, 20) : m.removedNodes.length && !m.addedNodes.length ? [] : [n]) {
        olhadas++;
        const r = a.getBoundingClientRect(), aVista = naTela(r);
        if (aVista) {
          mutacao = agora;
          if (!soQuadro(a)) {
            if (conteudo) chegada = agora;
            // Classe que muda na imagem é enfeite de quando ela termina de chegar, e disso `pendencias` já cuida.
            if (novos.length || (aparencia && (conteudo || n.localName !== 'img') && novato(n))) entrada = agora;
          }
        }
        if (mudancas.length > 200 || desloca || (!enchendo && (r.width < 2 || r.height < 2)) || a.closest('[data-pi-marca]') || estilo(a).position === 'fixed') continue;
        mudancas.push({ a, onde: n, aVista, conteudo, enchendo, quando: agora });
      }
      // Só saiu coisa: muda a tela se o que sobrou se moveu, e disso as âncoras dão conta.
      if (m.removedNodes.length && !novos.length && naTela(n.getBoundingClientRect())) mutacao = agora;
    }
    for (const [onde, t] of mexidos) contarTrocas(onde, t, agora);
    const antes = maximo;
    if (acrescentou && marcarMaximo().max > antes + innerHeight * 0.5) {
      cresce = true;
      for (const m of mudancas) if (m.quando === agora) m.lote = true;
    }
  }

  function marcarMaximo() {
    const p = posicao();
    maximo = p.max;
    return p;
  }

  /** Chegou o que não tinha chegado a tempo? A foto dele saiu em branco. */
  function cobrarDevendo() {
    // Antes de se saber que a lista é assim, linhas foram cruas para a imagem e saíram da página: refaz desde o começo dela.
    for (const [onde, t] of trocas) {
      if (!t.recicla || !onde.isConnected || ![...t.cruas].some(enche)) continue;
      t.cruas.clear();
      mudancas.push({ a: onde, onde, conteudo: true, enchendo: true, avulsa: true, quando: performance.now() });
    }
    for (const [n, d] of devendo) {
      if (n.isConnected && !d.chegou()) continue;
      devendo.delete(n);
      if (!n.isConnected) continue;
      d.aoChegar?.();
      const quadro = n.localName === 'iframe';
      mudancas.push({ a: n, onde: quadro ? n : null, conteudo: true, enchendo: true, avulsa: !!(d.imagem || d.linha), quadro, quando: performance.now() });
    }
  }

  const NADA = 1e9;

  /**
   * Algo mudou dentro do que já foi fotografado? Então a imagem pode ter a versão antiga desse pedaço.
   * Devolve a primeira linha da imagem em cada caso:
   *   vista: ainda aparece inteiro na tela de agora, e quem tira a dúvida é a comparação das duas fotos;
   *   cheia: lugar vazio que se encheu, e já passou. Os de `vazios` ainda precisam de uma olhada na imagem,
   *     e o que entrou junto no mesmo lugar conta como um só;
   *   resto: outro conteúdo que mudou nas duas últimas telas. Bloco que só se esconde ao sair da tela não conta.
   */
  function mudouDepois(noFim = false) {
    cobrarDevendo();
    const lista = mudancas, agora = performance.now(), g = regiao(), { y } = posicao(), perto = vistoAte - 2 * g.h;
    const tarde = { vista: NADA, cheia: NADA, resto: NADA, vazios: [], lote: false, ensina: false, ha: 0 };
    const lugares = new Map();
    let mapa = null;
    mudancas = [];
    for (const m of lista) {
      if (!m.a.isConnected) continue;
      const r = m.a.getBoundingClientRect();
      if (m.enchendo && r.width * r.height < 2000 && !m.avulsa) {
        if (agora - m.quando < 5000) mudancas.push(m); // ainda sem tamanho: a imagem de dentro não chegou
        continue;
      }
      const encheu = m.avulsa || m.quadro || (m.enchendo && !recicla && !soQuadro(m.a) && temConteudo(m.a));
      if (!encheu && (noFim || saltou || !(m.aVista || m.conteudo))) continue;
      if (r.width < 2 || r.height < 2 || estilo(m.a).opacity < 0.1) continue;
      mapa ??= trilho.filter((a) => a.n.isConnected).map((a) => ({ a, ponto: noConteudo(a.n, a.n.getBoundingClientRect().top, g, y) })).sort((p, q) => p.ponto - q.ponto);
      const topo = noConteudo(m.a, r.top, g, y), linha = Math.max(0, linhaDe(topo, mapa));
      if (linha >= vistoAte - 1 || (!encheu && linha + r.height <= perto)) continue;
      const caso = !noFim && naTela(r) && noConteudo(m.a, r.top, g, 0) > -1 ? 'vista' : encheu ? 'cheia' : 'resto';
      if (caso === 'cheia' && !m.lote && !m.avulsa) {
        // `coube`: não empurrou o que vem depois, então ocupa na imagem o mesmo lugar que ocupa agora.
        const andou = topo - linhaDe(topo, mapa), abaixo = andouEm(mapa.filter((a) => a.ponto >= topo + r.height - 1).slice(0, 8));
        const x = r.left + ladoDe(m.a), l = lugares.get(m.onde) || { x, linha, direita: 0, pe: 0, ha: 0, coube: true };
        lugares.set(m.onde, {
          x: Math.min(l.x, x), linha: Math.min(l.linha, linha), direita: Math.max(l.direita, x + r.width), pe: Math.max(l.pe, linha + r.height),
          ha: Math.max(l.ha, agora - m.quando), coube: l.coube && abaixo !== null && Math.abs(abaixo - andou) <= 0.75
        });
        continue;
      }
      if (caso === 'cheia' && linha < tarde.cheia) tarde.lote = !!m.lote;
      tarde[caso] = Math.min(tarde[caso], caso === 'cheia' ? linha : Math.max(linha, perto));
      tarde.ha = Math.max(tarde.ha, agora - m.quando);
    }
    tarde.vazios = [...lugares.values()];
    return tarde.vazios.length || Math.min(tarde.vista, tarde.cheia, tarde.resto) < NADA ? tarde : null;
  }

  /** A foto valeu, e a imagem está pronta até a linha `ate`. */
  function aceitar(ate) {
    ancoras = novas;
    desvio = andado;
    trilho = [...trilho, ...novas].sort((a, b) => a.linha - b.linha).slice(-400);
    vistoAte = ate;
    saltou = correu;
    correu = false;
    antigos = recentes;
    trocados = new Set();
    for (const [n, l] of linhas) {
      if (l.saiu !== conferida) continue;
      l.foto = enche(l.tipo) ? 'sabendo' : 'cedo';
      if (l.mudou) outraFoto(n, l);
    }
  }

  const perdidas = () => [...devendo].filter(([n, d]) => d.imagem && n.isConnected).length;

  /** No fim da página: ficou para trás algum pedaço que só se completou depois da foto? */
  function conferir(ate) {
    if (ate !== null) aceitar(ate);
    abrirEscudo(true);
    const velha = barraNoAlto(true);
    abrirEscudo(false);
    return { tarde: velha ? refazerDe(0) : mudouDepois(true), perdidas: perdidas() };
  }

  /** O que já está na imagem desta linha em diante ficou velho. */
  const refazerDe = (linha) => ({ vista: NADA, cheia: linha, resto: NADA, vazios: [], lote: true, ensina: false, ha: 0 });

  /** A captura vai refazer a imagem a partir desta linha. Devolve onde ela está na página agora. */
  function retomar(linha) {
    trilho = trilho.filter((a) => a.linha < linha);
    ancoras = trilho.slice(-14);
    vistoAte = linha;
    antigos = null; // a foto que vale agora é outra, e dela não guardamos os estilos
    desvio = andado = quantoAndou(ancoras, ancoras.at(-1)?.andado ?? 0);
    return linha + andado;
  }

  /**
   * Blocos que o site só mostra quando chegam à tela. Perto do alto da tela o site já deveria ter
   * mostrado, e vale esperar. Mais para baixo ele pode estar aguardando a pessoa rolar mais: a foto
   * é cortada antes do bloco, e a próxima começa nele. Quem não aparece nem assim perde a vez, e
   * depois de dois o site perde o crédito.
   */
  function aSurgir(desistir) {
    const g = regiao(), p = posicao(), agora = performance.now();
    let surgindo = 0, corte = null;
    if (desloca || quebradas > 1 + surgiram / 2) return { surgindo, corte, guardados: 0 };
    for (const [n, antes] of invisiveis) {
      const cs = n.isConnected && estilo(n);
      if (!cs) { invisiveis.delete(n); continue; }
      const nitidez = cs.visibility === 'hidden' ? 0 : Number(cs.opacity);
      const parou = nitidez > 0.98 || (nitidez > 0.1 && nitidez === antes.nitidez && agora - antes.quando > 60);
      if (nitidez !== antes.nitidez) { antes.nitidez = nitidez; antes.quando = agora; }
      if (parou) { invisiveis.delete(n); surgiram++; aparece.set(antes.tipo, true); continue; }
      const r = n.getBoundingClientRect(), dy = n.ownerDocument === document ? 0 : g.y;
      if (r.width < 40 || r.height < 20) continue;
      const topo = r.top + dy - g.y, visivel = Math.min(topo + r.height, g.h) - Math.max(topo, 0);
      if (visivel < 8) continue;
      const comecou = nitidez > 0.02, certo = topo < g.h * 0.3 || p.y >= p.max - 1;
      const pouco = visivel < Math.min(r.height, g.h) * 0.3;
      // Quem mostra blocos ao rolar mexe em alguma coisa logo que a pessoa chega. Nada se mexeu? Então espera menos.
      const prazo = comecou ? 2800 : certo ? (mutacao < rolou ? 500 : surgiram ? 1500 : 900) : pouco ? 0 : 300;
      if (!desistir && agora - rolou < prazo) surgindo++;
      else if (comecou || certo) {
        invisiveis.delete(n);
        desistidos.add(n);
        devendo.set(n, {
          chegou: () => estilo(n).visibility !== 'hidden' && estilo(n).opacity >= 0.9,
          aoChegar: () => { aparece.set(antes.tipo, true); quebradas--; surgiram++; } // o tipo dele merece espera
        });
        quebradas++;
        if (aparece.get(antes.tipo)) continue;
        aparece.set(antes.tipo, false);
        for (const [outro, { tipo }] of invisiveis) if (tipo === antes.tipo) invisiveis.delete(outro);
      }
      else if (corte === null || topo < corte) corte = topo;
    }
    return { surgindo, corte, guardados: invisiveis.size };
  }

  function anotarFundo(n, valor) {
    for (const m of valor.matchAll(/url\("(https?:[^"]+)"\)/g)) if (!fundos.has(m[1])) fundos.set(m[1], { n, img: null, chegou: false });
  }

  /**
   * O elemento está mesmo à vista neste ponto? A versão escondida de uma imagem (tema escuro, celular) e a
   * que está fora da janela do carrossel nunca são baixadas: esperar por elas seria perder tempo.
   */
  function estaAVista(n, r) {
    if (!n.getClientRects().length || estilo(n).visibility === 'hidden') return false;
    let x0 = Math.max(0, r.left), x1 = Math.min(innerWidth, r.right), y0 = r.top, y1 = r.bottom;
    for (let p = pai(n); p && p !== document.body && p !== RAIZ && x0 <= x1 && y0 <= y1; p = pai(p)) {
      const cs = estilo(p), corte = cs.clipPath.match(/^inset\((.+?)( round .+)?\)$/);
      if (cs.overflowX === 'visible' && cs.overflowY === 'visible' && !corte) continue;
      const c = p.getBoundingClientRect();
      if (corte) {
        const px = (v, total) => (v.endsWith('%') ? total / 100 : 1) * parseFloat(v) || 0;
        const [cima, direita = cima, baixo = cima, esquerda = direita] = corte[1].split(' ');
        x0 = Math.max(x0, c.left + px(esquerda, c.width));
        x1 = Math.min(x1, c.right - px(direita, c.width));
        y0 = Math.max(y0, c.top + px(cima, c.height));
        y1 = Math.min(y1, c.bottom - px(baixo, c.height));
      }
      if (cs.overflowX !== 'visible') { x0 = Math.max(x0, c.left); x1 = Math.min(x1, c.right); }
      if (cs.overflowY !== 'visible') { y0 = Math.max(y0, c.top); y1 = Math.min(y1, c.bottom); }
    }
    // Largura zero ainda conta: é imagem sem medida, que só ganha tamanho quando chega.
    return (x0 < x1 || r.width === 0) && x0 <= x1 && (y0 < y1 || r.height === 0) && y0 <= y1;
  }

  /**
   * Quadro de outro site (vídeo, mapa, anúncio) se desenha à parte, e só depois de entrar na tela. O lugar já está
   * aberto, e o que há dentro ainda leva um instante: a foto tirada antes sai com um buraco, e ninguém avisa.
   */
  function pintando(n) {
    const agora = performance.now();
    let ate = pinturas.get(n);
    if (!ate) pinturas.set(n, ate = agora + (ate === 0 ? 400 : 250));
    return agora < ate;
  }

  const deOutroSite = (n, r) => r.width > 80 && r.height > 40 && (pinturas.has(n) || !n.contentDocument) && estaAVista(n, r);

  /**
   * Imagens visíveis que ainda não chegaram. "prometidas" são as que o site preenche por script (as que já têm
   * o lugar reservado e nem endereço têm ainda também contam), e os quadros que ele só mostra depois de prontos;
   * "pintando", os quadros de outro site que acabaram de entrar na tela; "adiante", o que só aparece quando a pessoa
   * rolar até lá: imagens que o site deixou para depois e quadros de outro site. "desenha": há uma tela desenhada
   * por script (canvas) grande à vista, e o que muda nela ninguém avisa.
   */
  function pendencias(desistir) {
    let faltam = 0, prometidas = 0, pintam = 0, pedidos = 0, adiante = 0, desenha = false;
    const desistirDe = (n, onde, imagem) => {
      desistidos.add(n);
      if (n.localName !== 'iframe') devendo.set(onde, { imagem, chegou: () => n.complete && n.naturalWidth > 1 });
      else if (!imagem) devendo.set(n, { chegou: () => estilo(n).opacity >= 0.9 });
    };
    const falta = (n, onde = n) => {
      if (desistidos.has(n)) return;
      if (desistir) desistirDe(n, onde, true); else faltam++;
    };
    for (const n of elementos()) {
      const nome = n.localName;
      if (nome === 'canvas') desenha ||= areaVisivel(n).area > innerWidth * innerHeight * 0.3;
      if (nome !== 'img' && nome !== 'iframe') continue;
      const r = n.getBoundingClientRect(), prometida = nome === 'img' && n.naturalWidth <= 1 && !/^https?:/.test(n.currentSrc) &&
        (PROMESSAS.some((a) => n.getAttribute(a)) || (!n.getAttribute('src') && r.width > 40 && r.height > 40 && estilo(n).backgroundImage === 'none'));
      const carregando = nome === 'img' && !n.complete && !!(n.currentSrc || n.src);
      const oculto = nome === 'iframe' && r.width > 80 && estilo(n).opacity < 0.1;
      if (oculto) pinturas.set(n, 0);
      if (r.bottom <= -40 || r.top >= innerHeight + 40) {
        if (r.top > 0 && (prometida || carregando) && estaAVista(n, r)) adiante++;
        // Um quadro só já vale a passada rápida pela página: ele começa a se desenhar, e a buscar o que falta, antes da foto.
        else if (r.top > 0 && nome === 'iframe' && !pinturas.has(n) && deOutroSite(n, r)) adiante += 2;
        continue;
      }
      if (nome === 'iframe' && !oculto) {
        if (r.bottom > 0 && r.top < innerHeight && deOutroSite(n, r) && pintando(n)) pintam++;
        // O navegador só registra o carregamento do quadro quando ele termina, e só então ele começa a se desenhar.
        if (r.width > 80 && r.height > 40 && /^https?:/.test(n.src) && !performance.getEntriesByName(n.src).length &&
          performance.getEntriesByType('resource').length < 240 && !desistidos.has(n) && estaAVista(n, r)) {
          pinturas.set(n, 0);
          falta(n);
        }
      } else if (carregando) {
        if (!desistidos.has(n) && estaAVista(n, r)) falta(n);
      } else if ((prometida || oculto) && !desistidos.has(n) && estaAVista(n, r)) {
        if (desistir) desistirDe(n, n, false); else prometidas++;
      }
    }
    for (const [url, f] of fundos) {
      if (f.chegou || !f.n.isConnected || !naTela(f.n.getBoundingClientRect())) continue;
      // O navegador só registra um arquivo quando ele termina de chegar. A lista dele tem limite: quando
      // enche, quem conta é uma cópia nossa, que reaproveita o pedido que a página já fez.
      f.chegou = !!f.img?.complete || performance.getEntriesByName(url).length > 0;
      if (f.chegou) continue;
      if (!f.img) {
        if (++pedidos > 30) break;
        f.img = new Image();
        f.img.src = url;
        if (f.img.complete) continue;
      }
      falta(f.img, f.n);
    }
    return { faltam, prometidas, pintando: pintam, adiante, desenha, porEncher: porEncher(), letras: document.fonts?.status === 'loading' };
  }

  /**
   * Leva as animações ao fim (as que têm fim) e congela as infinitas e os vídeos de fundo, para não aparecer a emenda.
   * Quem guarda o estado final precisa de um quadro para ser desenhado: se antes disso alguém pergunta o que há em um
   * ponto da tela, o Chrome dá o desenho por feito, e a peça fica invisível.
   */
  function acalmarAnimacoes() {
    for (const raiz of [document, ...folhas.keys(), ...(alvo.quadro ? [alvo.doc] : [])]) {
      for (const v of raiz.querySelectorAll('video')) {
        // Velocidade zero, e não pausa: muitos sites mostram um botão por cima do vídeo pausado.
        if (v.paused || !(v.muted || !v.volume) || !v.playbackRate) continue;
        videos.push([v, v.playbackRate]);
        v.playbackRate = 0;
      }
      for (const a of raiz.getAnimations?.() || []) {
        try {
          if (globalThis.ViewTimeline && a.timeline instanceof ViewTimeline) {
            // Animação presa à rolagem: congela como se o elemento estivesse no meio da tela.
            if (!pausadas.includes(a)) { a.pause(); a.currentTime = CSS.percent(50); pausadas.push(a); }
          } else if (a.playState === 'running' && !(globalThis.ScrollTimeline && a.timeline instanceof ScrollTimeline)) {
            if (a.effect?.getComputedTiming().endTime === Infinity) { a.pause(); pausadas.push(a); continue; }
            a.finish();
            if (porDesenhar || (a.effect?.getComputedTiming().progress ?? null) === null) continue;
            porDesenhar = true;
            requestAnimationFrame(() => { porDesenhar = false; });
          }
        } catch { /* animação que não aceita: deixa correr */ }
      }
    }
  }

  // ---------- âncoras: descobrem se o conteúdo mudou de lugar entre uma foto e outra ----------

  const assinatura = (n) => n.localName + (n.src || '') + (n.childElementCount < 8 ? n.textContent.slice(0, 80) : n.childElementCount);

  /** Quanto os transform em volta empurram o elemento para baixo. null: ele está preso na janela. */
  function empurrao(n) {
    let t = 0;
    for (let p = n; p && p !== alvo.el && p !== RAIZ; p = pai(p)) {
      const cs = estilo(p);
      if (cs.position === 'fixed' && presoNaJanela(p)) return null;
      if (cs.transform !== 'none') t += new DOMMatrixReadOnly(cs.transform).f;
      if (cs.translate && cs.translate !== 'none') t += parseFloat(cs.translate.split(' ')[1]) || 0;
    }
    return t;
  }

  /** Altura de um ponto da tela dentro do conteúdo que rola, em px CSS. */
  const noConteudo = (n, topo, g, y) => topo - (n.ownerDocument === document ? g.y : 0) + y;
  /** O que somar à distância da esquerda para ela valer na imagem inteira. */
  const ladoDe = (n) => (n.ownerDocument === document ? posicao().x : alvo.quadro.getBoundingClientRect().left + alvo.quadro.clientLeft);

  function lancarAncoras() {
    const g = regiao(), y = posicao().y, lista = [], vistos = new Set();
    for (const fy of [0.97, 0.9, 0.83, 0.76, 0.6, 0.35]) for (const fx of [0.06, 0.22, 0.4, 0.58, 0.76, 0.94]) {
      if (lista.length >= 14) return lista;
      const n = noPonto(g.x + g.w * fx, g.y + g.h * fy);
      if (!n || vistos.has(n)) continue;
      vistos.add(n);
      const r = n.getBoundingClientRect();
      if (r.height < 2 || r.height > g.h * 1.6) continue;
      const t = empurrao(n);
      if (t !== null) lista.push({ n, t, andado, linha: noConteudo(n, r.top, g, y) - andado, alto: r.height, texto: assinatura(n) });
    }
    return lista;
  }

  /** Quanto cada âncora andou em relação à linha da imagem em que ficou. As que saíram ou trocaram de conteúdo não valem. */
  function medirAncoras(lista) {
    const g = regiao(), y = posicao().y, medidas = [];
    for (const a of lista) {
      if (!a.n.isConnected || assinatura(a.n) !== a.texto) continue;
      const r = a.n.getBoundingClientRect();
      if (r.height < 2) continue;
      const t = empurrao(a.n);
      if (t === null) continue;
      let andou = noConteudo(a.n, r.top, g, y) - a.linha;
      if (Math.abs(t) < 0.5) andou -= t - a.t; // terminou de surgir na tela: é efeito, não mudança de lugar
      medidas.push({ a, andou, alto: r.height, aVista: r.bottom > 0 && r.top < innerHeight });
    }
    return medidas;
  }

  /** O valor em que a maioria concorda. Na dúvida, vale o que já se sabia. */
  function votar(valores, sabido) {
    let melhor = sabido, votos = valores.filter((v) => Math.abs(v - sabido) <= 0.75).length;
    for (const v of valores) {
      const n = valores.filter((w) => Math.abs(w - v) <= 0.75).length;
      if (n > votos) { votos = n; melhor = v; }
    }
    return Math.abs(melhor - sabido) > 0.75 && votos * 2 >= valores.length ? melhor : sabido;
  }

  /** Quantos px CSS a página andou em relação à imagem, pelo que dizem estas âncoras. */
  function quantoAndou(lista, sabido) {
    if (desloca || !lista.length) return sabido;
    const medidas = medirAncoras(lista), aVista = medidas.filter((m) => m.aVista);
    return votar((aVista.length ? aVista : medidas).map((m) => m.andou), sabido);
  }

  const andouEm = (mapa) => (mapa.length ? votar(medirAncoras(mapa.map((m) => m.a)).map((m) => m.andou), desvio) : null);
  /** Em que linha da imagem cai este ponto da página? Quem responde são as âncoras aceitas logo acima dele. */
  const linhaDe = (ponto, mapa) => ponto - (andouEm(mapa.filter((m) => m.ponto <= ponto + 1).slice(-8)) ?? 0);

  /**
   * A página andou mais de meia tela de uma vez: entrou coisa no meio do que já está na imagem.
   * Devolve a linha depois da qual ela entrou, ou null se foi acima de tudo que já fotografamos.
   */
  function ondeEntrou() {
    const medidas = medirAncoras(trilho), iguais = (a, b) => Math.abs(a - b) <= 0.75;
    const primeira = Math.min(...medidas.filter((m) => iguais(m.andou, andado)).map((m) => m.a.linha));
    const antes = medidas.filter((m) => iguais(m.andou, m.a.andado) && m.a.linha <= primeira).at(-1);
    return antes ? Math.min(primeira, antes.a.linha + (Math.abs(antes.alto - antes.a.alto) < 1 ? antes.alto : 0)) : null;
  }

  // ---------- comandos chamados pelo service worker ----------

  const janela = () => ({
    jw: innerWidth, jh: innerHeight, dpr: devicePixelRatio, pinca: window.visualViewport?.scale || 1,
    oculta: document.hidden, cancelar, sumiu: !!alvo && !alvo.el.isConnected
  });

  /** A caixa está na última mensagem? Na conversa montada de baixo para cima, o fim é o zero. */
  const naPonta = ({ el, invertido }) => (invertido ? el.scrollTop > -4 : el.scrollHeight - el.clientHeight - el.scrollTop < 4);

  /** Antes de mexer em qualquer coisa: que tipo de página é esta? `rolagem`: conta também quanto ela tem para rolar. */
  function olhar(rolagem = false) {
    const achado = rolagem ? acharAlvo() : null, el = achado?.el;
    // A barra amarela do Chrome vai encolher a janela, e aí a conversa que estava no fim deixa de estar.
    if (el && naPonta(achado)) abertaNoFim ??= el;
    return { ...janela(), arquivo: document.contentType, chegando: document.readyState === 'loading', titulo: document.title, url: location.href, rola: el ? el.scrollHeight - el.clientHeight : 0 };
  }

  function preparar({ semRolar = false } = {}) {
    ativa = precisaVarrer = true;
    // A captura pode recomeçar do zero nesta mesma página: da tentativa anterior, só vale o que se aprendeu das listas.
    cancelar = correu = saltou = recicla = cresce = acima = false;
    vistoAte = quebradas = surgiram = andado = desvio = 0;
    relerListas();
    saido = new WeakMap();
    entrada = chegada = -1e9;
    antigos = null;
    recentes = new Map();
    trocados = new Set();
    agitados = new Set();
    camadas = new Map();
    cobertas = new Set();
    falsas = [];
    porDesenhar = aceitou = false;
    mudancas = [];
    ancoras = [];
    novas = [];
    trilho = [];
    invisiveis = new Map();
    aparece = new Map();
    RAIZ.setAttribute('data-pi-ativa', '');
    alvo = { tipo: 'documento', el: document.scrollingElement || RAIZ, janela: window, doc: document };
    volta = { jx: scrollX, jy: scrollY };
    destravar();
    alvo = acharAlvo();
    const el = alvo.el, documento = alvo.tipo === 'documento';
    mudouArvore = true;
    marcarMaximo();

    volta.el = documento ? null : el;
    volta.topo = el.scrollTop;
    volta.noFim = naPonta(alvo) || abertaNoFim === el;
    const g = regiao(), a = noPonto(g.x + g.w / 2, g.y + g.h * 0.3);
    // Quem estava no topo volta para o topo; no meio da página, vale o que a pessoa estava vendo.
    if ((documento ? scrollY : Math.abs(el.scrollTop)) > 4 && a && a !== el && a !== RAIZ && a !== document.body) volta.ancora = { n: a, topo: a.getBoundingClientRect().top };

    if (semRolar && documento) {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
      RAIZ.setAttribute('data-pi-desloca', innerWidth - RAIZ.clientWidth > 1 ? 'barra' : 'sem');
      desloca = { y: 0, altura: Math.max(el.scrollHeight, document.body?.scrollHeight || 0), caixa: RAIZ.offsetHeight };
    } else if (!documento) {
      alvo.doc.documentElement.setAttribute('data-pi-ativa', '');
      // Some com a barra de rolagem da caixa, desde que isso não mude a largura do conteúdo.
      const largura = el.clientWidth;
      el.setAttribute('data-pi-rola', 'lisa');
      if (el.clientWidth !== largura) el.setAttribute('data-pi-rola', '');
    }

    observador = new MutationObserver(anotarMutacoes);
    observar(document);
    if (alvo.quadro) observar(alvo.doc);
    for (const s of folhas.keys()) adotar(s);

    // Escudo transparente: o mouse parado sobre a página não acende menus nem botões na foto.
    if (RAIZ.namespaceURI === HTML && document.body?.localName === 'body') {
      escudo = document.createElement('div');
      escudo.style.cssText = 'all:initial!important;position:fixed!important;inset:0!important;z-index:2147483647!important;background:transparent!important;cursor:progress!important';
      RAIZ.appendChild(escudo);
    }
    addEventListener('wheel', travar, { capture: true, passive: false });
    addEventListener('touchmove', travar, { capture: true, passive: false });
    addEventListener('keydown', tecla, true);
    try {
      porta = chrome.runtime.connect({ name: 'pagina' });
      porta.onDisconnect.addListener(restaurar); // a extensão caiu ou foi recarregada
    } catch { /* sem porta a captura funciona igual, só não há a rede de segurança */ }
    return medir();
  }

  function travar(e) { if (e.cancelable) e.preventDefault(); }
  function tecla(e) {
    if (e.key === 'Escape') cancelar = true;
    else if (!TECLAS.has(e.key)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
  }

  function medir() {
    const g = regiao(), p = posicao(), el = alvo.el, documento = alvo.tipo === 'documento';
    const cor = [document.body, RAIZ].filter(Boolean).map((n) => estilo(n).backgroundColor).find(temCor);
    return {
      ...janela(), ...p, regiao: g, tipo: desloca ? 'deslocado' : alvo.tipo,
      larguraJanela: Math.min(innerWidth, RAIZ.clientWidth || innerWidth),
      larguraTotal: documento && !desloca ? Math.max(el.scrollWidth, g.w) : g.w,
      conversa: !documento && p.max > 24 && (volta.noFim || p.max - p.y < 80),
      cortaLados: !documento && el.scrollWidth - el.clientWidth > el.clientWidth * 0.1,
      telaDesenhada: elementos().some((n) => n.localName === 'canvas' && areaVisivel(n).area > innerWidth * innerHeight * 0.3),
      fundo: cor || '#ffffff', quadroAlheio: alvo.quadroAlheio || null
    };
  }

  /**
   * Vai até o ponto pedido, esconde o que sobra e diz se já dá para fotografar.
   * `aceitoAte`: a foto anterior valeu, e a imagem está pronta até essa linha.
   * `espiando`: ainda não é hora da foto, só ver se falta algo. Pula o que pesa em página grande.
   */
  function passo(y, x, fase, aceitoAte, desistir, espiando) {
    if (aceitoAte !== null) { aceitar(aceitoAte); aceitou = true; }
    let entrou = null, camada = null;
    if (!espiando) enquadrar(fase);
    ir(y, x);
    acalmarAnimacoes();
    // Página que não para de animar, ou que proíbe scripts, nunca avisa que desenhou: a espera tem limite.
    const desenhando = !espiando && porDesenhar && performance.now() - (espera ||= performance.now()) < 150;
    if (!espiando && !desenhando) {
      porDesenhar = false;
      espera = 0;
      abrirEscudo(true);
      // Medir com o estilo antigo pode religar a transição do site: por isso as animações vão ao fim outra vez.
      const mexi = prenderEfeitos(aceitou);
      aceitou = false;
      if (arrumarFlutuantes(fase) + mexi) { ir(y, x); acalmarAnimacoes(); }
      segurar();
      andado = quantoAndou(ancoras, desvio);
      if (andado - desvio > regiao().h * 0.5) {
        entrou = ondeEntrou();
        acima ||= entrou === null;
      }
      camada = assentarCamadas();
      if (barraNoAlto()) entrou = 0;
      novas = lancarAncoras();
      abrirEscudo(false);
    }
    const falta = { ...pendencias(desistir), ...aSurgir(desistir) };
    const tarde = entrou === null ? mudouDepois() : refazerDe(entrou);
    conferida = performance.now();
    recentes = new Map();
    agitados = new Set();
    return {
      ...janela(), ...marcarMaximo(), regiao: regiao(), ...falta, andado, tarde, cresce, perdidas: perdidas(),
      sossego: conferida - mutacao, mexida: conferida - mexeram,
      entrou: entrada > rolou, atraso: Math.max(0, entrada - rolou), desdeRolou: conferida - rolou, desdeChegada: conferida - chegada,
      recicla, acima, desenhando, ...camada
    };
  }

  /** Depois da foto: a página ficou parada enquanto a câmera disparava? */
  function depois(daFoto) {
    const falta = pendencias(), agora = performance.now();
    if (daFoto) for (const l of linhas.values()) if (l.vista === paradas && (!l.mudou || l.mudou >= conferida)) l.saiu = conferida;
    congelarEfeitos();
    return { ...janela(), ...marcarMaximo(), ...falta, mexeu: quantoAndou(novas, andado) - andado, mudou: mutacao >= conferida || [...agitados].some(daParaSegurar), sossego: agora - mutacao, mexida: agora - mexeram, desdeChegada: agora - chegada };
  }

  /** Só rola, sem conferir nada: usado para adiantar imagens e para cutucar rolagem infinita. */
  function correr(y) {
    correu = true;
    ir(y);
    return marcarMaximo();
  }

  function restaurar() {
    if (!ativa) return;
    ativa = false;
    observador?.disconnect();
    observador = null;
    removeEventListener('wheel', travar, { capture: true });
    removeEventListener('touchmove', travar, { capture: true });
    removeEventListener('keydown', tecla, true);
    escudo?.remove();
    for (const n of marcados) for (const a of ['marca', 'palco', 'fundo', 'camada', 'before', 'after', 'preso']) n.removeAttribute('data-pi-' + a);
    for (const [s, f] of [...folhas, ...regras]) if (f) s.adoptedStyleSheets = s.adoptedStyleSheets.filter((x) => x !== f);
    for (const a of pausadas) { try { a.play(); } catch { /* já não existe */ } }
    for (const [v, velocidade] of videos) v.playbackRate = velocidade;
    if (desloca) {
      desloca = null;
      RAIZ.style.removeProperty('--pi-desloca');
      if (!RAIZ.getAttribute('style')) RAIZ.removeAttribute('style');
    }
    alvo.doc.documentElement.removeAttribute('data-pi-ativa');
    for (const a of ['data-pi-ativa', 'data-pi-destravada', 'data-pi-desloca']) RAIZ.removeAttribute(a);
    voltarRolagem();
    alvo.el.removeAttribute('data-pi-rola');
    escudo = nos = null;
    marcados = new Set();
    presos = new Set();
    seguros = new Set();
    folhas = new Map();
    regras = new Map();
    pausadas = [];
    videos = [];
    try { porta?.disconnect(); } catch { /* a extensão já caiu */ }
  }

  /** Devolve a pessoa ao ponto exato onde estava, mesmo que a página tenha crescido acima dele. */
  function voltarRolagem() {
    const { jx, jy, el, topo, noFim, ancora } = volta;
    window.scrollTo({ left: jx, top: jy, behavior: 'instant' });
    if (el) el.scrollTo({ top: noFim ? (alvo.invertido ? 0 : el.scrollHeight) : topo, behavior: 'instant' });
    if ((el && noFim) || !ancora?.n.isConnected || estilo(ancora.n).position === 'fixed') return;
    const erro = ancora.n.getBoundingClientRect().top - ancora.topo;
    if (Math.abs(erro) >= 1) (el || window).scrollBy({ top: erro, behavior: 'instant' });
  }

  globalThis.__paginaInteira = { olhar, preparar, medir, passo, depois, conferir, retomar, correr, restaurar };
})();
