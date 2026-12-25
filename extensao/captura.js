// A captura do começo ao fim: prepara a página, fotografa tela por tela, emenda e devolve a imagem.
//
// O truque da velocidade é fotografar logo e conferir depois. Página parada passa direto, sem
// nenhuma espera fixa. Se algo mudou enquanto a foto era tirada (imagem chegando, animação, rolagem
// da pessoa), a mesma tela é fotografada de novo.

import { MotorDepurador, MotorVisivel, Falha, SemMemoria, comLimite, dormir } from './motores.js';
import { Costura, diferencas, escolherEmenda, linhaLisa } from './costura.js';

const ALTURA_MAXIMA = 120000;   // px da página: a rolagem infinita para aqui
const LARGURA_MAXIMA = 10000;   // px da página
const MARGEM = 0.05;            // faixa do alto de cada foto que fica com a foto anterior
const FOLGA = 6;                // linhas iguais nas duas fotos, dos dois lados da emenda, para ela não aparecer
const NADA = 1e9;               // "nenhuma linha", como em pagina.js

const AVISO_VISIVEL = {
  pdf: 'Este é um PDF aberto no Chrome. Salvei só a página que está na tela; para ter o arquivo inteiro, use o botão de baixar do próprio leitor.',
  protegida: 'O Chrome protege esta página e não deixa nenhuma extensão rolar nela. Salvei só a parte visível.',
  bloqueada: 'O Chrome não me deixou entrar nesta página. Salvei só a parte visível.'
};

/** Conversa com o que foi injetado na página. Toda pergunta tem prazo para resposta. */
class Pagina {
  saiu = new Promise(() => {}); // só responde, com erro, se a página sair do ar

  constructor(tabId) {
    this.tabId = tabId;
    chrome.runtime.onConnect.addListener(this.#aoLigar);
  }

  /** A linha que `preparar` abre com a extensão cai assim que a página recarrega, e também quando ela só volta ao normal. */
  #aoLigar = (porta) => {
    if (porta.name !== 'pagina' || porta.sender.tab?.id !== this.tabId) return;
    this.saiu = new Promise((_, erro) => porta.onDisconnect.addListener(() => { this.pedir('olhar').catch(erro); }));
    this.saiu.catch(() => {});
  };

  static async abrir(tabId) {
    const limite = (p) => comLimite(p, 7000, 'A página não respondeu. Veja se ela está travada ou com alguma janela de aviso aberta e tente de novo.');
    await limite(chrome.scripting.executeScript({ target: { tabId }, files: ['pagina.js'], injectImmediately: true }));
    await limite(chrome.scripting.insertCSS({ target: { tabId, allFrames: true }, files: ['pagina.css'], origin: 'USER' }));
    return new Pagina(tabId);
  }

  async pedir(metodo, ...args) {
    const [r] = await comLimite(chrome.scripting.executeScript({
      target: { tabId: this.tabId },
      func: (m, a) => (globalThis.__paginaInteira ? { valor: globalThis.__paginaInteira[m](...a) ?? null } : null),
      args: [metodo, args],
      injectImmediately: true
    }), 12000, 'A página parou de responder no meio da captura.');
    if (!r?.result) throw new Falha('recarregou', 'A página foi recarregada no meio da captura.');
    return r.result.valor;
  }

