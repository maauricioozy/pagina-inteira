// Páginas de teste. Cada uma imita a estrutura de um tipo de site que costuma quebrar extensões de captura.
// `blocos` é a sequência [número, altura] que a captura precisa mostrar inteira, uma vez só e em ordem.
// `marcas` são cores de elementos fixos: quantas vezes cada uma pode aparecer na imagem final.

const TEXTO = 'Um texto comum, com acentuação, para conferir a nitidez das letras depois da emenda. ' +
  'A régua colorida da esquerda carrega o número de cada linha de pixel e denuncia o que faltar ou repetir. ';

export const bloco = (n, h, dentro = '', extra = '') =>
  `<section class="bloco" ${extra} style="height:${h}px"><img class="regua" src="/regua/${n}-${h}.png" style="height:${h}px" alt=""><div class="texto"><h2>Bloco ${n}</h2>${dentro || `<p>${TEXTO.repeat(3)}</p>`}</div></section>`;

const faixa = (n, h, de = 1) => Array.from({ length: n }, (_, i) => [de + i, h]);
const montar = (lista, dentro) => lista.map(([n, h]) => bloco(n, h, dentro?.(n))).join('\n');

const BASE = `*{box-sizing:border-box}body{margin:0;font:16px/1.6 system-ui,sans-serif;color:#1d2733;background:#fff}
.bloco{position:relative;overflow:hidden;border:0;margin:0}
.bloco:nth-of-type(even){background:#f4f7fb}
.regua{position:absolute;left:0;top:0;width:48px;image-rendering:pixelated;display:block}
.texto{padding:20px 30px 0 80px;max-width:760px}.texto h2{margin:0 0 8px}
.marca{position:absolute;right:0;top:0;bottom:0;width:24px}`;

const doc = (titulo, css, corpo, js = '') => `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>${titulo}</title><style>${BASE}${css}</style></head><body>${corpo}${js ? `<script>${js}</script>` : ''}</body></html>`;

// cores das marcas (canto direito da tela)
export const COR = { topo: 'ff00aa', rodape: '00cc88', chat: 'aa00ff', lateral: 'ff8800', secao: '0088ff', fundo: '123456' };
const marca = (cor) => `<i class="marca" style="background:#${COR[cor]}"></i>`;

const TOPO_FIXO = `.topo{position:fixed;left:0;right:0;top:0;height:60px;background:#0f1720;color:#fff;padding:16px 80px;z-index:9}`;
const CAB = `<header class="topo">Cabeçalho fixo${marca('topo')}</header>`;

/**
 * Lista de `n` linhas que só mantém na página as que estão à vista, e mais `folga` de cada lado. Cada linha passa
 * `demora` milissegundos cinza antes de o conteúdo chegar. No endereço: ?demora=250, ?demora=90-400 (varia de uma
 * linha para a outra), ?folga=3, ?aviso=Carregando (o que a linha cinza mostra) e ?troca (a linha pronta é outro elemento,
 * que entra no lugar da cinza).
 */
const virtual = (lista, topo, altura, rola, n, h, q, padrao = '0') => {
  const [de, ate = de] = (q.get('demora') || padrao).split('-').map(Number), atraso = `(${de}+i*137%${ate - de + 1})`, folga = Number(q.get('folga') || 0);
  return `const L=${lista},vivas=new Map();
  function linha(i){let s=document.createElement('section');s.className='bloco'+(${atraso}?' espera':'');s.style.cssText='height:${h}px;transform:translateY('+(i-1)*${h}+'px)';s.innerHTML='${q.get('aviso') || ''}';
    const cheia=()=>{${q.has('troca') ? "if(s.isConnected){const c=s.cloneNode();vivas.set(i,c);s.replaceWith(c);s=c}" : ''}s.classList.remove('espera');s.innerHTML='<img class="regua" src="/regua/'+i+'-${h}.png" style="height:${h}px"><div class="texto"><h2>Linha '+i+'</h2></div>'};
    ${atraso}?setTimeout(cheia,${atraso}):cheia();return s}
  function desenhar(){const de=Math.max(1,Math.floor((${topo})/${h})-${folga}),ate=Math.min(${n},Math.ceil((${topo}+${altura})/${h})+1+${folga});
    for(const [i,s] of vivas)if(i<de||i>ate){s.remove();vivas.delete(i)}
    for(let i=de;i<=ate;i++)if(!vivas.has(i)){const s=linha(i);vivas.set(i,s);L.append(s)}}
  let marcado=false;${rola}.addEventListener('scroll',()=>{if(!marcado){marcado=true;requestAnimationFrame(()=>{marcado=false;desenhar()})}});desenhar();`;
};

/** Leitor de quadrinhos. `espera`: quanto tempo ele passa vazio quando a janela muda de tamanho e ele se refaz. */
const leitor = (espera) => doc('Leitor de quadrinhos', `html,body{height:100%;overflow:hidden}#leitor{height:100vh}.area{height:100%;overflow:auto;position:relative}
  .barra{position:fixed;left:0;right:0;top:0;height:60px;background:#0f1720;color:#fff;padding:16px 80px;z-index:9;transition:transform .2s}.barra.some{transform:translateY(-100%)}
  .conta{position:fixed;left:0;right:0;bottom:0;height:40px;background:#223;color:#fff;padding:8px 80px;z-index:8;visibility:visible}
  .bloco:first-child{margin-top:60px}`,
  `<header class="barra">Leitor${marca('topo')}</header><div id="leitor"></div><div class="conta"><span id="n">1</span> de 12${marca('rodape')}</div>`,
  `const guardadas=[];let area,buscando=false;
  const mostrar=(i)=>{const s=document.createElement('section');s.className='bloco';s.style.height='1150px';s.innerHTML='<img class="regua" style="height:1150px" src="'+guardadas[i]+'"><div class="texto"><h2>Página '+(i+1)+'</h2></div>';area.append(s)};
  async function buscar(){if(buscando)return;buscando=true;
    while(guardadas.length<12&&area.scrollHeight-area.scrollTop-area.clientHeight<2600){
      const i=guardadas.length,r=await fetch('/regua/'+(i+1)+'-1150.png?atraso='+(i?300:0));guardadas.push(URL.createObjectURL(await r.blob()));mostrar(i)}
    buscando=false}
  function montar(){area=document.createElement('div');area.className='area';document.querySelector('#leitor').replaceChildren(area);document.querySelector('.barra').classList.remove('some');guardadas.forEach((_,i)=>mostrar(i));
    let antes=0;area.addEventListener('scroll',()=>{const y=area.scrollTop,fim=y>area.scrollHeight-area.clientHeight-4;
      document.querySelector('.barra').classList.toggle('some',y>antes&&!fim);antes=y;document.querySelector('#n').textContent=Math.min(12,1+Math.floor((y+400)/1150));buscar()});buscar()}
  let relogio;addEventListener('resize',()=>{clearTimeout(relogio);relogio=setTimeout(()=>{if(${espera})document.querySelector('#leitor').textContent='Carregando';setTimeout(montar,${espera})},350)});montar();`);

/** Barra do alto que nasce atrás da capa. `chegada`: o que a traz para a frente, já com a animação de entrada. */
const coberta = (chegada) => doc('Barra atrás da capa', `${TOPO_FIXO}.topo{z-index:1}.topo.pronta{z-index:9;animation:desce .6s .15s both}@keyframes desce{from{opacity:0;transform:translateY(-20px)}}
  .capa0{position:relative;z-index:5;height:500px;padding:120px 80px;background:#dfe7ef}`,
  CAB + '<div class="capa0"><h1>Capa</h1></div>' + montar(faixa(8, 700)), `const t=document.querySelector('.topo'),chegar=()=>t.classList.add('pronta');${chegada}`);

/** Faixas de cor viva, cada uma com 100 px: cortada ou repetida pela emenda, alguma sai com outra altura. */
const listras = (n) => `repeating-linear-gradient(${['#e6194b', '#3cb44b', '#4363d8'].map((c, i) => `${c} ${i * 100}px ${(i + 1) * 100}px`).join(',')}) 0 0/100% ${n * 100}px no-repeat`;
const PECA = `.peca{position:absolute;right:80px;top:150px;width:300px;height:400px;background:${listras(4)}}
.capa{position:relative;height:900px;overflow:hidden;background:#fff}.capa h1{position:relative;padding:60px 80px;margin:0}
.capa .peca{top:0;height:1200px;background:${listras(12)}}`;