  async fechar() {
    chrome.runtime.onConnect.removeListener(this.#aoLigar);
    await this.pedir('restaurar').catch(() => {});
    const limpar = chrome.scripting.removeCSS({ target: { tabId: this.tabId, allFrames: true }, files: ['pagina.css'], origin: 'USER' });
    await comLimite(limpar, 3000, '').catch(() => {}); // página travada não responde nem a isto
  }
}

/** Páginas onde nenhuma extensão entra: guarda o que está na tela e explica o motivo. */
async function soVisivel(aba, motivo) {
  const olhar = () => chrome.tabs.get(aba.id).catch(() => { throw new Falha('fechou', 'A aba foi fechada.'); });
  const antes = await olhar();
  const endereco = await comLimite(chrome.tabs.captureVisibleTab(antes.windowId, { format: 'png' }), 10000, '').catch(() => null);
  const { active, status } = await olhar();
  // Esta foto pega a aba que estiver à frente, seja qual for.
  if (!antes.active || !active) throw new Falha('saiu', 'O Chrome só fotografa esta página com a aba à frente, e você já estava em outra. Clique em “Tentar de novo” e espere a imagem abrir.');
  if (!endereco) {
    // O clique só dá acesso depois que a página nova mostra alguma coisa: antes disso, a tela ainda é a da anterior.
    if (status === 'loading') throw new Falha('carregando', 'A página ainda não apareceu. Espere ela carregar e clique no ícone da extensão outra vez.');
    const arquivos = await chrome.extension.isAllowedFileSchemeAccess().catch(() => true);
    throw new Falha('bloqueada', 'O Chrome não deixa a extensão ver esta página.' + (arquivos ? '' :
      ' Se ela é um arquivo do seu computador, abra chrome://extensions, clique em “Saiba mais” na Página Inteira e ligue “Permitir acesso a URLs de arquivo”.'));
  }
  const blob = await (await fetch(endereco)).blob();
  const foto = await createImageBitmap(blob), { width: largura, height: altura } = foto;
  foto.close();
  return { titulo: aba.title, url: aba.url, partes: [{ blob, largura, altura }], largura, altura, dpr: largura / (aba.width || largura), avisos: [AVISO_VISIVEL[motivo]], modo: 'visivel', telas: 1 };
}

/** Sem a permissão "tabs" o Chrome quase nunca conta o endereço da aba protegida: o que resta é o texto do erro. */
const motivoDoBloqueio = (url = '', erro = '') =>
  /^(?!https?:)[a-z-]+:/.test(url) || /(chrome|edge|brave|about|devtools)[a-z-]*:|gallery/i.test(erro) ? 'protegida' : 'bloqueada';

/**
 * @param aba       aba do Chrome (chrome.tabs.Tab)
 * @param controle  { cancelado, parar }: a pessoa pode mudar no meio
 * @param semRolar  desloca a página em vez de rolar (para sites que desfazem a rolagem)
 */
export function capturar(aba, { controle, semRolar = false, aoProgresso = () => {}, aoFotografar = () => {} }) {
  return new Captura(aba, { controle, semRolar, aoProgresso, aoFotografar }).fazer();
}

class Captura {
  avisos = [];
  telas = 0;
  esperado = 0;       // ms parados esperando a página
  semImagem = 0;      // imagens que não chegaram a tempo
  chegando = false;   // a página ainda estava carregando quando a captura começou
  passou = false;     // algum pedaço se completou depois da foto, e não dava mais para voltar
  desistencias = 0;   // telas em que alguma imagem não chegou
  agitada = 0;        // ms gastos com telas que não paravam de mudar
  viva = false;       // a página reage à rolagem (troca classes, busca conteúdo)
  atencao = 4;        // próximas telas em que vale dar um tempo depois da foto, para a página reagir
  atrasos = [];       // quanto o conteúdo que entra ao rolar demorou para ficar pronto em cada tela, em ms
  retornos = [];      // linhas para onde voltou, para refazer um trecho que mudou depois da foto
  recomecos = 0;      // vezes em que o que mudou obrigou a recomeçar do alto
  ultimoLote = -1;    // linha em que entrou o último lote de conteúdo acima do que já estava na imagem
  tardou = 0;         // quanto a página demora para encher um lugar vazio que acabou de aparecer, em ms
  porTela = 0;        // próximas telas em que esperar por isso, porque correr na frente não bastou
  base = 0;           // linha da imagem em que começa a área que rola: acima fica a barra de cima do aplicativo
  cresceu = 0;        // quanto a página demorou para crescer da última vez, em ms
  sobe = false;       // ela busca conteúdo antigo ao chegar no alto: antes de fotografar, é preciso trazer tudo
  feito = 0;          // linhas da imagem que já estão prontas
  faltouMemoria = false;
  chamado = 0;        // altura da página quando pedimos o próximo pedaço com antecedência
  tinha = 0;          // quanto a página tinha para rolar antes de a barra amarela mudar o tamanho dela
  encolheu = false;   // ela se refez e não voltou a ter o que tinha
  conferiu = false;   // já olhamos se a página que cabia na tela cresceu depois da foto
  adiantado = 0;
  tempos = {};        // ms gastos em cada etapa, guardados com a captura para diagnóstico

  constructor(aba, opcoes) {
    this.aba = aba;
    this.relogio = this.inicio = performance.now();
    Object.assign(this, opcoes);
  }

  /**
   * Quanto esperar quando a rolagem faz entrar conteúdo: com folga no começo, depois o que a página
   * mostrou precisar. É o valor do meio das três últimas telas: um atraso isolado não segura as outras.
   */
  get calma() {
    const ultimos = this.atrasos.slice(-3).sort((a, b) => a - b);
    return Math.min(1500, ultimos.length < 3 ? Math.max(330, (ultimos.at(-1) ?? 0) * 1.4 + 60) : ultimos[1] * 1.4 + 60);
  }

  marcar(etapa) {
    const agora = performance.now();
    this.tempos[etapa] = Math.round((this.tempos[etapa] || 0) + agora - this.relogio);
    this.relogio = agora;
  }

  async fazer() {
    const { aba, aoProgresso } = this;
    aoProgresso({ fase: 'preparando' });
    try {
      try {
        await this.esperarPagina();
        this.pagina = await Pagina.abrir(aba.id);
      } catch (e) {
        if (e instanceof Falha) throw e;
        if (/No tab with id/i.test(e.message)) throw new Falha('fechou', 'A aba foi fechada.');
        return await soVisivel(aba, motivoDoBloqueio(aba.url, e.message));
      }
      const pagina = await this.pagina.pedir('olhar', true);
      if (pagina.arquivo === 'application/pdf') return await soVisivel(aba, 'pdf');
      this.tinha = pagina.rola;
      this.marcar('entrar');
      this.motor = await this.escolherMotor(pagina.url);
      this.marcar('motor');
      await this.assentar();
      this.marcar('assentar');

      const altura = await this.insistir();
      this.chegando &&= (await this.pagina.pedir('olhar', true)).chegando;
      aoProgresso({ fase: 'montando' });
      this.anotarAvisos(altura);
      // A página volta ao normal antes de montar a imagem: a pessoa já pode continuar usando.
      await this.soltar();
      this.marcar('soltar');
      this.aoFotografar();
      const partes = await this.costura.terminar(altura), pronta = partes.reduce((s, p) => s + p.altura, 0);
      if (pronta < altura || this.faltouMemoria) this.avisos.push('Faltou memória no computador e a captura parou antes do fim. Feche algumas abas e capture de novo.');
      this.marcar('montar');
      return {
        titulo: pagina.titulo || aba.title || '', url: pagina.url, partes, largura: this.costura.largura, altura: pronta, dpr: this.dpr,
        avisos: this.avisos, modo: this.semRolar ? 'semRolar' : 'rolando', motor: this.motor.nome, telas: this.telas, tempos: this.tempos
      };
    } catch (e) {
      this.costura?.descartar();
      throw this.traduzir(e);
    } finally {
      await this.soltar();
    }
  }

  /**
   * O Chrome só deixa a extensão entrar quando a página acaba de chegar. Um arquivo de fora que não responde
   * segura isso por minutos, com a página já na tela: passado um tempo, ela é capturada assim mesmo.
   */
  async esperarPagina() {
    const { controle } = this, inicio = performance.now();
    const pronta = chrome.scripting.executeScript({ target: { tabId: this.aba.id }, func: () => 0 });
    while (!(await Promise.race([pronta, dormir(100)]))) {
      if (controle.cancelado) throw new Falha('cancelada', 'A página voltou ao normal.');
      const passou = performance.now() - inicio;
      if (passou > 900) this.aoProgresso({ fase: 'esperando' });
      if (passou < 5000 && !controle.parar) continue;
      controle.parar = false;
      this.chegando = true;
      break;
    }
  }

  /** Recomeça sozinha quando a janela muda de tamanho, quando a página se refaz ou quando o site não deixa rolar. */
  async insistir() {
    for (let vez = 1; ; vez++) {
      const m = this.m = await this.pagina.pedir('preparar', { semRolar: !!this.semRolar });
      this.dpr = m.dpr;
      this.marcar('preparar');
      try {
        if (m.max < Math.min(this.tinha * 0.5, m.jh)) throw new Falha('mudou', 'A página está se refazendo.');
        const altura = await this.fotografarTudo();
        this.marcar('fotografar');
        return altura;
      } catch (e) {
        if (e.motivo === 'memoria' && this.feito) {
          this.faltouMemoria = true;
          return this.feito;
        }
        if (e.motivo === 'naoRola' && !this.semRolar) this.semRolar = 'sozinha';
        else if (e.motivo !== 'mudou' || vez > 6) throw e;
        this.costura?.descartar();
        this.costura = null;
        this.feito = 0;
        this.avisos = [];
        this.passou = false;
        this.ultimoLote = -1;
        await this.pagina.pedir('restaurar');
        await this.esperarVoltar();
        this.marcar('recomecar');
      }
    }
  }

  /** Leitor que se remonta quando a janela muda fica vazio por um instante: espera ele voltar a rolar. */
  async esperarVoltar() {
    for (const prazo = performance.now() + 5000; ;) {
      const { rola, jh } = await this.pagina.pedir('olhar', true);
      if (rola >= Math.min(this.tinha * 0.5, jh)) return;
      if (performance.now() > prazo) break;
      this.conferirControle();
      await dormir(100);
    }
    this.tinha = 0;
    this.encolheu = true;
  }

  async soltar() {
    const { pagina, motor } = this;
    this.pagina = null;
    if (pagina) await pagina.fechar();
    await motor?.fechar();
  }

  traduzir(e) {
    if (this.controle.cancelado || this.motor?.solto === 'canceled_by_user') return new Falha('cancelada', 'A página voltou ao normal.');
    if (e instanceof Falha && e.motivo !== 'recarregou') return e;
    if (this.motor?.solto || /No tab with id|tab was closed|Cannot find.*tab/i.test(e.message)) return new Falha('fechou', 'A aba foi fechada no meio da captura.');
    if (e instanceof Falha) return e;
    if (/Frame with ID|frame was removed|Detached|Cannot access contents/i.test(e.message)) return new Falha('recarregou', 'A página foi recarregada no meio da captura.');
    if (/memory|allocation|quota/i.test(e.name + e.message)) return new SemMemoria();
    return e;
  }

  conferirControle() {
    if (this.controle.cancelado || this.motor.solto) throw new Falha('cancelada', 'Captura cancelada.');
  }

  async escolherMotor(url) {
    const aoPausar = (fase) => this.aoProgresso({ fase });
    if (chrome.debugger) {
      try {
        return await MotorDepurador.abrir(this.aba.id, url, { aoPausar });
      } catch (e) {
        console.warn('Página Inteira: sem depurador, sigo com a foto comum.', e.message);
      }
    }
    return new MotorVisivel(this.aba.id, { aoPausar });
  }

  /** A barra amarela do Chrome empurra a página ao aparecer: espera a janela parar de mudar de tamanho. */
  async assentar() {
    if (this.motor.nome !== 'depurador') return;
    let j = await this.pagina.pedir('olhar');
    for (let i = 0, iguais = 0; i < 20 && iguais < 2; i++) {
      await dormir(35);
      const n = await this.pagina.pedir('olhar');
      iguais = n.jh === j.jh && n.jw === j.jw ? iguais + 1 : 0;
      j = n;
    }
    if (j.pinca > 1.01) await this.motor.comando('Emulation.setPageScaleFactor', { pageScaleFactor: 1 }).catch(() => {});
  }

  /** Se a página recarrega com um pedido de foto no ar, a resposta nunca chega e o Chrome não avisa. */
  seSair(pedido) { return Promise.race([pedido, this.pagina.saiu]); }