/** Camada presa na tela, atrás da página, com uma peça de 600 px que atravessa a emenda. */
const ABERTURA = `.camada{position:fixed;inset:0;z-index:-1;background:#eee}.listrada{position:absolute;right:80px;top:120px;width:300px;height:600px;background:${listras(6)}}.bloco{background:#fff}`;
const AZULEJO = 'linear-gradient(#e6194b 50%,#fff 50%) 0 0/40px 40px';
const LISTRADA = '<div class="listrada"></div>';
/** Conversa que guarda mensagens antigas. `subiu`: quanto a pessoa está acima da última mensagem. */
const conversa = (subiu) => doc('Conversa', `html,body{height:100%;overflow:hidden}
  .casca{display:grid;grid-template:60px 1fr 62px/300px 1fr;height:100vh}.lista{grid-row:1/4;background:#eef2f7;padding:20px}
  .cab{background:#0f1720;color:#fff;padding:16px;position:relative}.msgs{overflow-y:auto;position:relative}.pe{background:#e8edf3;padding:18px;position:relative}`,
  `<div class="casca"><aside class="lista">Conversas</aside><div class="cab">Contato${marca('topo')}</div><div class="msgs"></div><div class="pe">Digite uma mensagem${marca('rodape')}</div></div>`,
  `const m=document.querySelector('.msgs');let de=121,busy=false;
   const html=(n)=>'<section class="bloco" style="height:400px"><img class="regua" src="/regua/'+n+'-400.png" style="height:400px"><div class="texto"><h2>Mensagem '+n+'</h2></div></section>';
   function mais(q){let s='';for(let i=de-q;i<de;i++)s+=html(i);de-=q;const h=m.scrollHeight,t=m.scrollTop;m.insertAdjacentHTML('afterbegin',s);m.scrollTop=t+(m.scrollHeight-h)}
   mais(5);m.scrollTop=m.scrollHeight-m.clientHeight-${subiu};
   m.addEventListener('scroll',()=>{if(m.scrollTop<80&&!busy&&de>101){busy=true;setTimeout(()=>{mais(5);busy=false},350)}});`);
const CONVERSA = `html,body{height:100%;overflow:hidden}.casca{position:relative;height:100vh}.cab{position:relative;z-index:2;height:60px;background:#0f1720;color:#fff;padding:16px 80px}
  .msgs{position:relative;z-index:1;height:calc(100vh - 120px);overflow-y:auto}.pe{position:relative;z-index:2;height:60px;background:#e8edf3;padding:18px 80px}.bloco,.bloco:nth-of-type(even){background:transparent}`;