  foto() { return this.seSair(this.motor.foto()); }

  // ---------- a volta completa pela página ----------

  async fotografarTudo() {
    const { m, dpr, motor, pagina } = this;
    const rapido = motor.nome === 'depurador';
    const sobreposicao = rapido ? 0.25 : 0.12;
    const px = (v) => Math.round(v * dpr);
    const elemento = m.tipo === 'elemento';

    let colunas = [0], largura = px(elemento ? m.larguraJanela : m.regiao.w);
    const sobraLado = m.larguraTotal - m.regiao.w;
    if (sobraLado > Math.max(40, m.regiao.w * 0.04)) {
      const total = Math.min(m.larguraTotal, LARGURA_MAXIMA);
      if (total < m.larguraTotal) this.avisos.push(`A página é larga demais (${Math.round(m.larguraTotal)} px). Capturei os primeiros ${LARGURA_MAXIMA} px da largura.`);
      colunas = [];
      for (let x = 0; x < total - m.regiao.w; x += Math.floor(m.regiao.w)) colunas.push(x);
      colunas.push(total - m.regiao.w);
      largura = px(total);
    }

    if (m.conversa || this.sobe) await this.subirTudo();

    let fase = m.max < 2 ? 'unica' : 'primeira';
    let y = 0;              // onde a página deve estar para a próxima foto (px da página)
    let fim = 0;            // linhas do conteúdo já desenhadas (px reais)
    let base = this.base = 0;
    let rodape = null;      // o que existe abaixo da área que rola, para fechar a imagem
    let lados = null;
    const largar = (foto) => { if (foto !== rodape?.foto) foto.close(); };
    let aceito = null;      // até que linha a imagem está pronta (px da página), para a página vigiar esse trecho
    let anterior = null;    // a última foto aceita, para conferir a emenda com a próxima
    let voltas = 0, parada = 0;
    let paradas = [];       // cada tela aceita: até que linha foi e quando chegamos nela

    /**
     * O que está na imagem a partir de `linha` ficou velho: volta e refaz. Só duas vezes no mesmo lugar,
     * porque desenho que nunca para não ficaria igual nem na terceira. Devolve false se não adianta voltar.
     */
    const refazer = async (linha, tarde, altura, recicla) => {
      const alto = altura * dpr, doAlto = linha < alto * 0.9 || linha < this.costura.pronto - base;
      const { lote = false, cheia = NADA, ensina = true } = tarde || {};
      // Lote novo acima do rodapé não gasta as voltas: cada um faz a imagem avançar.
      const chega = lote ? linha <= this.ultimoLote : this.retornos.length > 11 || this.retornos.filter((l) => Math.abs(l - linha) < alto * 0.75).length > 1;
      if (chega || (doAlto && (this.recomecos > 1 || performance.now() - this.inicio > 20000))) {
        this.passou ||= cheia < NADA;
        return false;
      }
      if (lote) this.ultimoLote = linha;
      else {
        this.retornos.push(linha);
        this.viva = true;
        this.atencao = Infinity;
      }
      const demora = tarde ? Math.min(1000, tarde.quando - (paradas.find((p) => p.ate > linha)?.chegou ?? tarde.quando - this.calma)) : 0;
      if (tarde && ensina) {
        this.atrasos.push(demora, demora, demora);
        if (cheia < NADA) this.tardou = Math.max(this.tardou, demora);
      }
      if (anterior) largar(anterior.foto);
      anterior = null;
      if (doAlto) {
        this.recomecos++;
        throw new Falha('mudou', 'O começo da página mudou depois da foto.');
      }
      fim = linha;
      paradas = paradas.filter((p) => p.ate <= linha);
      let ponto = await pagina.pedir('retomar', linha / dpr);
      if (ensina && cheia < NADA && rapido && !recicla) {
        // Já tínhamos corrido por aqui e mesmo assim faltou: esta página só enche o que fica à vista.
        if (ponto < this.adiantado) this.porTela = 3;
        await this.adiantar(ponto, altura);
        ponto = await pagina.pedir('retomar', linha / dpr);
      }
      y = Math.max(0, ponto - altura * 0.1);
      return true;
    };

    for (;;) {
      this.conferirControle();
      let t = await this.tela(y, colunas[0], fase, aceito);
      aceito = null;
      if (fase === 'unica' && t.max >= 2) {
        // Cabia na tela, mas cresceu enquanto carregava: vira página que rola.
        t.foto.close();
        fase = 'primeira';
        continue;
      }
      if (fase === 'primeira' || fase === 'unica') this.alturaJanela = t.jh;
      else if (t.jh !== this.alturaJanela && this.telas < 5) {
        // A barra amarela do Chrome acabou de entrar e encolheu a página: refaz o começo.
        t.foto.close();
        throw new Falha('mudou', 'A janela mudou de tamanho no começo da captura.');
      }
      const g = t.regiao, foto = t.foto;
      const rx = px(g.x), ry = px(g.y), rw = Math.min(px(g.w), foto.width - rx), rh = Math.min(px(g.y + g.h), foto.height) - ry;
      const topo = Math.round((t.y - t.andado) * dpr);
      if (px(t.max - t.andado) + rh < fim * 0.5) {
        // Ficou menor do que a imagem que já existe: o site jogou o conteúdo fora e está refazendo.
        foto.close();
        throw new Falha('mudou', 'A página se refez no meio da captura.');
      }

      const previsto = fim ? Math.min(fim, anterior?.cortada ? fim : topo + Math.round(rh * MARGEM)) : 0;
      const emenda = anterior ? this.acharEmenda(anterior, foto, { rx, ry, rw, topo }, previsto) : { linha: previsto, certa: true };
      // Um pedaço já fotografado mudou depois da foto: a página reage com atraso. Se ele ainda está à
      // vista, quem confirma são os pixels.
      const { tarde } = t;
      const discorda = emenda.linha !== previsto || !emenda.certa;
      let velha = tarde ? Math.min(discorda ? tarde.vista : NADA, tarde.cheia, this.viva ? NADA : tarde.resto) : NADA;
      let estranha = velha === NADA && !emenda.certa && !anterior.primeira && !t.presa;
      if (discorda && (estranha || (velha < NADA && velha === tarde.vista)) && await this.mexeSozinha(foto, { rx, ry, rw }, previsto - topo, anterior.ate - topo)) {
        velha = NADA;
        estranha = false;
      }
      if (fim && (velha < NADA || estranha)) {
        const linha = Math.min(velha < NADA ? Math.round(velha * dpr) : fim, anterior ? anterior.de : fim);
        if (await refazer(linha, velha < NADA ? tarde : null, g.h, t.recicla)) {
          foto.close();
          continue;
        }
      }
      if (topo > fim && t.y > 0 && voltas < 5) {
        // O conteúdo subiu (cabeçalho que encolheu, por exemplo): volta um pouco para não pular linhas.
        voltas++;
        foto.close();
        y = Math.max(0, t.y - (topo - fim) / dpr - g.h * 0.1);
        continue;
      }
      voltas = 0;
      this.semImagem = t.perdidas;
      if (t.cresce) this.cresceu ||= 700;

      if (!this.costura) {
        this.costura = new Costura({ largura, fundo: m.fundo, previsao: px(t.max) + px(m.jh) });
        if (elemento) {
          base = this.base = ry;
          await this.costura.desenhar(foto, 0, 0, largura, ry, 0, 0);
          const baixo = Math.min(foto.height, px(t.jh)) - ry - rh;
          lados = [[0, rx], [rx + rw, largura - rx - rw]].filter(([, w]) => w > 0)
            .map(([x, w]) => ({ x, w, linha: linhaLisa(foto, x, ry, w, rh) }));
          rodape = { foto, y: ry + rh, h: baixo };
          for (const l of lados) await this.costura.desenhar(foto, l.x, ry, l.w, rh, l.x, base);
        }
      }

      const de = fim ? Math.max(this.costura.pronto - base, emenda.linha) : 0;
      let ate = topo + rh, noFim = t.y >= t.max - 1;
      // Bloco que mal apontou no pé da tela e ainda está em branco fica para a próxima foto.
      if (t.corte && !noFim && topo + px(t.corte) > de + rh * 0.1) ate = topo + px(t.corte);
      // Fundo preso na janela que reaparece mais abaixo: cada abertura pede a sua foto, até no fim da página.
      if (t.outra && topo + px(t.outra) > de + FOLGA * 2) ate = Math.min(ate, topo + px(t.outra));
      const cortada = ate < topo + rh;
      if (cortada) noFim = false;
      if (ate > de) {
        await this.costura.desenhar(foto, rx, ry + de - topo, Math.min(rw, largura), ate - de, elemento ? rx : px(t.x), base + de);
        for (const x of colunas.slice(1)) {
          const c = await this.tela(y, x, 'outras', null);
          await this.costura.desenhar(c.foto, 0, de - topo, rw, ate - de, px(c.x), base + de);
          c.foto.close();
        }
        if (rodape && fim) for (const l of lados) await this.costura.desenhar(rodape.foto, l.x, l.linha, l.w, ate - fim, l.x, base + fim, true);
      }
      if (anterior) largar(anterior.foto);
      anterior = { foto, topo, de, ate, cortada, primeira: fase === 'primeira' };
      paradas.push({ ate, chegou: t.chegou });
      parada = ate > fim ? 0 : parada + 1;
      fim = Math.max(fim, ate);
      aceito = fim / dpr;
      this.feito = base + fim;
      if (fase === 'primeira') fase = 'outras';
      await this.costura.concluirAte(base + topo);

      const total = Math.max(fim, Math.round((t.max - t.andado) * dpr) + rh);
      this.aoProgresso({ fase: 'capturando', feito: fim, total, telas: this.telas });

      if (this.controle.parar) break;
      if (fase === 'unica') {
        // Cabia mesmo na tela, ou ainda estava vazia na hora da foto?
        if (this.semRolar || this.conferiu || (await pagina.pedir('olhar', true)).rola < 24) break;
        this.conferiu = true;
        throw new Falha('mudou', 'A página cresceu depois da foto.');
      }
      if (fim / dpr >= ALTURA_MAXIMA) {
        this.avisos.push(`A página passa de ${ALTURA_MAXIMA.toLocaleString('pt-BR')} pixels ou não tem fim. Parei aí.`);
        break;
      }
      if (noFim) {
        this.marcar('fotografar');
        // Aviso de "carregando" ou bloco que entra deslizando estica a página por um instante, a cada chegada
        // ao fim. Na quarta vez que isso não traz nada novo, o fim é este mesmo, e a imagem está completa.
        const cresceu = parada < 4 && await this.esperarCrescer(t.max, t.y);
        const ultima = this.controle.parar ? null : await this.conferirTudo(aceito, cresceu);
        this.marcar('conferirFim');
        aceito = null;
        if (ultima && await refazer(Math.round(ultima.cheia * dpr), ultima, g.h, t.recicla)) continue;
        if (!cresceu) break;
      }
      if (parada > 3) throw new Falha('naoRola', 'A página não deixou rolar até o fim.');

      y = (ate - rh * (ate < topo + rh ? MARGEM + 0.02 : sobreposicao)) / dpr + t.andado;
      if (!rapido || t.recicla) continue;
      if (this.cresceu && !noFim && t.max !== this.chamado && t.max - y < g.h * 2.5) await this.chamar(t.max);
      else if (this.esperado > 250 || (!this.adiantado && t.adiante + t.guardados > 1)) await this.adiantar(y, g.h);
    }

    if (anterior) largar(anterior.foto);
    if (rodape) {
      if (rodape.h > 0) await this.costura.desenhar(rodape.foto, 0, rodape.y, largura, rodape.h, 0, base + fim);
      rodape.foto.close();
      fim += Math.max(0, rodape.h);
    }
    if (this.controle.parar) this.avisos.push('Você pediu para parar antes do fim. A imagem vai até onde a captura chegou.');
    return base + fim;
  }

  /**
   * Linha em que a foto nova assume. As duas fotos mostram a mesma faixa da página; se algo se mexeu
   * nela (vídeo, carrossel), a emenda vai para a linha mais próxima em que as duas concordam.
   */
  acharEmenda(antes, foto, { rx, ry, rw, topo }, prevista) {
    const h = antes.ate - topo;
    if (h < FOLGA * 2 + 1) return { linha: prevista, certa: true };
    const p = Math.min(prevista - topo, h - FOLGA);
    const { linha, certa } = escolherEmenda(diferencas(antes.foto, rx, ry + topo - antes.topo, foto, rx, ry, rw, h), p, FOLGA);
    return { linha: linha === p ? prevista : topo + linha, certa };
  }

  /**
   * A página mudou, ou é um desenho que nunca para? Tira outra foto do mesmo lugar: se nem as duas
   * seguidas concordam na emenda, voltar para refazer não adianta.
   */
  async mexeSozinha(foto, { rx, ry, rw }, emenda, h) {
    const outra = await (await this.foto()).imagem, p = Math.min(emenda, h - FOLGA);
    const { linha, certa } = escolherEmenda(diferencas(foto, rx, ry, outra, rx, ry, rw, h), p, FOLGA);
    outra.close();
    return !certa || linha !== p;
  }