export const PAGINAS = {
  comum: {
    sobre: 'página longa comum: cabeçalho fixo, aviso de cookies, bolha de atendimento e imagens preguiçosas',
    blocos: faixa(12, 700), antes: 60, marcas: { topo: 1, rodape: [0, 1], chat: [0, 1] },
    corpo: () => doc('Página longa comum', `body{padding-top:60px}${TOPO_FIXO}
      .cookies{position:fixed;left:0;right:0;bottom:0;height:70px;background:#223;color:#fff;padding:20px 80px;z-index:8}
      .bolha{position:fixed;right:40px;bottom:90px;width:60px;height:60px;border-radius:30px;background:#${COR.chat};z-index:8}`,
      CAB + montar(faixa(12, 700), (n) => `<p>${TEXTO.repeat(2)}</p><img loading="lazy" width="400" height="260" src="/cor/3a7bd5/400x260.png?n=${n}&atraso=120" alt="">`) +
      `<div class="cookies">Este site usa cookies${marca('rodape')}</div><div class="bolha"></div>`)
  },

  curta: {
    sobre: 'página que cabe na tela, sem rolagem',
    blocos: [[1, 400]], marcas: {},
    corpo: () => doc('Página curta', '', bloco(1, 400))
  },

  'cabecalho-encolhe': {
    sobre: 'cabeçalho grudado que fica menor ao rolar e puxa o conteúdo para cima',
    blocos: faixa(8, 700), antes: 150, marcas: { topo: 1 },
    corpo: () => doc('Cabeçalho que encolhe', `.topo{position:sticky;top:0;height:150px;background:#0f1720;color:#fff;padding:16px 80px;z-index:9;transition:height .25s}
      .topo.menor{height:60px}`, `<header class="topo">Cabeçalho que encolhe${marca('topo')}</header>` + montar(faixa(8, 700)),
      `const t=document.querySelector('.topo');addEventListener('scroll',()=>t.classList.toggle('menor',scrollY>80));`)
  },

  'cabecalho-transicao': {
    sobre: 'cabeçalho fixo com transição em tudo (some devagar)',
    blocos: faixa(6, 700), antes: 60, marcas: { topo: 1 },
    corpo: () => doc('Cabeçalho com transição', `body{padding-top:60px}${TOPO_FIXO}.topo{transition:all .8s ease}`, CAB + montar(faixa(6, 700)))
  },

  'cabecalho-aparece': {
    sobre: 'barra que só vira fixa depois de rolar, com animação de entrada',
    blocos: faixa(8, 700), antes: 60, marcas: { topo: 1 },
    corpo: () => doc('Barra que aparece', `.topo{height:60px;background:#0f1720;color:#fff;padding:16px 80px;position:relative}
      .topo.fixa{position:fixed;left:0;right:0;top:0;z-index:9;animation:desce .5s}@keyframes desce{from{transform:translateY(-100%)}}
      .vaga{display:none;height:60px}.fixa+.vaga{display:block}`,
      `<header class="topo">Barra que vira fixa${marca('topo')}</header><div class="vaga"></div>` + montar(faixa(8, 700)),
      `const t=document.querySelector('.topo');addEventListener('scroll',()=>t.classList.toggle('fixa',scrollY>300));`)
  },

  'cabecalho-tardio': {
    sobre: 'barra que nasce atrás da capa e vem para a frente quando o site acaba de se montar, com a captura já começada',
    blocos: faixa(8, 700), antes: 500, marcas: { topo: 1 },
    corpo: () => coberta('const o=new MutationObserver(()=>{o.disconnect();setTimeout(chegar)});o.observe(t,{attributes:true})')
  },

  'cabecalho-atrasado': {
    sobre: 'a mesma barra, que só chega depois da primeira foto',
    blocos: faixa(8, 700), antes: 500, marcas: { topo: 1 },
    corpo: () => coberta("addEventListener('scroll',()=>{if(scrollY>300)chegar()})")
  },

  'cabecalho-no-fim': {
    sobre: 'a mesma barra, que só chega com a última foto já tirada',
    blocos: faixa(8, 700), antes: 500, marcas: { topo: 1 },
    corpo: () => coberta("addEventListener('scroll',()=>{if(scrollY+innerHeight>document.body.scrollHeight-2)chegar()})")
  },

  'entra-em-cena': {
    sobre: 'blocos que surgem em cascata, com a captura já começada, por animação que guarda o estado final (CSS e script)',
    blocos: faixa(40, 140), marcas: {},
    corpo: () => doc('Entram em cena', '.bloco{opacity:0}.entrou{animation:surge 1s both}@keyframes surge{from{opacity:0;transform:translate3d(0,40px,0)}to{opacity:1}}', montar(faixa(40, 140)),
      `const b=[...document.querySelectorAll('.bloco')],surgir=n=>b.indexOf(n)%2?n.animate({opacity:[0,1]},{duration:600,fill:'both'}):n.classList.add('entrou');
      const o=new IntersectionObserver(l=>l.filter(e=>e.isIntersecting).forEach((e,i)=>{o.unobserve(e.target);setTimeout(surgir,i*30,e.target)}));
      const m=new MutationObserver(()=>{m.disconnect();b.forEach(n=>o.observe(n))});m.observe(document,{attributes:true,childList:true,subtree:true})`)
  },

  'cabecalho-coberto': {
    sobre: 'barra que a capa cobre de propósito: no alto da página ela nunca aparece',
    blocos: faixa(8, 700), antes: 500, marcas: { topo: 0 },
    corpo: () => coberta("addEventListener('scroll',()=>t.classList.toggle('pronta',scrollY>300))")
  },

  grudados: {
    sobre: 'títulos de seção e menu lateral grudados (sticky)',
    blocos: faixa(8, 700), marcas: { lateral: 1, secao: 4 },
    corpo: () => doc('Elementos grudados', `.par{position:relative}.titulo{position:sticky;top:0;height:0;z-index:3}
      .titulo b{position:absolute;right:0;top:0;width:24px;height:44px;background:#${COR.secao}}
      .lado{position:sticky;top:20px;float:right;width:220px;height:1100px;margin-right:60px;background:#fff3e0;border:1px solid #fc8;z-index:2}
      .lado i{position:absolute;right:0;top:0;bottom:0;width:24px;background:#${COR.lateral}}`,
      `<aside class="lado">Menu lateral grudado, mais alto que a tela<i></i></aside>` +
      [0, 1, 2, 3].map((k) => `<div class="par"><div class="titulo"><b></b></div>${montar(faixa(2, 700, 1 + k * 2))}</div>`).join(''))
  },

  preguicosa: {
    sobre: 'imagens sem tamanho reservado que só carregam ao entrar na tela e empurram o resto',
    blocos: faixa(14, 500), marcas: {},
    corpo: () => doc('Imagens preguiçosas', `.regua{position:static}.item{min-height:12px;border-top:0}`,
      faixa(14, 500).map(([n, h]) => `<div class="item"><img class="regua" data-src="/regua/${n}-${h}.png?atraso=${300 + (n % 4) * 200}" alt=""></div>`).join(''),
      `const o=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){const i=e.target.firstChild;if(!i.src){i.src=i.dataset.src}o.unobserve(e.target)}}),{rootMargin:'100px'});
       document.querySelectorAll('.item').forEach(i=>o.observe(i));`)
  },

  app: {
    sobre: 'aplicativo que rola por dentro (como Gmail e Notion): topo, menu, área que rola e barra de baixo',
    blocos: faixa(9, 600), x: 240, antes: 56, marcas: { topo: 1, rodape: 1, lateral: 1 },
    corpo: () => doc('Aplicativo que rola por dentro', `html,body{height:100%;overflow:hidden}
      .casca{display:grid;grid-template:56px 1fr 64px/240px 1fr;height:100vh}
      .barra{grid-column:1/3;background:#0f1720;color:#fff;padding:14px 20px;position:relative}
      .menu{background:#eef2f7;padding:20px;position:relative}.menu i{position:absolute;left:0;top:0;bottom:0;width:10px;background:#${COR.lateral}}
      .area{overflow:auto;position:relative}.pe{grid-column:1/3;background:#e8edf3;padding:20px;position:relative}`,
      `<div class="casca"><div class="barra">Aplicativo${marca('topo')}</div><nav class="menu">Menu<i></i></nav><main class="area">${montar(faixa(9, 600))}</main><div class="pe">Escreva uma mensagem${marca('rodape')}</div></div>`)
  },

  conversa: {
    sobre: 'conversa que abre no fim e carrega mensagens antigas ao subir (como WhatsApp Web)',
    blocos: faixa(20, 400, 101), x: 300, antes: 60, marcas: { topo: 1, rodape: 1 },
    corpo: () => conversa(0)
  },

  'conversa-relida': {
    sobre: 'a mesma conversa, com a pessoa relendo mensagens um pouco acima do fim',
    blocos: faixa(20, 400, 101), x: 300, antes: 60, marcas: { topo: 1, rodape: 1 },
    corpo: () => conversa(500)
  },

  'conversa-invertida': {
    sobre: 'conversa montada de baixo para cima (flex column-reverse), com rolagem negativa',
    blocos: faixa(10, 400), x: 0, antes: 60, marcas: { topo: 1, rodape: 1 },
    corpo: () => doc('Conversa invertida', `html,body{height:100%;overflow:hidden}.casca{display:flex;flex-direction:column;height:100vh}
      .cab{height:60px;background:#0f1720;color:#fff;padding:16px 80px;position:relative;flex:none}.pe{height:62px;background:#e8edf3;padding:18px 80px;position:relative;flex:none}
      .msgs{flex:1;overflow-y:auto;display:flex;flex-direction:column-reverse}.msgs .bloco{flex:none}`,
      `<div class="casca"><div class="cab">Contato${marca('topo')}</div><div class="msgs">${faixa(10, 400).reverse().map(([n, h]) => bloco(n, h)).join('')}</div><div class="pe">Digite${marca('rodape')}</div></div>`)
  },

  suave: {
    sobre: 'rolagem suave e encaixe obrigatório (scroll-snap)',
    blocos: faixa(7, 900), marcas: {},
    corpo: () => doc('Rolagem suave com encaixe', `html{scroll-behavior:smooth;scroll-snap-type:y mandatory}.bloco{scroll-snap-align:start;scroll-snap-stop:always}`, montar(faixa(7, 900)))
  },

  'csp.css': {
    tipo: 'text/css; charset=utf-8',
    corpo: () => BASE + `html{scroll-behavior:smooth;scroll-snap-type:y mandatory;scroll-padding-top:60px}.bloco{height:700px;scroll-snap-align:start}.regua{height:700px}body{padding-top:60px}${TOPO_FIXO}.marca.t{background:#${COR.topo}}`
  },
  csp: {
    sobre: 'política de segurança rígida (CSP), com cabeçalho fixo e rolagem suave',
    blocos: faixa(6, 700), antes: 60, marcas: { topo: 1 },
    cabecalhos: { 'content-security-policy': "default-src 'none'; img-src 'self'; style-src 'self'; script-src 'self'; connect-src 'none'; frame-ancestors 'none'; base-uri 'none'; require-trusted-types-for 'script'; trusted-types 'none'", 'x-frame-options': 'DENY', 'cross-origin-opener-policy': 'same-origin', 'cross-origin-embedder-policy': 'require-corp', 'cross-origin-resource-policy': 'same-origin' },
    corpo: () => `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Política rígida</title><link rel="stylesheet" href="/csp.css"></head><body><header class="topo">Cabeçalho fixo<i class="marca t"></i></header>${faixa(6, 700).map(([n, h]) => `<section class="bloco"><img class="regua" src="/regua/${n}-${h}.png" alt=""><div class="texto"><h2>Bloco ${n}</h2><p>${TEXTO.repeat(3)}</p></div></section>`).join('')}</body></html>`
  },

  'texto-bruto': {
    sobre: 'arquivo de texto servido com CSP sandbox (como raw.githubusercontent.com)',
    tipo: 'text/plain; charset=utf-8',
    cabecalhos: { 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox", 'x-content-type-options': 'nosniff' },
    corpo: () => Array.from({ length: 400 }, (_, i) => `linha ${String(i + 1).padStart(4, '0')}  ${TEXTO.slice(0, 80)}`).join('\n')
  },

  enorme: {
    sobre: 'página enorme, com 90 mil pixels de altura',
    blocos: faixa(100, 900), marcas: { topo: 1 }, antes: 60,
    corpo: () => doc('Página enorme', `body{padding-top:60px}${TOPO_FIXO}`, CAB + montar(faixa(100, 900)))
  },

  longa: {
    sobre: 'página longa com fotos, para medir tempo e memória',
    blocos: faixa(24, 900), marcas: { topo: 1 }, antes: 60,
    corpo: () => doc('Página longa', `body{padding-top:60px}${TOPO_FIXO}`, CAB + montar(faixa(24, 900), (n) => `<p>${TEXTO.repeat(4)}</p><img width="640" height="420" src="/cor/${['3a7bd5', 'd5793a', '3ad58c'][n % 3]}/640x420.png?n=${n}" alt="">`))
  },

  infinita: {
    sobre: 'rolagem infinita que busca mais conteúdo no servidor',
    infinita: true, alturaBloco: 700, marcas: {},
    corpo: (u) => doc('Rolagem infinita', '', montar(faixa(5, 700)) + '<div id="fim" style="height:1px"></div>',
      `let n=6,busy=false;const f=document.getElementById('fim');const lim=${Number(u?.searchParams.get('limite') || 1e9)};
       new IntersectionObserver(async(es)=>{if(!es[0].isIntersecting||busy||n>lim)return;busy=true;await fetch('/cor/ffffff/16x16.png?atraso=${Number(u?.searchParams.get('demora') || 150)}&t='+n);
        let s='';for(let i=0;i<5;i++,n++)s+='<section class="bloco" style="height:700px"><img class="regua" src="/regua/'+(n&255)+'-700.png" style="height:700px"><div class="texto"><h2>Bloco '+n+'</h2></div></section>';
        f.insertAdjacentHTML('beforebegin',s);busy=false;
        const o=f;o.style.display='none';o.offsetHeight;o.style.display='';},{rootMargin:'300px'}).observe(f);
       addEventListener('scroll',()=>{});`)
  },

  sequestrada: {
    sobre: 'página que desfaz qualquer rolagem',
    blocos: faixa(6, 700), marcas: {},
    corpo: () => doc('Rolagem sequestrada', '', montar(faixa(6, 700)), `addEventListener('scroll',()=>scrollTo(0,0));`)
  },

  'rolagem-travada': {
    sobre: 'corpo travado com overflow hidden (aviso aberto por cima)',
    blocos: faixa(6, 700), marcas: {},
    corpo: () => doc('Rolagem travada', 'html,body{height:100%;overflow:hidden}', montar(faixa(6, 700)))
  },

  'corpo-fixo': {
    sobre: 'corpo travado com position fixed (trava de rolagem de celular)',
    blocos: faixa(6, 700), marcas: {},
    corpo: () => doc('Corpo fixo', 'body{position:fixed;top:0;left:0;right:0;width:100%}', montar(faixa(6, 700)))
  },

  'corpo-rola': {
    sobre: 'quem rola é o body, não a janela',
    blocos: faixa(7, 700), marcas: { topo: 1 }, antes: 60,
    corpo: () => doc('Corpo que rola', `html{height:100%;overflow:hidden}body{height:100%;overflow:auto;padding-top:60px}${TOPO_FIXO}`, CAB + montar(faixa(7, 700)))
  },

  'fundo-fixo': {
    sobre: 'fundo escuro fixo atrás do conteúdo, com letra branca',
    blocos: faixa(6, 700), marcas: {}, fundo: COR.fundo,
    corpo: () => doc('Fundo fixo', `body{color:#fff;background:#fff}.bloco,.bloco:nth-of-type(even){background:transparent}.fundo{position:fixed;inset:0;background:#${COR.fundo};z-index:-1}`, '<div class="fundo"></div>' + montar(faixa(6, 700)))
  },

  animada: {
    sobre: 'blocos que surgem com animação toda vez que entram na tela',
    blocos: faixa(8, 700), marcas: {},
    corpo: () => doc('Animação ao rolar', `.bloco{opacity:0;transform:translateY(60px);transition:opacity 1.2s,transform 1.2s}.bloco.on{opacity:1;transform:none}`, montar(faixa(8, 700)),
      `const o=new IntersectionObserver(es=>es.forEach(e=>e.target.classList.toggle('on',e.isIntersecting)));document.querySelectorAll('.bloco').forEach(b=>o.observe(b));`)
  },

  'fim-falso': {
    sobre: 'aviso de "carregando" que abre e se recolhe a cada chegada ao fim, sem trazer nada',
    blocos: faixa(6, 700), marcas: {},
    corpo: () => doc('Fim que promete mais', '@keyframes recolher{from{height:60px}to{height:0}}.mais.on{animation:recolher 1.2s}', montar(faixa(6, 700)) + '<div class="mais"></div>',
      `const m=document.querySelector('.mais');addEventListener('scroll',()=>m.classList.toggle('on',scrollY>=4200-innerHeight-2));`)
  },

  quadro: {
    sobre: 'conteúdo que rola dentro de um quadro (iframe) da própria origem',
    blocos: faixa(7, 700), antes: 60, marcas: { topo: 1 },
    corpo: () => doc('Quadro interno', `html,body{height:100%;overflow:hidden}.topo2{height:60px;background:#0f1720;color:#fff;padding:16px 80px;position:relative}iframe{border:0;width:100%;height:calc(100vh - 60px);display:block}`,
      `<div class="topo2">Painel com quadro interno${marca('topo')}</div><iframe src="/quadro-dentro"></iframe>`)
  },
  'quadro-pronto': {
    sobre: 'quadros (iframe) de outra origem, que o site só mostra quando o conteúdo deles fica pronto; o último nunca fica',
    blocos: faixa(7, 900), marcas: { secao: 5 },
    corpo: () => doc('Quadros que aparecem depois', `iframe{position:absolute;right:0;top:200px;width:300px;height:15px;border:0;opacity:0;transition:opacity .15s}iframe.pronto{opacity:1;height:300px}`,
      montar(faixa(7, 900), (n) => (n > 1 ? `<iframe data-n="${n}"></iframe>` : '')),
      `const quadros=[...document.querySelectorAll('iframe')];
      const o=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){o.unobserve(e.target);e.target.contentWindow.location.replace('http://localhost:'+location.port+'/quadro-exemplo?atraso=500')}}));quadros.forEach(q=>o.observe(q));
      addEventListener('message',(e)=>{const q=quadros.find(q=>q.contentWindow===e.source);if(q&&q.dataset.n<7)q.classList.add('pronto')})`)
  },
  'quadro-exemplo': { sobre: '(conteúdo de um dos quadros)', corpo: () => doc('Exemplo', 'body{background:#0088ff}', '', "setTimeout(()=>parent.postMessage('pronto','*'),900)") },
  'quadro-de-fora': {
    sobre: 'vídeo ou mapa de outro site, à vista desde o começo, que ainda leva um instante para se desenhar quando entra na tela',
    blocos: faixa(7, 900), marcas: { secao: 6 },
    corpo: () => doc('Quadros de outro site', 'iframe{position:absolute;right:0;top:200px;width:300px;height:300px;border:0}',
      montar(faixa(7, 900), (n) => (n > 1 ? '<iframe></iframe>' : '')),
      "for(const q of document.querySelectorAll('iframe'))q.src='http://localhost:'+location.port+'/quadro-ocupado'")
  },
  'quadro-ocupado': {
    sobre: '(conteúdo de um dos quadros)',
    corpo: () => doc('Ocupado', 'body{background:#0088ff}', '',
      'new IntersectionObserver((l,o)=>{if(l.some(e=>e.isIntersecting)){o.disconnect();const fim=performance.now()+100;while(performance.now()<fim);}}).observe(document.documentElement)')
  },
  'quadro-dentro': { sobre: '(conteúdo do quadro)', blocos: faixa(7, 700), marcas: {}, corpo: () => doc('Dentro do quadro', '', montar(faixa(7, 700))) },

  sombra: {
    sobre: 'aplicativo em componentes web (shadow DOM): cabeçalho e área que rola escondidos na sombra',
    blocos: faixa(7, 600), antes: 60, marcas: { topo: 1, chat: [0, 1] },
    corpo: () => doc('Componentes web', 'html,body{height:100%;overflow:hidden}meu-app{display:block;height:100%}', '<meu-app></meu-app>',
      `customElements.define('meu-app',class extends HTMLElement{connectedCallback(){const s=this.attachShadow({mode:'open'});
       s.innerHTML=\`<style>${BASE}.topo{height:60px;background:#0f1720;color:#fff;padding:16px 80px;position:relative}.area{height:calc(100vh - 60px);overflow:auto;position:relative}
       .flut{position:fixed;right:60px;bottom:30px;width:60px;height:60px;background:#${COR.chat}}</style><div class="topo">App em componentes${marca('topo')}</div><div class="area">${montar(faixa(7, 600))}</div><div class="flut"></div>\`}});`)
  },
  'sombra-fixo': {
    sobre: 'cabeçalho fixo dentro de componente web, com a janela rolando',
    blocos: faixa(6, 700), antes: 60, marcas: { topo: 1 },
    corpo: () => doc('Cabeçalho em componente', 'body{padding-top:60px}', '<meu-topo></meu-topo>' + montar(faixa(6, 700)),
      `customElements.define('meu-topo',class extends HTMLElement{connectedCallback(){this.attachShadow({mode:'open'}).innerHTML=\`<style>${BASE}${TOPO_FIXO}</style>${CAB}\`}});`)
  },

  antiga: {
    sobre: 'página antiga, sem doctype (modo quirks)',
    blocos: faixa(6, 700), marcas: {},
    corpo: () => doc('Página antiga', '', montar(faixa(6, 700))).replace('<!doctype html>', '')
  },

  larga: {
    sobre: 'página mais larga que a janela',
    blocos: faixa(4, 700), marcas: { lateral: 1 }, largura: 2400,
    corpo: () => doc('Página larga', `body{width:2400px;position:relative}.fim{position:absolute;right:0;top:0;bottom:0;width:24px;background:#${COR.lateral}}`, montar(faixa(4, 700)) + '<i class="fim"></i>')
  },

  'caixa-interna': {
    sobre: 'página comum que tem uma caixa comprida com rolagem própria no meio',
    blocos: faixa(6, 700), marcas: {},
    corpo: () => doc('Página com caixa', `.caixa{position:absolute;left:340px;right:40px;top:40px;height:620px;overflow:auto;background:#fffbe6;border:1px solid #cb8}.caixa div{height:16000px}`,
      montar(faixa(6, 700), (n) => n === 1 ? '<div class="caixa"><div>Termos de uso compridos</div></div>' : ''))
  },

  'tela-cheia': {
    sobre: 'seções com altura de 100% da janela (100vh)',
    blocos: null, marcas: { topo: 1 },
    corpo: () => doc('Seções de tela cheia', `.v{height:100vh;position:relative}.v:nth-child(odd){background:#dde8f5}${TOPO_FIXO}`, CAB + [1, 2, 3, 4, 5].map((n) => `<div class="v"><div class="texto" style="padding-top:90px"><h2>Tela ${n}</h2><p>${TEXTO}</p></div></div>`).join(''))
  },

  pesada: {
    sobre: 'página com 40 mil elementos',
    blocos: faixa(12, 700), marcas: { topo: 1 }, antes: 60,
    corpo: () => doc('Página pesada', `body{padding-top:60px}${TOPO_FIXO}.grade{display:flex;flex-wrap:wrap;gap:1px;height:400px;overflow:hidden}.grade i{width:8px;height:4px;background:#9bd}`,
      CAB + montar(faixa(12, 700), () => `<div class="grade">${'<i></i>'.repeat(3300)}</div>`))
  },

  'rodape-fixo': {
    sobre: 'aplicativo de celular com barra de navegação fixa embaixo',
    blocos: faixa(5, 700), marcas: { rodape: [0, 1] },
    corpo: () => doc('Barra fixa embaixo', `.nav{position:fixed;left:0;right:0;bottom:0;height:64px;background:#fff;border-top:1px solid #ccd;padding:20px 80px}`, montar(faixa(5, 700)) + `<nav class="nav">Início, Buscar, Perfil${marca('rodape')}</nav>`)
  },

  'cresce-acima': {
    sobre: 'anúncio que aparece no alto da página no meio da captura e empurra tudo',
    blocos: faixa(8, 700), marcas: {},
    corpo: () => doc('Conteúdo que entra acima', `.ad{height:0;background:#ffe9b0}`, '<div class="ad"></div>' + montar(faixa(8, 700)),
      `let k=0;addEventListener('scroll',()=>{if(scrollY<5)k++;if(k>=1&&scrollY>1300){setTimeout(()=>document.querySelector('.ad').style.height='120px',30);}});`)
  },

  'lista-virtual': {
    sobre: 'lista que só desenha as linhas que estão na tela (como as redes sociais)',
    blocos: faixa(30, 300), antes: 60, marcas: { topo: 1 },
    corpo: (u) => doc('Lista virtual', `body{padding-top:60px}${TOPO_FIXO}#lista{position:relative;height:9000px}#lista .bloco{position:absolute;left:0;right:0}.espera{background:#ddd!important}`,
      CAB + '<div id="lista"></div>', virtual("document.getElementById('lista')", 'scrollY-60', 'innerHeight', 'window', 30, 300, u.searchParams))
  },

  // ?area=596 fixa a altura da área que rola.
  'tabela-virtual': {
    sobre: 'tabela que rola por dentro e troca o esqueleto cinza pelo conteúdo com atraso',
    blocos: faixa(30, 300), antes: 60, marcas: { topo: 1 },
    corpo: (u) => doc('Tabela virtual', `html,body{height:100%;overflow:hidden}.topo2{height:60px;background:#0f1720;color:#fff;padding:16px 80px;position:relative}
      #area{height:${u.searchParams.has('area') ? u.searchParams.get('area') + 'px' : 'calc(100vh - 60px)'};overflow:auto;position:relative}#lista{position:relative;height:9000px}#lista .bloco{position:absolute;left:0;right:0}.espera{background:#ddd!important}`,
      `<div class="topo2">Tabela${marca('topo')}</div><div id="area"><div id="lista"></div></div>`,
      `const area=document.getElementById('area');` + virtual("document.getElementById('lista')", 'area.scrollTop', 'area.clientHeight', 'area', 30, 300, u.searchParams, '180'))
  },

  revela: {
    sobre: 'blocos que só surgem quando uma boa parte deles entra na tela, com atraso, por CSS e por script',
    blocos: faixa(9, 700), marcas: {},
    corpo: () => doc('Blocos que surgem', `.bloco>*{opacity:0;transform:translateY(50px)}.bloco:nth-of-type(odd)>*{transition:opacity .8s,transform .8s}.bloco.on>*{opacity:1;transform:none}`, montar(faixa(9, 700)),
      `const o=new IntersectionObserver(es=>es.forEach(e=>{if(!e.isIntersecting)return;o.unobserve(e.target);setTimeout(()=>{
        if([...e.target.parentNode.querySelectorAll('.bloco')].indexOf(e.target)%2===0)return e.target.classList.add('on');
        const t0=performance.now();(function anda(t){const k=Math.max(0,Math.min(1,(t-t0)/600));for(const n of e.target.children){n.style.opacity=k;n.style.transform='translateY('+50*(1-k)+'px)'}if(k<1)requestAnimationFrame(anda)})(t0);
      },150)}),{threshold:.4});document.querySelectorAll('.bloco').forEach(b=>o.observe(b));`)
  },

  contador: {
    sobre: 'números que sobem sozinhos quando entram na tela, longe do começo da página',
    blocos: faixa(12, 700), marcas: { lateral: 4 },
    corpo: () => doc('Contadores', `.n{position:absolute;right:0;top:300px;width:200px;height:44px;font-weight:700;border-right:24px solid #ccc}.n.certo{border-color:#${COR.lateral}}`,
      montar(faixa(12, 700), (n) => n > 7 && n < 12 ? `<p>${TEXTO}</p><div class="n">0</div>` : ''),
      `const o=new IntersectionObserver(es=>es.forEach(e=>{if(!e.isIntersecting)return;const n=e.target,i=todos.indexOf(n),t0=performance.now();o.unobserve(n);
        (function sobe(t){const v=Math.round(1500*Math.min(1,Math.max(0,t-t0)/1400));if(i%2)n.firstChild.data=v;else n.textContent=v;if(v<1500)requestAnimationFrame(sobe);else n.classList.add('certo')})(t0)}));
       const todos=[...document.querySelectorAll('.n')];todos.forEach(n=>o.observe(n));`)
  },

  ilustracao: {
    sobre: 'desenhos que nunca param no alto e, mais abaixo, janelas que só surgem quando metade da ilustração está à vista',
    blocos: faixa(22, 900), marcas: {}, faixas: { quantas: 17, altura: 500 },
    corpo: () => doc('Ilustrações', `.historia{position:absolute;right:330px;top:60px;width:300px;height:560px}.historia i{position:absolute;width:50px;height:70px}
      .quadro{position:absolute;right:40px;top:90px;width:420px;height:640px;background:#dfe4ea}.janela{position:absolute;left:60px;right:60px;top:40px;height:500px;background:#e6194b;opacity:0;transition:opacity .3s}.on .janela{opacity:1}`,
      montar(faixa(22, 900), (n) => (n < 4 ? `<div class="historia">${Array.from({ length: 48 }, (_, i) => `<i style="left:${(i % 6) * 50}px;top:${Math.floor(i / 6) * 70}px"></i>`).join('')}</div>` : n > 4 && n < 22 ? '<div class="quadro"><div class="janela"></div></div>' : '')),
      `const cel=[...document.querySelectorAll('.historia i')];let k=0;setInterval(()=>{for(let i=0;i<6;i++){const c=cel[(k=(k+7)%cel.length)];const t=80+Math.floor(Math.random()*160);c.style.background='rgb('+t+','+t+','+t+')'}},60);
      const o=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){o.unobserve(e.target);e.target.classList.add('on')}}),{threshold:.5});document.querySelectorAll('.quadro').forEach(q=>o.observe(q));`)
  },

  tardia: {
    sobre: 'blocos que o site só preenche um tempo depois de chegarem à tela, sem dar nenhum sinal antes',
    blocos: faixa(12, 700), marcas: {},
    corpo: () => doc('Blocos atrasados', '', faixa(12, 700).map(([n, h]) => `<section class="bloco" data-n="${n}" style="height:${h}px"></section>`).join(''),
      `const o=new IntersectionObserver(es=>es.forEach(e=>{if(!e.isIntersecting)return;o.unobserve(e.target);setTimeout(()=>{const n=e.target.dataset.n;
        e.target.innerHTML='<img class="regua" src="/regua/'+n+'-700.png" style="height:700px"><div class="texto"><h2>Bloco '+n+'</h2></div>'},400)}));document.querySelectorAll('.bloco').forEach(b=>o.observe(b));`)
  },

  portal: {
    sobre: 'portal de notícias: perto do fim entra mais um lote acima do rodapé, e o site refaz os títulos que já estavam na página',
    blocos: faixa(18, 700), marcas: { rodape: 1 },
    corpo: () => doc('Portal de notícias', '.pe{position:relative;height:900px;background:#101820;color:#fff;padding:40px 80px}',
      `<main id="feed">${montar(faixa(6, 700))}</main><div id="fim" style="height:1px;margin-bottom:-1px"></div><footer class="pe">Mostrar mais${marca('rodape')}</footer>`,
      `let n=7,lotes=0,ocupado=false;const feed=document.getElementById('feed'),fim=document.getElementById('fim');
       const o=new IntersectionObserver(es=>{if(!es.some(e=>e.isIntersecting)||ocupado||lotes>2)return;ocupado=true;fetch('/cor/ffffff/1x1.png?atraso=800&lote='+lotes).then(()=>{
         const d=document.createElement('div');for(let i=0;i<4;i++,n++)d.insertAdjacentHTML('beforeend','<section class="bloco" style="height:700px"><img class="regua" src="/regua/'+n+'-700.png" style="height:700px"><div class="texto"><h2>Bloco '+n+'</h2></div></section>');
         for(const h of feed.querySelectorAll('h2'))h.replaceWith(h.cloneNode(true));
         feed.append(d);lotes++;ocupado=false;o.unobserve(fim);o.observe(fim)})},{rootMargin:'200px'});o.observe(fim);`)
  },

  'imagem-atrasada': {
    sobre: 'imagem que demora mais do que a espera máxima e chega antes de a captura acabar',
    blocos: faixa(12, 700), marcas: {}, faixas: { quantas: 1, altura: 260 },
    corpo: () => doc('Imagem atrasada', '.foto{position:absolute;right:100px;top:200px;width:300px;height:260px}',
      montar(faixa(12, 700), (n) => `<p>${TEXTO}</p>${n === 3 ? '<img class="foto" alt="">' : ''}`),
      `new IntersectionObserver((es,o)=>es.forEach(e=>{if(!e.isIntersecting)return;o.disconnect();e.target.src='/cor/c0392b/300x260.png?atraso=5600&t='+Date.now()})).observe(document.querySelector('.foto'));`)
  },

  'sem-endereco': {
    sobre: 'fotos com o lugar reservado, que só ganham endereço um tempo depois de chegarem à tela (e duas que nunca ganham)',
    blocos: faixa(9, 700), marcas: {}, faixas: { quantas: 9, altura: 260 },
    corpo: () => doc('Fotos sem endereço', '.foto{position:absolute;right:100px;top:200px;width:300px;height:260px;background-color:#eee}.nunca{right:460px;width:120px;height:80px}',
      montar(faixa(9, 700), (n) => `<p>${TEXTO}</p><img class="foto" data-n="${n}" alt="">${n % 5 ? '' : '<img class="foto nunca" alt="">'}`),
      `const o=new IntersectionObserver(es=>es.forEach(e=>{if(!e.isIntersecting)return;o.unobserve(e.target);const n=e.target.dataset.n;
        setTimeout(()=>{e.target.src='/cor/c0392b/300x260.png?atraso=150&n='+n},200+n%3*400)}));document.querySelectorAll('.foto[data-n]').forEach(i=>o.observe(i));`)
  },

  leitor: {
    sobre: 'leitor de quadrinhos: página por página, em fila, pela rede; refaz tudo quando a janela muda de tamanho',
    blocos: faixa(12, 1150), antes: 60, marcas: { topo: 1, rodape: [0, 1] },
    corpo: () => leitor(0)
  },

  'leitor-lento': {
    sobre: 'o mesmo leitor, que ao se refazer passa quase um segundo mostrando só "Carregando"',
    blocos: faixa(12, 1150), antes: 60, marcas: { topo: 1, rodape: [0, 1] },
    corpo: () => leitor(800)
  },

  'leitor-por-pagina': {
    sobre: 'leitor que só busca as últimas páginas quando a pessoa passa por elas aos poucos, porque erra a própria conta perto do fim',
    blocos: [...faixa(14, 440), ...faixa(8, 800, 15)], marcas: {},
    corpo: () => doc('Leitor por página', 'html,body{height:100%;overflow:hidden}.area{height:100vh;overflow:auto}', '<div class="area"></div>',
      `const TOTAL=22,area=document.querySelector('.area'),caixas=[];let atual=0,fila=Promise.resolve(),buscando=false;
      const carregar=(n)=>fila=fila.then(async()=>{if(n>TOTAL||caixas.length>=n)return;const h=n>14?800:440;
        const r=await fetch('/regua/'+n+'-'+h+'.png?atraso='+(n>3?300:0)),s=document.createElement('section');s.className='bloco';s.dataset.n=n;s.style.height=h+'px';
        s.innerHTML='<img class="regua" style="height:'+h+'px" src="'+URL.createObjectURL(await r.blob())+'"><div class="texto"><h2>Página '+n+'</h2></div>';area.append(s);caixas.push(s)});
      function pertoDoFim(){if(buscando||caixas.length>=TOTAL||area.scrollHeight-area.scrollTop-area.clientHeight>area.clientHeight)return;
        buscando=true;carregar(caixas.length+1).then(()=>{buscando=false;pertoDoFim()})}
      async function adiantar(a){for(let n=a+1;n<=Math.min(a+3,TOTAL);n++)await carregar(n);pertoDoFim()}
      area.addEventListener('scroll',()=>{
        // A conta acha que toda página tem 400 px. No fim ela passa do que existe, dá erro, e nada mais é buscado.
        const a=Number(caixas[Math.floor(area.scrollTop/400)].dataset.n);
        if(a!==atual){atual=a;adiantar(a)}
        pertoDoFim()});
      adiantar(0);`)
  },

  'scripts-no-corpo': {
    sobre: 'anúncios e medidores que penduram e tiram scripts do fim da página o tempo todo: nada disso muda a imagem',
    blocos: faixa(14, 700), marcas: {},
    corpo: () => doc('Scripts no corpo', '', montar(faixa(14, 700)),
      `setInterval(()=>{const s=document.createElement('script');s.textContent='0';document.body.append(s);setTimeout(()=>s.remove(),90)},250);`)
  },

  escondidas: {
    sobre: 'imagens que nunca serão baixadas: versão para tema escuro, versão de celular, fim do carrossel e parte recortada',
    blocos: faixa(8, 700), marcas: {},
    corpo: () => doc('Imagens escondidas', `.escura,.celular{display:none}.menu{visibility:hidden;position:absolute}.trilho{overflow:hidden;width:420px;display:flex;gap:40px}.trilho img{flex:none}
      .recorte{position:absolute;right:30px;top:20px;width:400px;height:200px;clip-path:inset(-10% 90% -10% 0px)}.recorte img{position:absolute;left:80px;top:0;width:300px}`,
      montar(faixa(8, 700), (n) => {
        // As que nunca aparecem demorariam 9 s: se a captura esperar por alguma, o teste percebe.
        const img = (qual, classe = '', atraso = 0) => `<img loading="lazy" class="${classe}" width="400" height="200" src="/cor/3a7bd5/400x200.png?n=${n}-${qual}&atraso=${atraso}" alt="">`;
        return `<p>${TEXTO}</p>${img('clara')}<div class="escura">${img('escura', '', 9000)}</div>${img('pequena', 'celular', 9000)}` +
          `${n === 2 ? `<div class="menu">${img('menu', '', 9000)}</div>` : ''}${n % 3 === 0 ? `<div class="recorte">${img('recortada', '', 9000)}</div>` : ''}<div class="trilho">${img('primeira')}${n % 4 === 1 ? img('fim-do-carrossel', '', 9000) : ''}</div>`;
      }))
  },

  'entrada-js': {
    sobre: 'textos que entram com movimento feito por script, quadro a quadro, quando chegam à tela',
    blocos: faixa(10, 600), marcas: {}, nitidas: true,
    corpo: () => doc('Entradas por script', '', montar(faixa(10, 600)), `
      for (const s of document.querySelectorAll('.bloco')) for (const n of s.children) if (n.className !== 'regua') n.style.opacity = 0;
      let nota = 0;
      const o = new IntersectionObserver((es) => es.forEach((e) => {
        if (!e.isIntersecting) return;
        o.unobserve(e.target);
        const s = e.target, t0 = performance.now(), regua = s.querySelector('.regua'), texto = s.querySelector('.texto');
        // medidor de audiência que cria e apaga elementos o tempo todo
        for (let i = 0; i < 3; i++) { const m = document.createElement('i'); m.id = 'm' + nota++; document.body.append(m); setTimeout(() => m.remove(), 50); }
        const passo = (t) => { const k = Math.min(1, (t - t0) / 900); regua.style.opacity = texto.style.opacity = k; texto.style.transform = 'translateY(' + (1 - k) * 40 + 'px)'; if (k < 1) requestAnimationFrame(passo); };
        requestAnimationFrame(passo);
      }), { threshold: 0.15 });
      document.querySelectorAll('.regua').forEach((r) => { r.style.opacity = 0; });
      document.querySelectorAll('.bloco').forEach((s) => o.observe(s));`)
  },

  carrossel: {
    sobre: 'faixas que trocam de cor sem parar, para a emenda não cortar nenhuma no meio',
    blocos: faixa(16, 400), marcas: {}, faixas: { quantas: 16, altura: 160 },
    corpo: () => doc('Carrossel', `.faixa{position:absolute;right:80px;top:120px;width:300px;height:160px}`, montar(faixa(16, 400), () => '<div class="faixa"></div>'),
      `const cores=['#e6194b','#3cb44b','#4363d8'];let i=0;setInterval(()=>{i++;document.querySelectorAll('.faixa').forEach(f=>f.style.background=cores[i%3])},50)`)
  },

  'video-fundo': {
    sobre: 'vídeo mudo de fundo, mais alto do que a tela',
    blocos: faixa(6, 700, 2), antes: 1000, marcas: {}, faixas: { quantas: 1, altura: 1000 },
    corpo: () => doc('Vídeo de fundo', `.capa{height:1000px;position:relative;overflow:hidden}.capa video{position:absolute;inset:0;width:100%;height:100%;object-fit:fill}.capa h1{position:relative;color:#fff;padding:60px 80px;margin:0}`,
      `<div class="capa"><video src="/cores.webm" autoplay muted loop playsinline></video><h1>Capa com vídeo</h1></div>` + montar(faixa(6, 700, 2)))
  },

  paralaxe: {
    sobre: 'peças que deslizam conforme a rolagem: por script, com atraso e por variável de estilo',
    blocos: faixa(8, 700, 2), antes: 900, marcas: {}, faixas: { quantas: 9 + 4 * 4, altura: 100 },
    corpo: () => doc('Paralaxe', PECA + `.lenta{transform:translateY(var(--y,0));transition:transform .8s}`,
      `<div class="capa"><div class="peca"></div><h1>Capa que desliza</h1></div>` +
      montar(faixa(8, 700, 2), (n) => ({ 3: '<div class="peca"></div>', 5: '<div class="peca suave"></div>', 7: '<div class="peca lenta"></div>', 8: '<div class="peca"></div>' })[n]),
      `const pecas=[...document.querySelectorAll('.peca')].map(el=>({el,y:0}));
      function mover(){let falta=false;for(const p of pecas){const r=p.el.parentElement.getBoundingClientRect();
        const alvo=p.el.closest('.capa')?scrollY*.3:(r.top+r.height/2-innerHeight/2)*-.12;
        if(p.el.classList.contains('suave')){p.y+=(alvo-p.y)*.08;if(Math.abs(alvo-p.y)>.1)falta=true}else p.y=alvo;
        if(p.el.classList.contains('lenta'))p.el.style.setProperty('--y',p.y.toFixed(1)+'px');else p.el.style.transform='translateY('+p.y.toFixed(1)+'px)'}
        if(falta)requestAnimationFrame(mover)}
      addEventListener('scroll',()=>requestAnimationFrame(mover));mover();`)
  },
  'efeito-css': {
    sobre: 'os mesmos efeitos feitos só com CSS, presos ao progresso da rolagem',
    blocos: faixa(7, 700, 2), antes: 900, marcas: {}, faixas: { quantas: 9 + 4 * 2, altura: 100 },
    corpo: () => doc('Efeitos presos à rolagem', PECA + `@keyframes capa{to{transform:translateY(500px)}}@keyframes sobe{from{transform:translateY(90px)}to{transform:translateY(-90px)}}
      .capa .peca{animation:capa linear both;animation-timeline:scroll()}.bloco .peca{animation:sobe linear both;animation-timeline:view()}`,
      `<div class="capa"><div class="peca"></div><h1>Capa que desliza</h1></div>` + montar(faixa(7, 700, 2), (n) => (n % 3 ? '' : '<div class="peca"></div>')))
  },
  cortina: {
    sobre: 'camada fixa que só se vê pela janela de uma seção, e seção com o fundo preso na tela',
    blocos: faixa(6, 700), marcas: {}, faixas: { quantas: 4 + 6, altura: 100 },
    corpo: () => doc('Cortina', PECA + `.janela{position:relative;height:640px;clip-path:inset(0)}.camada{position:fixed;inset:0;background:#eee}.camada .peca{top:120px}
      .preso{height:600px;background:${listras(12).replace('no-repeat', 'repeat-y')} fixed}`,
      montar(faixa(2, 700)) + '<div class="janela"><div class="camada"><div class="peca"></div></div></div>' + montar(faixa(2, 700, 3)) + '<div class="preso"></div>' + montar(faixa(2, 700, 5)))
  },
  degrade: {
    sobre: 'fundo em degradê preso na tela, atrás de um conteúdo transparente',
    blocos: faixa(9, 700), marcas: {}, liso: 4,
    corpo: () => doc('Degradê fixo', `.bloco,.bloco:nth-of-type(even){background:transparent}.ceu{position:fixed;inset:0;z-index:-1;background:radial-gradient(circle at 20% 10%,#ffe9a8,transparent 40%),linear-gradient(#ffc2d1,#a8d8ff)}`,
      '<div class="ceu"></div>' + montar(faixa(9, 700)))
  },

  quadriculado: {
    sobre: 'fundo com desenho que se repete, preso na tela: uma camada fixa e o próprio corpo da página',
    blocos: faixa(9, 700), marcas: {}, padrao: 40,
    corpo: () => doc('Quadriculado fixo', `body{background:url(/cor/ffffff/40x40.png) fixed}.bloco,.bloco:nth-of-type(even){background:transparent}
      .grade{position:fixed;inset:0;z-index:-1;pointer-events:none;background:repeating-linear-gradient(#e6194b 0 20px,transparent 20px 40px)}`, '<div class="grade"></div>' + montar(faixa(9, 700)))
  },

  'capa-fixa': {
    sobre: 'capa com o fundo preso na tela, e o resto da página subindo por cima dele',
    blocos: faixa(6, 700), antes: 'tela', marcas: {}, faixas: { quantas: 6, altura: 100 },
    corpo: () => doc('Capa fixa', ABERTURA + `.capa1{position:relative;height:100vh}`,
      `<header class="capa1"><div class="camada">${LISTRADA}</div>Capa</header>` + montar(faixa(6, 700)))
  },

  aberturas: {
    sobre: 'camada fixa atrás da página inteira, vista só pela capa e por duas aberturas entre as seções',
    blocos: faixa(6, 700), antes: 'tela', marcas: {}, faixas: { quantas: 18, altura: 100 },
    corpo: () => doc('Aberturas', ABERTURA + `.vao{height:700px}`, `<div class="camada">${LISTRADA}</div><div style="height:100vh"></div>` +
      montar(faixa(2, 700)) + '<div class="vao"></div>' + montar(faixa(2, 700, 3)) + '<div class="vao"></div>' + montar(faixa(2, 700, 5)))
  },

  'cortina-classe': {
    sobre: 'seção cujo conteúdo o site prende na tela enquanto ela passa, coberto pelas seções vizinhas',
    blocos: faixa(6, 700), marcas: {}, faixas: { quantas: 6, altura: 100 },
    corpo: () => doc('Cortina por classe', ABERTURA + `.bloco{z-index:1}.palco{position:relative;height:100vh}.palco .camada{position:absolute;z-index:0;background:#eee}.palco.preso .camada{position:fixed}`,
      montar(faixa(3, 700)) + `<div class="palco"><div class="camada">${LISTRADA}</div></div>` + montar(faixa(3, 700, 4)),
      `const s=document.querySelector('.palco'),ver=()=>{const r=s.getBoundingClientRect();s.classList.toggle('preso',r.top<innerHeight&&r.bottom>0)};addEventListener('scroll',()=>requestAnimationFrame(ver));ver()`)
  },

  'conversa-azulejo': {
    sobre: 'conversa com papel de parede que se repete atrás das mensagens',
    blocos: faixa(18, 400), antes: 60, marcas: { topo: 1, rodape: 1 }, padrao: 40,
    corpo: () => doc('Conversa com azulejo', CONVERSA + `.papel{position:absolute;inset:0;background:${AZULEJO}}`,
      `<div class="casca"><div class="papel"></div><div class="cab">Contato${marca('topo')}</div><div class="msgs">${montar(faixa(18, 400))}</div><div class="pe">Digite uma mensagem${marca('rodape')}</div></div>`)
  },

  'app-papel': {
    sobre: 'conversa em que o papel de parede é o fundo do próprio aplicativo, em volta da caixa que rola',
    blocos: faixa(18, 400), antes: 60, marcas: { topo: 1, rodape: 1 }, padrao: 40,
    corpo: () => doc('App com papel de parede', CONVERSA + `.casca{background:${AZULEJO}}`,
      `<div class="casca"><div class="cab">Contato${marca('topo')}</div><div class="msgs">${montar(faixa(18, 400))}</div><div class="pe">Digite uma mensagem${marca('rodape')}</div></div>`)
  },

  'capa-alta': {
    sobre: 'capa um pouco mais alta que a tela, com o fundo preso atrás dela',
    blocos: faixa(6, 700), antes: 850, marcas: {}, faixas: { quantas: 7, altura: 100 },
    corpo: () => doc('Capa alta', ABERTURA + `.capa1{height:850px}.pe1{position:absolute;right:80px;bottom:0;width:300px;height:100px;background:#4363d8}`,
      `<div class="camada">${LISTRADA}<div class="pe1"></div></div><header class="capa1">Capa</header>` + montar(faixa(6, 700)))
  },

  'rodape-revelado': {
    sobre: 'rodapé preso atrás da página, que só aparece quando o conteúdo termina de passar',
    blocos: faixa(6, 700), marcas: {}, faixas: { quantas: 3, altura: 100 },
    corpo: () => doc('Rodapé que se revela', `main{position:relative;margin-bottom:400px;background:#fff}.fim{position:fixed;left:0;right:0;bottom:0;height:400px;background:#eee}
      .fim i{position:absolute;right:80px;top:50px;width:300px;height:300px;background:${listras(3)}}`, `<div class="fim"><i></i></div><main>${montar(faixa(6, 700))}</main>`)
  },

  granulado: {
    sobre: 'véu colorido na frente da página inteira, que deixa o clique passar',
    blocos: faixa(8, 700), marcas: {}, padrao: 40,
    corpo: () => doc('Véu na frente', `.veu{position:fixed;inset:0 0 0 60px;z-index:99;pointer-events:none;background:linear-gradient(rgba(230,25,75,.5) 50%,transparent 50%) 0 0/40px 40px}`, montar(faixa(8, 700)) + '<div class="veu"></div>')
  },

  'fundo-falso': {
    sobre: 'degradê da página inteira feito com body::before',
    blocos: faixa(8, 700), marcas: {}, liso: 4,
    corpo: () => doc('Degradê com ::before', `body::before{content:"";position:fixed;inset:0;z-index:-1;background:linear-gradient(#ffc2d1,#a8d8ff)}.bloco,.bloco:nth-of-type(even){background:transparent}`, montar(faixa(8, 700)))
  },

  'foto-fixa': {
    sobre: 'foto presa atrás da página inteira: ela se repete a cada tela, mas o conteúdo sai inteiro',
    blocos: faixa(8, 700), marcas: {},
    corpo: () => doc('Foto fixa', `.foto{position:fixed;inset:0;z-index:-1;background:url(/foto/1/1000x640.png) center/cover}.bloco,.bloco:nth-of-type(even){background:transparent}`, '<div class="foto"></div>' + montar(faixa(8, 700)))
  },

  'app-degrade': {
    sobre: 'app com degradê na própria caixa que rola',
    blocos: faixa(12, 500), antes: 60, marcas: { topo: 1, rodape: 1 }, liso: 4,
    corpo: () => doc('App com degradê', CONVERSA + `.msgs{background:linear-gradient(#ffc2d1,#a8d8ff)}`,
      `<div class="casca"><div class="cab">App${marca('topo')}</div><div class="msgs">${montar(faixa(12, 500))}</div><div class="pe">Rodapé${marca('rodape')}</div></div>`)
  },

  pino: {
    sobre: 'seção que fica parada na tela enquanto a página rola, com uma peça se mexendo dentro dela',
    blocos: faixa(6, 700), marcas: {}, faixas: { quantas: 4, altura: 100 },
    corpo: () => doc('Seção parada', PECA + '.espaco{height:2200px;position:relative}', montar(faixa(2, 700)) + `<div class="espaco">${bloco(3, 700, '<div class="peca"></div>')}</div>` + montar(faixa(3, 700, 4)),
      `const e=document.querySelector('.espaco'),s=e.firstElementChild,p=s.querySelector('.peca');
      function mover(){const y=-e.getBoundingClientRect().top,anda=Math.min(1500,Math.max(0,y));
        s.style.cssText='height:700px;width:'+e.clientWidth+'px;'+(y>0&&y<1500?'position:fixed;top:0;left:0;':'')+'transform:translate(0px,'+(y>=1500?1500:0)+'px)';
        p.style.transform='translateX('+(-anda*.1).toFixed(1)+'px)'}
      addEventListener('scroll',()=>requestAnimationFrame(mover));mover();`)
  },
  'pino-no-meio': {
    sobre: 'peça que o site prende no meio da tela, antes de ela chegar ao alto, e devolve mais abaixo',
    blocos: faixa(6, 700), marcas: {}, faixas: { quantas: 3, altura: 100 },
    corpo: () => doc('Peça presa no meio', `.trilho{position:absolute;right:80px;top:1290px;height:1800px;width:300px}.peca2{width:300px;height:300px;background:${listras(3)}}`,
      montar(faixa(6, 700)) + '<div class="trilho"><div class="peca2"></div></div>',
      `const t=document.querySelector('.trilho'),p=t.firstElementChild;
       addEventListener('scroll',()=>{const y=Math.round((innerHeight-300)/2)-t.getBoundingClientRect().top;
         p.style.cssText=y<0?'':y>1500?'transform:translateY(1500px)':'position:fixed;top:'+Math.round((innerHeight-300)/2)+'px'});`)
  },
  'menu-preso': {
    sobre: 'menu lateral alto que o site prende na tela trocando uma classe: a dele, e mais abaixo a do corpo da página',
    blocos: faixa(8, 700), marcas: {}, faixas: { quantas: 12, altura: 100 },
    corpo: () => doc('Menu preso por classe', `.coluna{position:absolute;right:80px;width:300px;height:1500px}.menu{width:300px;height:600px;background:${listras(6)}}
      .menu.preso,.embaixo .segundo{position:fixed;top:60px}.fim .menu{display:none}`,
      montar(faixa(8, 700)) + '<div class="coluna" style="top:300px"><div class="menu"></div></div><div class="coluna" style="top:2900px"><div class="menu segundo"></div></div>',
      `const [a,b]=document.querySelectorAll('.coluna');
       addEventListener('scroll',()=>{const perto=(n)=>n.getBoundingClientRect().top<60&&n.getBoundingClientRect().bottom>660;
         a.firstElementChild.classList.toggle('preso',perto(a));document.body.classList.toggle('embaixo',perto(b))});`)
  },
  'menu-com-calco': {
    sobre: 'menu lateral que o site prende na tela, deixando no lugar dele um espaço vazio ou uma cópia escondida',
    blocos: faixa(8, 700), marcas: {}, faixas: { quantas: 16, altura: 100 },
    corpo: () => doc('Menu preso com calço', `.coluna{position:absolute;right:80px;width:300px;height:1500px}.menu{height:600px;background:${listras(6)}}.resto{height:200px;background:${listras(2)}}
      .menu.preso{position:fixed;top:60px;width:300px;margin-top:0}.menu{margin-top:20px}`,
      montar(faixa(8, 700)) + [300, 2900].map((y) => `<div class="coluna" style="top:${y}px"><div class="menu"></div><div class="resto"></div></div>`).join(''),
      `const [a,b]=document.querySelectorAll('.coluna'),[m,n]=document.querySelectorAll('.menu');
       const vazio=document.createElement('div'),copia=n.cloneNode();vazio.style.height='620px';copia.style.visibility='hidden';
       const perto=(c)=>c.getBoundingClientRect().top<40&&c.getBoundingClientRect().bottom>680;
       addEventListener('scroll',()=>{
         if(perto(a)){m.style.cssText='position:fixed;top:60px;width:300px;margin-top:0';m.after(vazio)}else{m.style.cssText='';vazio.remove()}
         n.classList.toggle('preso',perto(b));if(perto(b))n.before(copia);else copia.remove()});`)
  },
  'rolagem-falsa': {
    sobre: 'site que desliza o conteúdo por conta própria, dentro de uma camada fixa, sempre um pouco atrasado',
    blocos: faixa(9, 700), marcas: { topo: 1 }, antes: 60,
    corpo: () => doc('Rolagem falsa', `#tela{position:fixed;inset:0;overflow:hidden}#conteudo{padding-top:60px;will-change:transform}${TOPO_FIXO}`,
      `${CAB}<div id="tela"><div id="conteudo">${montar(faixa(9, 700))}</div></div>`,
      `const c=document.querySelector('#conteudo');let atual=0;document.body.style.height=c.offsetHeight+'px';
      (function andar(){atual+=(scrollY-atual)*.12;if(Math.abs(scrollY-atual)<.2)atual=scrollY;c.style.transform='translate3d(0,'+(-atual)+'px,0)';requestAnimationFrame(andar)})();`)
  },
  'cabecalho-some': {
    sobre: 'cabeçalho que some ao descer e volta ao subir, controlado por atributo',
    blocos: faixa(8, 700), antes: 60, marcas: { topo: 1 },
    corpo: () => doc('Cabeçalho que some', `body{padding-top:60px}${TOPO_FIXO}.topo{transition:transform .3s}.topo[data-escondido=sim]{transform:translateY(-100%)}`, CAB + montar(faixa(8, 700)),
      `let y0=0;const t=document.querySelector('.topo');addEventListener('scroll',()=>{t.dataset.escondido=scrollY>y0?'sim':'nao';y0=scrollY});`)
  },

  'conversa-fundo': {
    sobre: 'conversa com papel de parede solto atrás das mensagens',
    blocos: faixa(18, 400), antes: 60, marcas: { topo: 1, rodape: 1 }, fundo: COR.fundo,
    corpo: () => doc('Conversa com papel de parede', `html,body{height:100%;overflow:hidden}.casca{position:relative;height:100vh}
      .cab{position:relative;z-index:2;height:60px;background:#0f1720;color:#fff;padding:16px 80px}.papel{position:absolute;inset:0;background:#${COR.fundo}}
      .msgs{position:relative;z-index:1;height:calc(100vh - 120px);overflow-y:auto;color:#fff}.pe{position:relative;z-index:2;height:60px;background:#e8edf3;padding:18px 80px}
      .bloco,.bloco:nth-of-type(even){background:transparent}`,
      `<div class="casca"><div class="papel"></div><div class="cab">Contato${marca('topo')}</div><div class="msgs">${montar(faixa(18, 400))}</div><div class="pe">Digite uma mensagem${marca('rodape')}</div></div>`)
  },

  'altura-estimada': {
    sobre: 'seções que o navegador só mede quando chegam perto (content-visibility)',
    blocos: faixa(12, 700), antes: 60, marcas: { topo: 1 },
    corpo: () => doc('Altura estimada', `body{padding-top:60px}${TOPO_FIXO}.secao{content-visibility:auto;contain-intrinsic-size:300px}`,
      CAB + faixa(12, 700).map(([n, h]) => `<div class="secao">${bloco(n, h)}</div>`).join(''))
  },

  fotos: {
    sobre: 'página com fotos grandes, que pesam no arquivo',
    blocos: faixa(6, 900), marcas: { topo: 1 }, antes: 60,
    corpo: () => doc('Página de fotos', `body{padding-top:60px}${TOPO_FIXO}`, CAB + montar(faixa(6, 900), (n) => `<p>${TEXTO}</p><img width="1000" height="640" src="/foto/${n}/1000x640.png" alt="">`))
  },

  desenho: { sobre: 'arquivo SVG aberto direto no navegador', tipo: 'image/svg+xml', corpo: () => `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="2600"><rect width="900" height="2600" fill="#fff"/>${Array.from({ length: 26 }, (_, i) => `<circle cx="${100 + (i % 7) * 100}" cy="${50 + i * 100}" r="40" fill="hsl(${i * 14} 70% 50%)"/>`).join('')}</svg>` },
  imagem: { sobre: 'imagem aberta direto no navegador', corpo: () => '', tipo: 'text/html' }
};