  /**
   * O lugar que se encheu depois da foto está mesmo vazio na imagem? Lista que troca os itens sozinha
   * também "se enche", mas a imagem já tem uma das versões dela, e voltar só gastaria tempo.
   */
  semEngano(tarde) {
    if (!tarde) return null;
    const { vazios, ...t } = tarde, { dpr } = this;
    for (const v of vazios) {
      const [x, y, w, h] = [v.x * dpr, this.base + v.linha * dpr, (v.direita - v.x) * dpr, (v.pe - v.linha) * dpr].map(Math.round);
      if (v.coube && this.costura?.temConteudo(x, y, w, h)) continue;
      if (v.linha < t.cheia) Object.assign(t, { cheia: v.linha, lote: false, ensina: true });
      t.ha = Math.max(t.ha, v.ha);
    }
    return Math.min(t.vista, t.cheia, t.resto) < NADA ? { ...t, quando: performance.now() - t.ha } : null;
  }

  /** No fim da página: algum pedaço se completou depois da foto? Imagem que ainda não chegou ganha uma última chance. */
  async conferirTudo(aceito, cresceu) {
    const prazo = performance.now() + (cresceu || this.semImagem === 0 || this.ultimaChance ? 0 : 1200);
    for (;;) {
      const { tarde, perdidas } = await this.pagina.pedir('conferir', aceito), ultima = this.semEngano(tarde);
      aceito = null;
      this.semImagem = perdidas;
      if (ultima) return ultima;
      if (!perdidas || performance.now() > prazo || this.controle.parar) break;
      this.ultimaChance = true;
      this.conferirControle();
      await dormir(100);
    }
    return null;
  }

  /** Fotografa um ponto da página e só aceita a foto se nada mudou enquanto ela era tirada. */
  async tela(y, x, fase, aceito) {
    const { pagina, motor, dpr, m, tempos: t } = this;
    const chegou = performance.now();
    const { calma } = this, costumaEntrar = this.atrasos.length > 2;
    const esperados = new Set(), novidades = [];
    const anotar = (r) => {
      const quando = performance.now() - r.desdeChegada;
      if (quando > chegou && !(quando - novidades.at(-1) < 5)) novidades.push(quando);
    };
    let desistir = false, espiando = false, refez = 0, puxada = null, puxadas = 0, atrasada = null;
    for (;;) {
      this.conferirControle();
      const a = performance.now();
      const c = await pagina.pedir('passo', y, x, fase, aceito, desistir, espiando);
      t.passo = Math.round((t.passo || 0) + performance.now() - a);
      aceito = null;
      const nova = this.semEngano(c.tarde), antes = atrasada || nova;
      if (nova) {
        atrasada = {
          ...(nova.cheia < antes.cheia ? nova : antes), cheia: Math.min(nova.cheia, antes.cheia),
          vista: Math.min(nova.vista, antes.vista), resto: Math.min(nova.resto, antes.resto), quando: Math.min(nova.quando, antes.quando)
        };
      }
      anotar(c);
      if (c.cancelar) this.controle.cancelado = true;
      if (c.acima) this.sobe = true;
      if (c.dpr !== dpr || c.jw !== m.jw) throw new Falha('mudou', 'A janela mudou de tamanho no meio da captura.');
      if (c.sumiu) throw new Falha('mudou', 'A página se refez no meio da captura.');
      if (c.desenhando) {
        await dormir(8);
        continue;
      }

      const passou = performance.now() - chegou;
      const rede = motor.baixando(chegou - 30, c);
      for (const p of rede) esperados.add(p);
      // Site com imagem que nunca chega, ou que nunca para de se mexer, vai gastando a paciência.
      const paciencia = [5000, 2000, 1000][Math.min(this.desistencias, 2)];
      const cansou = this.agitada > 4000;
      const chegando = (c.faltam && passou < paciencia) || (c.prometidas && passou < Math.min(1500, paciencia * 0.75)) || (c.pintando && passou < 4000) || (c.letras && passou < 2500) || (c.porEncher && passou < 5000) || (rede.length && passou < 2500);
      const assentando = (refez > 1 && c.sossego < 90 && passou < (cansou ? 500 : 3200)) || (c.surgindo && passou < 4000);
      // Onde a rolagem costuma fazer entrar conteúdo, a página ganha um tempo para reagir antes da foto.
      const reagir = (c.entrou ? calma : this.porTela > 0 ? this.tardou * 1.3 + 40 : costumaEntrar ? 50 : 0) - c.desdeRolou;
      if (chegando || assentando || reagir > 0) {
        if (passou > 900) this.aoProgresso({ fase: 'esperando' });
        const t0 = performance.now();
        await dormir(chegando || assentando ? 35 : Math.min(50, reagir));
        if (chegando || c.surgindo || (refez > 1 && !c.entrou)) this.esperado += performance.now() - t0;
        espiando = chegando || assentando || reagir > 50;
        continue;
      }
      if ((c.faltam || c.prometidas) && !desistir) {
        this.desistencias++;
        desistir = true;
        espiando = false;
        continue;
      }
      if (espiando) {
        espiando = false;
        continue;
      }

      const b = performance.now();
      const { imagem } = await this.foto();
      t.foto = Math.round((t.foto || 0) + performance.now() - b);
      this.telas++;
      if (c.desenha) await dormir(150);
      // Página que reage à rolagem: dá tempo de a reação aparecer. Se ela já teve esse tempo, basta um instante.
      else if (this.atencao > 0) await dormir(c.desdeRolou >= 50 && c.sossego > 90 ? 12 : 45);
      const d = await pagina.pedir('depois', true), foto = await imagem;
      anotar(d);
      if (d.cancelar) this.controle.cancelado = true;

      const puxou = Math.abs(d.y - c.y) > 0.5 || Math.abs(d.x - c.x) > 0.5;
      const tamanho = d.jh !== c.jh || d.jw !== c.jw || Math.abs(foto.width - c.jw * dpr) > 2;
      const novidade = d.mudou || d.faltam > 0 || d.prometidas > 0 || d.pintando > 0 || motor.baixando(chegou - 30, d).length > 0 || (c.desenha && !refez);
      const pronta = () => {
        if (atrasada) novidades.push(performance.now());
        motor.aprender(esperados, novidades);
        if (refez > 1) this.agitada += c.desdeRolou;
        if (c.entrou) this.atrasos.push(c.atraso);
        this.atencao--;
        // Valeu a pena esperar nesta tela? Então vale nas próximas; senão, a página volta a ter pressa.
        this.porTela = this.porTela && novidades.some((n) => n - chegou > this.tardou * 0.4) ? 3 : Math.max(0, this.porTela - 1);
        return { ...c, tarde: atrasada, foto, chegou };
      };
      if (!puxou && !tamanho && !novidade && !d.mexeu) return pronta();

      if (puxou) {
        // A mesma página devolvendo sempre ao mesmo lugar é site que não deixa rolar; a pessoa mexendo varia.
        puxadas = puxada === d.y ? puxadas + 1 : 0;
        puxada = d.y;
        if (puxadas >= 3) throw new Falha('naoRola', 'A página desfaz a rolagem.');
      } else if (novidade) {
        this.viva = true;
        this.atencao = Math.max(this.atencao, 8);
      }
      if (++refez > 60 || passou > (cansou && !puxou && !tamanho ? 700 : 7000)) {
        if (puxou || tamanho) throw new Falha('naoRola', 'A página não ficou parada tempo suficiente para a captura.');
        return pronta();
      }
      foto.close();
    }
  }

  /** No fim da página: ela ainda vai crescer? Espera, cutuca, espera de novo. Devolve true quando cresceu. */
  async esperarCrescer(max, y, semSinal = this.motor.nome === 'depurador' ? Math.max(350, this.tardou * 1.3 + 40) : 1100) {
    const chegou = performance.now(), { cresceu } = this;
    // Quem já cresceu ganha o tempo que costuma levar, antes e depois do cutucão.
    const folga = cresceu ? Math.min(1500, Math.max(500, cresceu * 1.2 + 100)) : semSinal * 0.55;
    let desde = chegou, prazo = chegou + (cresceu ? folga : semSinal * 0.45), cutucou = false, ultimaRede = 0;
    for (;;) {
      if (this.controle.parar) return false;
      this.conferirControle();
      const p = await this.pagina.pedir('depois'), agora = performance.now();
      if (p.max > max + 1) {
        this.cresceu = Math.max(cresceu, agora - desde);
        return true;
      }
      if (this.motor.baixando(chegou - 2500, { todos: true }).length) ultimaRede = agora;
      if (agora > prazo) {
        if (!cutucou) {
          cutucou = true;
          await this.cutucar(y, max, cresceu > 0);
          desde = performance.now();
          prazo = (cresceu ? desde : agora) + folga;
          continue;
        }
        const esperandoRede = agora - ultimaRede < 300 && agora - chegou < 8000;
        // Minimizada, a página não busca o próximo pedaço: quando a janela volta, a espera recomeça.
        if (!esperandoRede) return await this.motor.esperarJanela() ? this.esperarCrescer(max, y, semSinal) : false;
      }
      if (agora - chegou > 900) this.aoProgresso({ fase: 'esperando' });
      await dormir(40);
    }
  }

  /**
   * Recua e volta ao fim. Alguns sites só carregam mais quando percebem o fim chegando de novo; outros, só
   * quando a pessoa passa pelas últimas telas aos poucos (`devagar`).
   */
  async cutucar(y, max, devagar) {
    const { h } = this.m.regiao, lado = y > 0 ? -1 : 1; // no alto de uma conversa, o recuo é para baixo
    for (let d = devagar ? Math.max(h * 5, 3600) : h * 1.3; d > 0; d -= devagar ? h * 0.4 : d) {
      const p = await this.pagina.pedir('correr', Math.max(0, y + lado * d));
      await this.quadro();
      if (p.max > max + 1) break;
    }
    await this.pagina.pedir('correr', y);
  }

  /** Página que cresce no fim: encosta lá antes da hora, e o próximo pedaço vem enquanto este é fotografado. */
  async chamar(max) {
    this.chamado = max;
    await this.pagina.pedir('correr', max);
    await this.quadro();
  }

  /** Conversa: sobe até as mensagens antigas pararem de chegar. */
  async subirTudo() {
    const prazo = performance.now() + 90000;
    for (let { max } = this.m; !this.controle.parar;) {
      this.aoProgresso({ fase: 'conversa' });
      const p = await this.pagina.pedir('correr', 0);
      await this.quadro();
      if (!(await this.esperarCrescer(Math.max(max, p.max), 0, 900))) break;
      ({ max } = await this.pagina.pedir('depois'));
      if (max > ALTURA_MAXIMA) break;
      if (performance.now() > prazo) {
        this.avisos.push('A conversa é longa e as mensagens mais antigas demoraram a chegar. Capturei as que carregaram em um minuto e meio.');
        break;
      }
    }
    this.controle.parar = false;
  }

  /**
   * Corre na frente e volta: as imagens das próximas telas começam a chegar todas juntas, e os
   * efeitos que o site dispara ao rolar acontecem ao mesmo tempo, em vez de um por foto.
   */
  async adiantar(y, altura) {
    if (y < this.adiantado - altura * 2) return;
    let p = await this.pagina.pedir('correr', y);
    if (p.max - y < altura * 2) return;
    for (let i = 0, a = y; i < 40 && a < p.max; i++) {
      this.conferirControle();
      a += altura * 0.9;
      p = await this.pagina.pedir('correr', a);
      await this.quadro();
      this.adiantado = a;
    }
    if (this.tardou) await dormir(this.tardou * 1.3 + 40);
    this.esperado = 0;
  }

  /** Obriga a página a desenhar um quadro, que é quando ela percebe que rolou. */
  async quadro() {
    if (this.motor.nome === 'depurador') {
      await this.seSair(this.motor.fotografar({ format: 'jpeg', quality: 1 }));
    } else await dormir(60);
  }

  anotarAvisos(altura) {
    const { m, avisos } = this;
    if (this.semRolar === 'sozinha') avisos.push('Este site desfaz a rolagem, então capturei sem rolar. Imagens que só carregam ao rolar podem faltar.');
    if (this.encolheu) avisos.push('A página se refez no meio da captura e ficou menor do que era. Se faltar conteúdo, espere ela carregar e capture de novo.');
    if (this.chegando) avisos.push('A página ainda estava carregando. Se faltar conteúdo no fim, espere ela terminar e capture de novo.');
    if (this.passou) avisos.push('Um pedaço da página só apareceu depois da foto e pode ter saído em branco. Capture de novo: agora que ele já carregou, deve sair inteiro.');
    if (this.semImagem) avisos.push(this.semImagem === 1 ? 'Uma imagem da página não chegou a tempo e pode ter saído em branco.' : `${this.semImagem} imagens da página não chegaram a tempo e podem ter saído em branco.`);
    if (m.cortaLados) avisos.push('Há conteúdo escondido para o lado, dentro da área que rola. A imagem mostra só a largura visível.');
    if (altura <= Math.round(m.jh * this.dpr) + 2) {
      if (m.quadroAlheio) avisos.push(`O conteúdo está dentro de um quadro de outro site, que o Chrome não me deixa rolar. Para capturar inteiro, abra direto: ${m.quadroAlheio}`);
      else if (m.telaDesenhada) avisos.push('Este site desenha a tela por conta própria (como mapas e editores). Só dá para capturar o que está aparecendo.');
    }
  }
}
