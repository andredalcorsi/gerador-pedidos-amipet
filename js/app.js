/* =====================================================================
   GERADOR DE PEDIDOS AMIPET — FRONT-END
   Interpreta o texto colado do WhatsApp, usando somente os produtos e
   preços da aba do cliente confirmado. Não se conecta ao WhatsApp.
   A leitura da planilha fica em js/planilha.js e js/fonte-dados.js.
   ===================================================================== */

/* ============ UTILITÁRIOS (reaproveitados e ajustados) ============ */
const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const formatarReais = n => brl.format(n).replace(/ /g, ' ');

function normalizarTexto(str) {
  if (!str) return '';
  return String(str).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

/* Lê "R$ 1.452,60", "1452.60", "187,8"... Retorna NaN se não houver valor positivo. */
function parsePreco(valor) {
  if (valor === null || valor === undefined) return NaN;
  if (typeof valor === 'number') return valor > 0 ? valor : NaN;
  let s = String(valor).replace(/[^\d,.-]/g, '');
  if (!/\d/.test(s)) return NaN;
  if (s.indexOf(',') > -1) s = s.replace(/\./g, '').replace(',', '.');
  else if ((s.match(/\./g) || []).length > 1) s = s.replace(/\.(?=.*\.)/g, '');
  const n = parseFloat(s);
  return (isNaN(n) || n <= 0) ? NaN : n;
}

function escapeHtml(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

const somenteDigitos = s => String(s || '').replace(/\D/g, '');

function cnpjValido(d) {
  if (!/^\d{14}$/.test(d) || /^(\d)\1{13}$/.test(d)) return false;
  const calc = base => {
    const pesos = base.length === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    const r = pesos.reduce((s, p, i) => s + Number(base[i]) * p, 0) % 11;
    return r < 2 ? 0 : 11 - r;
  };
  const d1 = calc(d.slice(0, 12));
  return d.slice(12) === `${d1}${calc(d.slice(0, 12) + d1)}`;
}

function formatarCnpj(d) {
  d = somenteDigitos(d);
  return d.length === 14 ? d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5') : d;
}

function eanValido(d) {
  if (!/^(\d{8}|\d{13})$/.test(d)) return false;
  const a = d.split('').map(Number);
  const dv = a.pop();
  const soma = a.reverse().reduce((s, x, i) => s + x * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (soma % 10)) % 10 === dv;
}

/* ============ CÓDIGO DE BARRAS EAN-13 / EAN-8 EM SVG ============
   Desenha apenas códigos já cadastrados e válidos. Nunca gera ou completa. */
const EAN_L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
const EAN_R = EAN_L.map(p => p.replace(/./g, b => (b === '0' ? '1' : '0')));
const EAN_G = EAN_R.map(p => p.split('').reverse().join(''));
const EAN_PARIDADE = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];

function svgEan(digitos) {
  if (!eanValido(digitos)) return '';
  let bits = '101';
  const guardas = [];
  const marcarGuarda = n => { for (let i = 0; i < n; i++) guardas.push(true); };
  const marcarDado = n => { for (let i = 0; i < n; i++) guardas.push(false); };
  marcarGuarda(3);
  if (digitos.length === 13) {
    const par = EAN_PARIDADE[Number(digitos[0])];
    for (let i = 1; i <= 6; i++) bits += (par[i - 1] === 'L' ? EAN_L : EAN_G)[Number(digitos[i])];
    marcarDado(42);
    bits += '01010'; marcarGuarda(5);
    for (let i = 7; i <= 12; i++) bits += EAN_R[Number(digitos[i])];
    marcarDado(42);
  } else {
    for (let i = 0; i < 4; i++) bits += EAN_L[Number(digitos[i])];
    marcarDado(28);
    bits += '01010'; marcarGuarda(5);
    for (let i = 4; i < 8; i++) bits += EAN_R[Number(digitos[i])];
    marcarDado(28);
  }
  bits += '101'; marcarGuarda(3);
  const margem = 9;
  const largura = bits.length + margem * 2;
  let barras = '';
  for (let i = 0; i < bits.length; i++) {
    if (bits[i] === '1') barras += `<rect x="${i + margem}" y="0" width="1" height="${guardas[i] ? 50 : 44}"/>`;
  }
  return `<svg class="ean-svg" viewBox="0 0 ${largura} 50" preserveAspectRatio="none" role="img" aria-label="Código de barras ${digitos}" shape-rendering="crispEdges"><g fill="#000">${barras}</g></svg>`;
}

/* ============ VOCABULÁRIO PARA INTERPRETAR PRODUTOS ============ */
const ATRIBUTOS = {
  especie: { CAO: 'cao cae caes cachorro cachorros dog dogs canino caninos', GATO: 'gato gatos gata gatas cat cats felino felinos' },
  idade: { FILHOTE: 'filhote filhotes filh fil fh junior jr puppy kitten', ADULTO: 'adulto adultos adulta ad adt adult', SENIOR: 'senior seniors sen idoso idosos' },
  porte: { PEQ: 'pequeno pequenos pequena peq pq mini minis rp pp toy small', MED: 'medio medios media med md', GD: 'grande grandes gd gde gg large' },
  sabor: {
    FRANGO: 'frango frg fra fg chicken galinha', CARNE: 'carne carnes car cn beef', SALMAO: 'salmao salm', PEIXE: 'peixe peixes fish',
    CORDEIRO: 'cordeiro cord', CEREAIS: 'cereais cereal', ARROZ: 'arroz', VEGETAIS: 'vegetais legumes'
  },
  castrado: { CASTRADO: 'castrado castrados castrada castradas castr cast' }
};
const NOMES_CATEGORIA = { especie: 'espécie', idade: 'fase da vida', porte: 'porte', sabor: 'sabor', castrado: 'castrado' };
const ROTULOS_VALOR = {
  CAO: 'Cães', GATO: 'Gatos', FILHOTE: 'Filhote', ADULTO: 'Adulto', SENIOR: 'Sênior', PEQ: 'Porte pequeno', MED: 'Porte médio', GD: 'Porte grande',
  FRANGO: 'Frango', CARNE: 'Carne', SALMAO: 'Salmão', PEIXE: 'Peixe', CORDEIRO: 'Cordeiro', CEREAIS: 'Cereais', ARROZ: 'Arroz', VEGETAIS: 'Vegetais', CASTRADO: 'Castrado'
};
const MAPA_ATRIBUTO = {};
Object.keys(ATRIBUTOS).forEach(cat => Object.keys(ATRIBUTOS[cat]).forEach(val => {
  ATRIBUTOS[cat][val].split(' ').forEach(p => { MAPA_ATRIBUTO[p] = [cat, val]; });
}));
const PALAVRAS_VAZIAS = new Set(('racao racoes rac de da do das dos para pra p c com e o a os as sabor sabores porte portes raca racas ' +
  'saco sacos sc un und unid unidade unidades pct pcts pacote pacotes fardo fardos fd cx caixa caixas kg kgs g gr x linha tipo ' +
  'quero queria mandar manda mande me favor por pf pfv mais tambem ok obs pedido item itens qtd qtde quant quantidade').split(' '));
/* Marcas cujo nome contém palavras de atributo (ex.: "dog", "cat"). */
const FRASES_MARCA = [
  [/special\s+dog/g, ' specialdog cao '],
  [/special\s+cat/g, ' specialcat gato '],
  [/capitao\s+dog/g, ' capitaodog cao ']
];
const ABREVIACOES = { form: 'formula', for: 'formula', frml: 'formula', ultra: 'ultralife', ultral: 'ultralife', ultralf: 'ultralife', ultrlf: 'ultralife', sache: 'sache', saches: 'sache', sachet: 'sache', sachets: 'sache', pro: 'pro' };

/* Extrai peso, atributos e palavras-chave de uma descrição ou linha de pedido. */
function analisarTexto(texto) {
  let t = ' ' + normalizarTexto(texto) + ' ';
  t = t.replace(/r\$\s*[\d.,]+/g, ' ');
  const pesos = [];
  t = t.replace(/(\d+(?:[.,]\d+)?)\s*(kgs?|quilos?|kilos?|gramas|grs?|g)(?![a-z])/g, (_, n, u) => {
    const v = parseFloat(n.replace(',', '.'));
    pesos.push(/^g|^gr/.test(u) ? v / 1000 : v);
    return ' ';
  });
  FRASES_MARCA.forEach(([re, troca]) => { t = t.replace(re, troca); });
  t = t.replace(/formula\s+natural/g, ' fn ')
    .replace(/\br\s*\.\s*p\b\.?/g, ' rp ')
    .replace(/\bm\s*\/\s*g\b/g, ' med gd ')
    .replace(/\bp\s*\/\s*m\b/g, ' peq med ')
    .replace(/ultra\s+life/g, ' ultralife ')
    .replace(/[\/&+\-–.,;:()*_"'!?]/g, ' ');
  const atributos = {};
  const palavras = [];
  t.split(/\s+/).filter(Boolean).forEach(p => {
    if (/^\d+$/.test(p)) return;
    const attr = MAPA_ATRIBUTO[p];
    if (attr) {
      (atributos[attr[0]] = atributos[attr[0]] || new Set()).add(attr[1]);
      return;
    }
    if (PALAVRAS_VAZIAS.has(p) || p.length < 2) return;
    palavras.push(ABREVIACOES[p] || p);
  });
  return { pesos, peso: pesos.length ? pesos[pesos.length - 1] : null, atributos, palavras };
}

function palavraCasa(chave, palavrasProduto) {
  const k = chave.replace(/s$/, '');
  return palavrasProduto.some(p => {
    const q = p.replace(/s$/, '');
    return q === k || (k.length >= 3 && q.startsWith(k)) || (q.length >= 4 && k.startsWith(q) && k.length - q.length <= 2);
  });
}

function descreverVariacao(prod) {
  const a = prod.analise;
  const partes = [];
  if (a.peso) partes.push(formatarPeso(a.peso));
  ['especie', 'idade', 'porte', 'sabor', 'castrado'].forEach(cat => {
    if (a.atributos[cat]) partes.push([...a.atributos[cat]].map(v => ROTULOS_VALOR[v]).join('/'));
  });
  return partes.join(' · ');
}

const formatarPeso = kg => (kg < 1 ? `${Math.round(kg * 1000)} g` : `${String(kg).replace('.', ',')} kg`);

/* Compara a linha do pedido com um produto da aba do cliente. */
function compararProduto(pedido, prod) {
  const a = prod.analise;
  const faltando = [];
  const conflitos = [];
  if (pedido.peso !== null) {
    if (a.peso === null) faltando.push('peso não consta na descrição');
    else if (Math.abs(a.peso - pedido.peso) > 0.001) conflitos.push(`peso ${formatarPeso(a.peso)}`);
  }
  Object.keys(pedido.atributos).forEach(cat => {
    const quer = pedido.atributos[cat];
    const tem = a.atributos[cat];
    if (!tem) {
      if (cat === 'idade' && quer.size === 1 && quer.has('ADULTO')) return; // produto sem fase indicada é de adulto
      faltando.push(`${NOMES_CATEGORIA[cat]} não consta na descrição`);
      return;
    }
    const comum = [...quer].filter(v => tem.has(v));
    if (!comum.length) conflitos.push(`${NOMES_CATEGORIA[cat]}: ${[...tem].map(v => ROTULOS_VALOR[v]).join('/')}`);
    else if (comum.length < quer.size) faltando.push(`${NOMES_CATEGORIA[cat]} incompleto`);
  });
  if (!pedido.atributos.castrado && a.atributos.castrado) faltando.push('produto é para castrados e o pedido não diz');
  const casadas = pedido.palavras.filter(k => palavraCasa(k, a.palavras));
  const naoCasadas = pedido.palavras.filter(k => !palavraCasa(k, a.palavras));
  let nivel;
  if (pedido.palavras.length && !naoCasadas.length && !conflitos.length) nivel = faltando.length ? 'parcial' : 'total';
  else if (casadas.length) nivel = 'fraco';
  else nivel = 'nenhum';
  const pontos = casadas.length * 10 - naoCasadas.length * 6 - conflitos.length * 8 - faltando.length * 3;
  return { prod, nivel, faltando, conflitos, naoCasadas, pontos };
}

function categoriasQueDiferem(produtos, pedido) {
  const dif = [];
  const pesos = new Set(produtos.map(p => p.analise.peso));
  if (pesos.size > 1 && pedido.peso === null) dif.push('peso da embalagem');
  ['especie', 'idade', 'porte', 'sabor', 'castrado'].forEach(cat => {
    if (pedido.atributos[cat]) return;
    const valores = new Set(produtos.map(p => [...(p.analise.atributos[cat] || [])].sort().join('/')));
    if (valores.size > 1) dif.push(NOMES_CATEGORIA[cat]);
  });
  return dif;
}

/* Decide o produto de uma linha. Só seleciona sozinho quando há UMA correspondência total. */
function localizarProduto(textoProduto, produtos) {
  const pedido = analisarTexto(textoProduto);
  if (!pedido.palavras.length) {
    return {
      produto: null, candidatos: [], pedido,
      motivo: 'Não foi possível identificar marca ou linha do produto no texto.'
    };
  }
  const comps = produtos.map(p => compararProduto(pedido, p));
  const totais = comps.filter(c => c.nivel === 'total');
  const parciais = comps.filter(c => c.nivel === 'parcial').sort((a, b) => b.pontos - a.pontos);
  const fracos = comps.filter(c => c.nivel === 'fraco').sort((a, b) => b.pontos - a.pontos);

  if (totais.length === 1) {
    return { produto: totais[0].prod, candidatos: parciais.slice(0, 5), pedido, modo: 'auto' };
  }
  if (totais.length > 1) {
    const dif = categoriasQueDiferem(totais.map(c => c.prod), pedido);
    return {
      produto: null, candidatos: totais.concat(parciais).slice(0, 12), pedido,
      motivo: `Mais de uma correspondência possível (${totais.length} produtos).` +
        (dif.length ? ` Falta informar: ${dif.join(', ')}.` : '')
    };
  }
  if (parciais.length) {
    return {
      produto: null, candidatos: parciais.slice(0, 10), pedido,
      motivo: parciais.length === 1
        ? `Correspondência não confirmada: ${parciais[0].faltando.join('; ')}.`
        : `Correspondência não confirmada: ${parciais.length} produtos parecidos, nenhum com todos os atributos do pedido.`
    };
  }
  return {
    produto: null, candidatos: fracos.slice(0, 8), pedido,
    motivo: 'Produto não encontrado na aba do cliente' + (fracos.length ? ' (veja sugestões parecidas).' : '.')
  };
}

/* ============ LEITURA DAS LINHAS DO WHATSAPP ============ */
const RE_PREFIXO_WHATS = [
  /^\[(\d{1,2}\/\d{1,2}\/\d{2,4})[,\s]+\d{1,2}:\d{2}(?::\d{2})?\]\s*[^:]{1,60}:\s*/, // [08/12/2026 10:15] Fulano: texto
  /^(\d{1,2}\/\d{1,2}\/\d{2,4})[,\s]+\d{1,2}:\d{2}\s*-\s*[^:]{1,60}:\s*/          // 08/12/2026 10:15 - Fulano: texto
];
const RE_EMOJI = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}\u{2B00}-\u{2BFF}]/gu;
const UNIDADES_QTD = '(?:x|un|und|unid|unidades?|sc|sacos?|pcts?|pacotes?|cx|caixas?|fds?|fardos?)';
const RE_QTD_INICIO = new RegExp(`^(\\d{1,4})(?:\\s*${UNIDADES_QTD}\\.?(?![a-z]))?\\s*(?:[-–:.)]|\\s)\\s*(.*)$`, 'i');
const RE_QTD_X_INICIO = /^(\d{1,4})\s*x(?![a-z])\s*(.*)$/i;
const RE_QTD_FIM = new RegExp(`(?:^|\\s)(?:x\\s*(\\d{1,4})|(\\d{1,4})\\s*${UNIDADES_QTD}\\.?)\\s*$`, 'i');
const RE_QTD_ROTULO = /\bq(?:td|tde|uant(?:idade)?)\.?\s*:?\s*(\d{1,4})\b/i;
const RE_PESO_INICIO = /^\d+(?:[.,]\d+)?\s*(?:kgs?|quilos?|kilos?|gramas|grs?|g)(?![a-z])/i;
const RE_DINHEIRO = /(?:r\$\s*)?(\d{1,3}(?:\.\d{3})+,\d{2}|\d+,\d{2}|\d+\.\d{2}(?!\d))/gi;

function limparLinha(bruta) {
  let linha = String(bruta).replace(/ /g, ' ');
  let data = null;
  for (const re of RE_PREFIXO_WHATS) {
    const m = linha.match(re);
    if (m) { data = m[1]; linha = linha.slice(m[0].length); break; }
  }
  linha = linha.replace(RE_EMOJI, ' ').replace(/[*_~]/g, ' ').replace(/^[\s•·▪►>\-–—]+/, '').replace(/\s+/g, ' ').trim();
  return { linha, data };
}

function extrairQuantidade(linha) {
  if (!RE_PESO_INICIO.test(linha)) {
    let m = linha.match(RE_QTD_X_INICIO) || linha.match(RE_QTD_INICIO);
    if (m && m[2] && !RE_PESO_INICIO.test(m[2])) return { qtd: parseInt(m[1], 10), resto: m[2].trim() };
  }
  let m = linha.match(RE_QTD_ROTULO);
  if (m) return { qtd: parseInt(m[1], 10), resto: linha.replace(m[0], ' ').trim() };
  m = linha.match(RE_QTD_FIM);
  if (m) return { qtd: parseInt(m[1] || m[2], 10), resto: linha.slice(0, m.index).trim() };
  return { qtd: null, resto: linha };
}

function ultimoValorEmReais(texto) {
  const valores = [...texto.matchAll(RE_DINHEIRO)].map(m => parsePreco(m[1])).filter(n => !isNaN(n));
  return valores.length ? valores[valores.length - 1] : null;
}

/* Interpreta o texto inteiro. Retorna itens, informações do pedido e linhas ignoradas. */
function interpretarPedido(texto, cliente) {
  const info = { numero: null, data: null, totalInformado: null, totalLinha: null, cnpjsNoTexto: [] };
  const itens = [];
  const ignoradas = [];
  const vocabulario = new Set();
  cliente.produtos.forEach(p => p.analise.palavras.forEach(w => vocabulario.add(w)));

  String(texto || '').split(/\r?\n/).forEach((bruta, idx) => {
    const { linha, data } = limparLinha(bruta);
    if (data && !info.data) info.data = data;
    if (!linha) return;
    const n = normalizarTexto(linha);

    const cnpjs = linha.match(/\b\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}\b/g);
    if (cnpjs || /^cnpj\b/.test(n)) {
      (cnpjs || []).forEach(c => info.cnpjsNoTexto.push(somenteDigitos(c)));
      ignoradas.push({ linha: idx + 1, texto: bruta.trim(), motivo: 'Identificação do cliente citada no texto' });
      return;
    }
    if (/\btotal\b/.test(n)) {
      const v = ultimoValorEmReais(linha);
      if (v !== null) { info.totalInformado = v; info.totalLinha = bruta.trim(); return; }
    }
    const mPedido = n.match(/\bpedido\b\s*(?:n[o°º]?\.?|numero|#)?\s*:?\s*(\d{1,12})\b/);
    if (mPedido && !/\d+\s*(kg|g)\b/.test(n.replace(mPedido[0], ''))) { info.numero = mPedido[1]; return; }
    const mData = linha.match(/\b(\d{1,2}\/\d{1,2}\/\d{2,4})\b/);
    if (mData && (/^data\b/.test(n) || linha.replace(mData[0], '').replace(/[^a-z0-9]/gi, '').length < 3)) {
      info.data = mData[1]; return;
    }

    const { qtd, resto } = extrairQuantidade(linha);
    const analise = analisarTexto(resto);
    // Sem quantidade e sem peso, só vira item se citar uma palavra de produto com 4+ letras (evita "bom dia").
    const conheceAlguma = analise.palavras.some(w => w.length >= 4 && vocabulario.has(w));
    if (qtd === null && analise.peso === null && !conheceAlguma) {
      ignoradas.push({ linha: idx + 1, texto: bruta.trim(), motivo: 'Sem quantidade nem produto reconhecível' });
      return;
    }
    const textoProduto = resto.replace(RE_DINHEIRO, ' ').trim();
    const precoNoTexto = ultimoValorEmReais(resto);
    const busca = localizarProduto(textoProduto, cliente.produtos);
    itens.push({
      id: 'i' + idx,
      linha: idx + 1,
      original: bruta.trim(),
      textoProduto,
      qtd,
      qtdOriginal: qtd,
      precoNoTexto,
      produto: busca.produto,
      modo: busca.produto ? 'auto' : null,
      motivoBusca: busca.motivo || '',
      candidatos: busca.candidatos.map(c => ({ prod: c.prod, nivel: c.nivel, obs: [...c.conflitos, ...c.faltando, ...c.naoCasadas.map(w => `"${w}" não consta`)] })),
      removido: false
    });
  });
  return { itens, info, ignoradas };
}

/* ============ ESTADO DA APLICAÇÃO ============ */
const estado = {
  base: null,
  cliente: null,
  clientePendencias: [],
  itens: [],
  info: null,
  ignoradas: [],
  interpretado: false
};

const $ = id => document.getElementById(id);

/* ============ CARREGAMENTO DA PLANILHA ============ */
function definirStatusBase(tipo, texto, detalhe) {
  const el = $('status-base');
  el.className = 'status-base ' + tipo;
  $('txt-base').textContent = texto;
  $('det-base').textContent = detalhe || '';
  $('det-base').style.display = detalhe ? 'block' : 'none';
}

function prepararBase(base) {
  base.clientes.forEach(c => {
    c.nomeNorm = normalizarTexto(c.nome);
    c.abaNorm = normalizarTexto(c.aba);
    c.produtos.forEach(p => {
      p.analise = analisarTexto(p.descricao);
      p.descNorm = normalizarTexto(p.descricao);
    });
  });
  return base;
}

/* Mostra só os botões que fazem sentido no momento (entrar, recarregar). */
function atualizarBotoesBase() {
  const fonte = window.AmipetFonte;
  const logado = !!(fonte && fonte.configurado && fonte.logado());
  $('btn-entrar').hidden = !(fonte && fonte.configurado) || logado;
  $('btn-recarregar').hidden = !logado && !(window.google && google.script && google.script.run);
}

/* Recebe a base já lida (do Drive ou do Apps Script) e libera a tela. */
function aplicarBase(resp) {
  if (!resp || !resp.ok) {
    estado.base = null;
    definirStatusBase('erro', resp && resp.erro ? resp.erro : 'Resposta inválida ao ler a planilha.', resp && resp.detalhe);
    return;
  }
  estado.base = prepararBase(resp);
  const qtd = resp.clientes.length;
  const atualizado = resp.arquivo ? new Date(resp.arquivo.atualizadoEm).toLocaleString('pt-BR') : '';
  definirStatusBase('ok', `Planilha carregada: ${qtd} cliente(s)`,
    `${resp.arquivo ? resp.arquivo.nome + ' · lido de: ' + (resp.arquivo.fonte || resp.arquivo.tipo) + ' · arquivo alterado em ' + atualizado : ''}` +
    (resp.avisos && resp.avisos.length ? '\n' + resp.avisos.join('\n') : ''));
  $('btn-interpretar').disabled = false;
  identificarCliente(false);
}

function falhaBase(erro) {
  estado.base = null;
  const msg = erro && erro.message ? erro.message : String(erro);
  if (erro && (erro.codigo === 'LOGIN' || erro.codigo === 'CONFIG')) {
    // Não é erro: falta entrar com o Google (ou o login ainda não foi configurado).
    definirStatusBase('login', msg, '');
  } else {
    definirStatusBase('erro', 'Não foi possível acessar a planilha.', msg);
  }
  atualizarBotoesBase();
}

function carregarBase(forcar) {
  definirStatusBase('carregando', 'Carregando planilha de preços…');
  $('btn-interpretar').disabled = true;
  const sucesso = resp => { aplicarBase(resp); atualizarBotoesBase(); };
  if (typeof window.AMIPET_CARREGAR_BASE === 'function') {
    window.AMIPET_CARREGAR_BASE(forcar).then(sucesso, falhaBase);
  } else if (window.google && google.script && google.script.run) {
    // Compatibilidade: a mesma tela ainda funciona dentro do Apps Script antigo.
    google.script.run.withSuccessHandler(sucesso).withFailureHandler(falhaBase).carregarBase(!!forcar);
  } else {
    definirStatusBase('erro', 'Não foi possível iniciar a leitura da planilha.', 'Os arquivos js/planilha.js e js/fonte-dados.js não foram carregados.');
  }
}

function entrarGoogle() {
  window.AmipetFonte.entrar().then(() => carregarBase(true), falhaBase);
}

/* ============ IDENTIFICAÇÃO DO CLIENTE ============ */
function identificarCliente(exigir) {
  const box = $('cliente-status');
  const opcoes = $('cliente-opcoes');
  opcoes.innerHTML = '';
  estado.cliente = null;
  estado.clientePendencias = [];
  if (!estado.base) {
    box.className = 'cliente-status';
    box.textContent = '';
    return null;
  }
  const cnpjDig = somenteDigitos($('in-cnpj').value);
  const nomeTermo = normalizarTexto($('in-nome').value).trim();
  const clientes = estado.base.clientes;
  const mostrar = (tipo, html) => { box.className = 'cliente-status ' + tipo; box.innerHTML = html; };

  if (!cnpjDig && !nomeTermo) {
    mostrar(exigir ? 'erro' : '', exigir ? 'Informe o CNPJ ou o nome do cliente.' : 'Informe o CNPJ ou o nome do cliente.');
    return null;
  }

  let porCnpj = null;
  if (cnpjDig) {
    if (cnpjDig.length !== 14 || !cnpjValido(cnpjDig)) {
      mostrar('erro', `CNPJ inválido: <strong>${escapeHtml($('in-cnpj').value)}</strong>. Confira os dígitos.`);
      return null;
    }
    const achados = clientes.filter(c => c.cnpj === cnpjDig);
    if (!achados.length) {
      mostrar('erro', `Nenhuma aba da planilha tem o CNPJ <strong>${formatarCnpj(cnpjDig)}</strong>. Cliente não localizado; os preços não serão consultados.`);
      return null;
    }
    if (achados.length > 1) {
      mostrar('erro', `O CNPJ ${formatarCnpj(cnpjDig)} aparece em mais de uma aba (${achados.map(c => '"' + escapeHtml(c.aba) + '"').join(', ')}). Corrija a planilha antes de continuar.`);
      return null;
    }
    porCnpj = achados[0];
  }

  let porNome = [];
  if (nomeTermo) {
    const termos = nomeTermo.split(/\s+/);
    porNome = clientes.filter(c => termos.every(t => c.nomeNorm.includes(t) || c.abaNorm.includes(t)));
    const exatos = porNome.filter(c => c.nomeNorm === nomeTermo || c.abaNorm === nomeTermo);
    if (exatos.length === 1) porNome = exatos;
  }

  let escolhido = null;
  if (porCnpj && nomeTermo) {
    if (!porNome.includes(porCnpj)) {
      mostrar('erro', `<strong>Divergência:</strong> o CNPJ ${formatarCnpj(cnpjDig)} pertence a <strong>${escapeHtml(porCnpj.nome || porCnpj.aba)}</strong>, ` +
        `mas o nome digitado não corresponde a esse cliente. Corrija um dos campos; a consulta de preços foi interrompida.`);
      return null;
    }
    escolhido = porCnpj;
  } else if (porCnpj) {
    escolhido = porCnpj;
  } else if (porNome.length === 1) {
    escolhido = porNome[0];
  } else if (porNome.length > 1) {
    mostrar('aviso', `Encontrei ${porNome.length} clientes com esse nome. Selecione o correto:`);
    porNome.forEach(c => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'opcao-cliente';
      b.innerHTML = `<strong>${escapeHtml(c.nome || '(sem nome)')}</strong><span>CNPJ ${escapeHtml(formatarCnpj(c.cnpj) || 'não informado')} · aba "${escapeHtml(c.aba)}"</span>`;
      b.addEventListener('click', () => {
        $('in-nome').value = c.nome;
        if (c.cnpj) $('in-cnpj').value = formatarCnpj(c.cnpj);
        identificarCliente(true);
      });
      opcoes.appendChild(b);
    });
    return null;
  } else {
    mostrar('erro', `Nenhum cliente encontrado com o nome "<strong>${escapeHtml($('in-nome').value)}</strong>".`);
    return null;
  }

  estado.cliente = escolhido;
  estado.clientePendencias = escolhido.problemas.slice();
  const problemas = escolhido.problemas.length
    ? `<ul class="lista-problemas">${escolhido.problemas.map(p => `<li>${escapeHtml(p)}</li>`).join('')}</ul>` : '';
  mostrar(escolhido.problemas.length ? 'aviso' : 'ok',
    `<span class="rot">Cliente selecionado</span><strong>${escapeHtml(escolhido.nome || '(nome não encontrado)')}</strong>` +
    `<span>CNPJ ${escapeHtml(formatarCnpj(escolhido.cnpj) || 'não encontrado')} · Aba <strong>"${escapeHtml(escolhido.aba)}"</strong> · ${escolhido.produtos.length} produtos</span>` +
    (escolhido.problemas.length ? `<span class="rot alerta">Conferir antes de usar os preços:</span>${problemas}` : ''));
  return escolhido;
}

/* ============ INTERPRETAR ============ */
function interpretar() {
  const cliente = identificarCliente(true);
  if (!cliente) {
    estado.itens = [];
    estado.interpretado = false;
    renderizar();
    $('cliente-status').scrollIntoView({ behavior: 'smooth', block: 'center' });
    return;
  }
  const texto = $('in-pedido').value;
  if (!texto.trim()) {
    alert('Cole o texto do pedido do WhatsApp.');
    return;
  }
  const r = interpretarPedido(texto, cliente);
  estado.itens = r.itens;
  estado.info = r.info;
  estado.ignoradas = r.ignoradas;
  estado.interpretado = true;
  estado.emitidoEm = new Date();
  renderizar();
  $('painel-conferencia').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

/* ============ CÁLCULO E PENDÊNCIAS ============ */
function avaliarItem(item) {
  const pend = [];
  const avisos = [];
  if (!Number.isInteger(item.qtd) || item.qtd < 1) pend.push(item.qtd === null ? 'Quantidade não identificada no texto.' : 'Quantidade inválida.');
  const p = item.produto;
  if (!p) {
    pend.push(item.motivoBusca || 'Produto não selecionado.');
  } else {
    if (!(p.preco > 0)) pend.push(`Produto sem preço válido na aba do cliente (valor na planilha: ${p.precoTexto && p.precoTexto !== '0' ? '"' + p.precoTexto + '"' : 'vazio ou zero'}).`);
    if (!p.plu) pend.push('Código PLU ausente na planilha.');
    if (p.eanProblema) avisos.push(p.eanProblema + ' — revisão administrativa.');
    if (item.precoNoTexto !== null && p.preco > 0 && Math.abs(item.precoNoTexto - p.preco) > 0.005 &&
        Math.abs(item.precoNoTexto - p.preco * (item.qtd || 0)) > 0.005) {
      avisos.push(`Valor citado no texto (${formatarReais(item.precoNoTexto)}) difere do preço da planilha.`);
    }
  }
  const subtotal = !pend.length ? Math.round(item.qtd * p.preco * 100) / 100 : null;
  return { pend, avisos, subtotal };
}

function calcularPedido() {
  const ativos = estado.itens.filter(i => !i.removido);
  ativos.forEach(i => { i.avaliacao = avaliarItem(i); });

  // Agrupa somente linhas confirmadas do MESMO produto (mesma linha da mesma aba).
  const linhas = [];
  const porProduto = {};
  ativos.forEach(i => {
    if (!i.avaliacao.pend.length) {
      const chave = i.produto.id;
      if (porProduto[chave]) {
        const g = porProduto[chave];
        g.qtd += i.qtd;
        g.origens.push(i);
        g.subtotal = Math.round(g.qtd * i.produto.preco * 100) / 100;
        return;
      }
      porProduto[chave] = { produto: i.produto, qtd: i.qtd, origens: [i], subtotal: i.avaliacao.subtotal, pend: [], avisos: i.avaliacao.avisos };
      linhas.push(porProduto[chave]);
    } else {
      linhas.push({ produto: i.produto, qtd: i.qtd, origens: [i], subtotal: null, pend: i.avaliacao.pend, avisos: i.avaliacao.avisos });
    }
  });

  const total = Math.round(linhas.reduce((s, l) => s + (l.subtotal || 0), 0) * 100) / 100;
  const pendGerais = estado.clientePendencias.map(p => 'Cliente/aba: ' + p);
  const info = estado.info || {};
  (info.cnpjsNoTexto || []).forEach(c => {
    if (estado.cliente && c !== estado.cliente.cnpj) pendGerais.push(`O texto cita o CNPJ ${formatarCnpj(c)}, diferente do cliente selecionado.`);
  });
  if (!ativos.length) pendGerais.push('Nenhum item no pedido.');
  const itensPendentes = linhas.filter(l => l.pend.length).length;
  const avisosGerais = [];
  let diferencaTotal = null;
  if (info.totalInformado !== null && info.totalInformado !== undefined) {
    diferencaTotal = Math.round((info.totalInformado - total) * 100) / 100;
    if (Math.abs(diferencaTotal) >= 0.01) {
      avisosGerais.push(`Total informado no texto (${formatarReais(info.totalInformado)}) difere do total calculado pela planilha (${formatarReais(total)}) em ${formatarReais(Math.abs(diferencaTotal))}.` +
        (itensPendentes ? ' Há itens pendentes fora do total calculado.' : ''));
    }
  }
  const agrupadas = linhas.filter(l => l.origens.length > 1).length;
  return { linhas, total, pendGerais, itensPendentes, avisosGerais, diferencaTotal, agrupadas, bloqueado: !!(pendGerais.length || itensPendentes) };
}

/* ============ RENDERIZAÇÃO: CONFERÊNCIA ============ */
function htmlProdutoResumo(p) {
  if (!p) return '';
  return `<strong>${escapeHtml(p.descricao)}</strong>
    <span class="meta">PLU ${escapeHtml(p.plu || '—')} · EAN ${escapeHtml(p.ean || p.eanOriginal || '—')} · ${p.preco > 0 ? formatarReais(p.preco) : '<em class="txt-pend">sem preço</em>'} · linha ${p.linha} da aba</span>`;
}

function renderizarConferencia(calc) {
  const lista = $('lista-itens');
  lista.innerHTML = '';
  const resumo = $('resumo-conferencia');
  if (!estado.interpretado) {
    // O passo 2 fica sempre visível; antes de interpretar, mostra só uma orientação.
    resumo.className = 'resumo-conferencia vazio';
    resumo.textContent = 'Os itens aparecem aqui depois de interpretar o pedido.';
    $('linhas-ignoradas').innerHTML = '';
    return;
  }
  const pendentes = estado.itens.filter(i => !i.removido && i.avaliacao && i.avaliacao.pend.length).length;
  resumo.className = 'resumo-conferencia ' + (calc.bloqueado ? 'pendente' : 'ok');
  resumo.innerHTML = calc.bloqueado
    ? `<strong>${pendentes} item(ns) aguardando conferência${calc.pendGerais.length ? ' e ' + calc.pendGerais.length + ' pendência(s) gerais' : ''}.</strong> Resolva-as para liberar a impressão final. A prévia pode ser impressa com aviso.`
    : '<strong>Tudo conferido.</strong> Revise a prévia abaixo e clique em “Confirmar e imprimir / PDF”.';

  estado.itens.forEach(item => {
    const av = item.avaliacao || { pend: [], avisos: [] };
    const card = document.createElement('div');
    const status = item.removido ? 'removido' : (av.pend.length ? 'pendente' : 'ok');
    card.className = 'item-card ' + status;
    const rotuloStatus = item.removido ? 'Removido' : av.pend.length ? 'Pendente de conferência' :
      item.modo === 'manual' ? 'Conferido manualmente' : 'Identificado automaticamente';
    card.innerHTML = `
      <div class="item-topo">
        <span class="chip ${status}">${rotuloStatus}</span>
        <span class="original" title="Texto original colado">Linha ${item.linha}: “${escapeHtml(item.original)}”</span>
      </div>
      <div class="item-corpo">
        <label class="campo-qtd">Qtd
          <input type="number" min="1" step="1" inputmode="numeric" value="${item.qtd === null ? '' : item.qtd}" ${item.removido ? 'disabled' : ''}>
        </label>
        <div class="item-produto">${item.produto ? htmlProdutoResumo(item.produto) : '<em class="txt-pend">Nenhum produto selecionado</em>'}</div>
        <div class="item-acoes">
          ${item.produto && !item.removido ? '<button type="button" class="btn-mini act-trocar">Trocar produto</button>' : ''}
          <button type="button" class="btn-mini act-remover">${item.removido ? 'Restaurar' : 'Remover'}</button>
        </div>
      </div>
      ${!item.removido && av.pend.length ? `<ul class="motivos">${av.pend.map(m => `<li>${escapeHtml(m)}</li>`).join('')}</ul>` : ''}
      ${!item.removido && av.avisos.length ? `<ul class="avisos">${av.avisos.map(m => `<li>${escapeHtml(m)}</li>`).join('')}</ul>` : ''}
      <div class="item-escolha" ${(!item.removido && (!item.produto || item.mostrarEscolha)) ? '' : 'hidden'}>
        ${item.candidatos.length ? `<div class="rot-escolha">Opções na aba do cliente:</div><div class="candidatos"></div>` : ''}
        <div class="busca-wrapper">
          <input type="text" class="busca-manual" placeholder="Buscar outro produto na aba do cliente (nome, PLU ou código de barras)" autocomplete="off">
          <div class="sugestoes-dropdown" hidden></div>
        </div>
      </div>`;

    const inQtd = card.querySelector('input[type=number]');
    inQtd.addEventListener('change', () => {
      const v = parseInt(inQtd.value, 10);
      item.qtd = isNaN(v) ? null : v;
      renderizar();
    });
    card.querySelector('.act-remover').addEventListener('click', () => { item.removido = !item.removido; renderizar(); });
    const btTrocar = card.querySelector('.act-trocar');
    if (btTrocar) btTrocar.addEventListener('click', () => { item.mostrarEscolha = !item.mostrarEscolha; renderizar(); });

    const contCand = card.querySelector('.candidatos');
    if (contCand) {
      item.candidatos.forEach(c => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'candidato' + (item.produto && item.produto.id === c.prod.id ? ' selecionado' : '');
        b.innerHTML = htmlProdutoResumo(c.prod) + (c.obs.length ? `<span class="obs">${escapeHtml(c.obs.join(' · '))}</span>` : '');
        b.addEventListener('click', () => selecionarProduto(item, c.prod));
        contCand.appendChild(b);
      });
    }
    ligarBuscaManual(card.querySelector('.busca-manual'), card.querySelector('.sugestoes-dropdown'), prod => selecionarProduto(item, prod));
    lista.appendChild(card);
  });

  const ign = $('linhas-ignoradas');
  const info = estado.info || {};
  const extras = [];
  if (info.numero) extras.push(`Nº do pedido no texto: <strong>${escapeHtml(info.numero)}</strong>`);
  if (info.data) extras.push(`Data no texto: <strong>${escapeHtml(info.data)}</strong>`);
  if (info.totalInformado !== null && info.totalInformado !== undefined) extras.push(`Total informado no texto: <strong>${formatarReais(info.totalInformado)}</strong>`);
  ign.innerHTML = (extras.length ? `<p>${extras.join(' · ')}</p>` : '') +
    (estado.ignoradas.length ? `<details><summary>${estado.ignoradas.length} linha(s) do texto não viraram item — confira</summary><ul>${estado.ignoradas.map(l => `<li>Linha ${l.linha}: “${escapeHtml(l.texto)}” <em>(${escapeHtml(l.motivo)})</em></li>`).join('')}</ul></details>` : '');
}

function selecionarProduto(item, prod) {
  item.produto = prod;
  item.modo = 'manual';
  item.mostrarEscolha = false;
  renderizar();
}

/* Busca por palavras (reaproveitada do código anterior), restrita à aba do cliente. */
function ligarBuscaManual(input, lista, aoEscolher) {
  if (!input) return;
  // Esconde pelo JavaScript (e não por style="" no HTML) para respeitar a Content-Security-Policy.
  lista.hidden = false;
  lista.style.display = 'none';
  input.addEventListener('input', () => {
    lista.innerHTML = '';
    const termos = normalizarTexto(input.value.trim()).split(/\s+/).filter(Boolean);
    if (!termos.length || !estado.cliente) { lista.style.display = 'none'; return; }
    const digitos = somenteDigitos(input.value);
    const resultados = estado.cliente.produtos.filter(p =>
      termos.every(t => p.descNorm.includes(t)) ||
      (digitos.length >= 4 && (somenteDigitos(p.plu).includes(digitos) || p.ean.includes(digitos)))
    ).slice(0, 30);
    if (!resultados.length) {
      lista.innerHTML = '<div class="sugestao-item vazio">Nenhum produto encontrado nesta aba.</div>';
      lista.style.display = 'block';
      return;
    }
    resultados.forEach(prod => {
      const div = document.createElement('div');
      div.className = 'sugestao-item';
      div.innerHTML = `<strong>${escapeHtml(prod.descricao)}</strong><span class="sug-codigo">PLU ${escapeHtml(prod.plu || '—')} | ${prod.preco > 0 ? formatarReais(prod.preco) : 'sem preço'}</span>`;
      div.addEventListener('mousedown', e => { e.preventDefault(); aoEscolher(prod); });
      lista.appendChild(div);
    });
    lista.style.display = 'block';
  });
  input.addEventListener('blur', () => setTimeout(() => { lista.style.display = 'none'; }, 150));
}

/* ============ RENDERIZAÇÃO: DOCUMENTO (PRÉVIA = IMPRESSÃO) ============ */
function renderizarDocumento(calc) {
  const doc = $('documento');
  if (!estado.interpretado || !estado.cliente) {
    doc.innerHTML = '<p class="doc-vazio">A prévia do pedido aparece aqui depois de interpretar o texto.</p>';
    doc.classList.add('vazio');
    document.body.classList.remove('pedido-pendente');
    return;
  }
  doc.classList.remove('vazio');
  document.body.classList.toggle('pedido-pendente', calc.bloqueado);
  const c = estado.cliente;
  const info = estado.info || {};
  const emitido = estado.emitidoEm || new Date();

  const linhasHtml = calc.linhas.map(l => {
    const p = l.produto;
    const origem = l.origens.map(o => `“${escapeHtml(o.original)}”`).join(' + ');
    const pend = l.pend.length;
    const variacao = p ? descreverVariacao(p) : '';
    const codigo = p && p.ean
      ? `${svgEan(p.ean)}<span class="ean-digitos">${p.ean}</span>`
      : `<span class="ean-falta">${p ? escapeHtml(p.eanProblema || 'Sem código de barras') : '—'}</span>`;
    return `<tr class="${pend ? 'linha-pendente' : ''}">
      <td class="c-qtd">${l.qtd === null || l.qtd === undefined ? '?' : l.qtd}</td>
      <td class="c-plu">${p ? escapeHtml(p.plu || '—') : '—'}</td>
      <td class="c-desc">
        <strong>${p ? escapeHtml(p.descricao) : 'PRODUTO NÃO IDENTIFICADO'}</strong>
        <span class="orig">Pedido: ${origem}${l.origens.length > 1 ? ' (linhas agrupadas)' : ''}</span>
        ${pend ? `<span class="pend-txt">PENDENTE: ${escapeHtml(l.pend.join(' '))}</span>` : ''}
        ${l.avisos.length ? `<span class="aviso-txt">${escapeHtml(l.avisos.join(' '))}</span>` : ''}
      </td>
      <td class="c-var">${escapeHtml(variacao) || '—'}</td>
      <td class="c-num">${p && p.preco > 0 ? formatarReais(p.preco) : '—'}</td>
      <td class="c-num">${l.subtotal !== null ? formatarReais(l.subtotal) : '<span class="pend-txt">fora do total</span>'}</td>
      <td class="c-ean">${codigo}</td>
    </tr>`;
  }).join('');

  const pendencias = [...calc.pendGerais];
  calc.linhas.forEach(l => {
    if (l.pend.length) pendencias.push(`Linha ${l.origens.map(o => o.linha).join(', ')} (“${l.origens[0].original}”): ${l.pend.join(' ')}`);
  });
  const avisos = [...calc.avisosGerais];
  calc.linhas.forEach(l => { if (!l.pend.length && l.avisos.length) avisos.push(`${l.produto.descricao}: ${l.avisos.join(' ')}`); });

  doc.innerHTML = `
    ${calc.bloqueado ? '<div class="faixa-pendente">PRÉVIA — PEDIDO AGUARDANDO CONFERÊNCIA (não finalizado)</div><div class="marca-dagua" aria-hidden="true">AGUARDANDO CONFERÊNCIA</div>' : ''}
    <header class="doc-cab">
      <div class="doc-marca">
        ${LOGO_URL ? `<img src="${LOGO_URL}" alt="Amipet" class="doc-logo">` : '<span class="doc-logo-texto">amipet</span>'}
        <span class="doc-titulo">Pedido de venda — atacado</span>
      </div>
      <div class="doc-ident">
        <div><span class="rot">Pedido</span>${info.numero ? escapeHtml(info.numero) : 'não informado no texto'}</div>
        <div><span class="rot">Data do pedido</span>${info.data ? escapeHtml(info.data) : 'não informada'}</div>
        <div><span class="rot">Emitido em</span>${emitido.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</div>
      </div>
    </header>
    <section class="doc-cliente">
      <div><span class="rot">Cliente</span><strong>${escapeHtml(c.nome || '(nome não encontrado na aba)')}</strong></div>
      <div><span class="rot">CNPJ</span><strong>${escapeHtml(formatarCnpj(c.cnpj) || 'não encontrado')}</strong></div>
      <div><span class="rot">Tabela de preços</span>aba “${escapeHtml(c.aba)}”</div>
    </section>
    <table class="doc-tabela">
      <thead><tr>
        <th class="c-qtd">Qtd</th><th class="c-plu">PLU</th><th class="c-desc">Descrição do produto</th><th class="c-var">Peso / variação</th>
        <th class="c-num">Preço unit.</th><th class="c-num">Subtotal</th><th class="c-ean">Código de barras</th>
      </tr></thead>
      <tbody>${linhasHtml || '<tr><td colspan="7" class="doc-vazio">Nenhum item.</td></tr>'}</tbody>
    </table>
    <section class="doc-totais">
      <div class="total-linha"><span>Total do pedido (itens com preço confirmado)</span><strong>${formatarReais(calc.total)}</strong></div>
      ${info.totalInformado !== null && info.totalInformado !== undefined ? `<div class="total-info ${Math.abs(calc.diferencaTotal) >= 0.01 ? 'diverge' : ''}">Total informado no texto: ${formatarReais(info.totalInformado)} ${Math.abs(calc.diferencaTotal) >= 0.01 ? `— diferença de ${formatarReais(Math.abs(calc.diferencaTotal))}` : '— confere com a planilha'}</div>` : ''}
    </section>
    ${pendencias.length ? `<section class="doc-pendencias"><h4>Pendências para conferência administrativa</h4><ul>${pendencias.map(p => `<li>${escapeHtml(p)}</li>`).join('')}</ul></section>` : ''}
    ${avisos.length ? `<section class="doc-avisos"><h4>Avisos</h4><ul>${avisos.map(p => `<li>${escapeHtml(p)}</li>`).join('')}</ul></section>` : ''}
    <footer class="doc-rodape">Preços da aba “${escapeHtml(c.aba)}” da planilha${estado.base && estado.base.arquivo ? ' “' + escapeHtml(estado.base.arquivo.nome) + '”, alterada em ' + new Date(estado.base.arquivo.atualizadoEm).toLocaleString('pt-BR') : ''}.</footer>`;
}

/* Logo do PDF (cópia em assets/images). Vazio = nome em texto. */
const LOGO_URL = 'assets/images/amipet-logo.png';

function renderizar() {
  const calc = estado.interpretado ? calcularPedido() : null;
  renderizarConferencia(calc || { bloqueado: true, pendGerais: [] });
  renderizarDocumento(calc);
  const pronto = !!(calc && !calc.bloqueado);
  $('btn-imprimir').disabled = !pronto;
  $('btn-imprimir-previa').disabled = !calc;
  $('btn-imprimir').title = pronto ? '' : 'Disponível quando não houver pendências';
}

/* ============ AÇÕES ============ */
function imprimir(final) {
  const calc = calcularPedido();
  if (final && calc.bloqueado) {
    alert('Ainda existem pendências. Resolva-as ou use “Imprimir prévia (aguardando conferência)”.');
    return;
  }
  window.print();
}

function limpar() {
  if (estado.interpretado && !confirm('Limpar o formulário e começar outro pedido?')) return;
  $('in-cnpj').value = '';
  $('in-nome').value = '';
  $('in-pedido').value = '';
  estado.cliente = null;
  estado.itens = [];
  estado.info = null;
  estado.ignoradas = [];
  estado.interpretado = false;
  identificarCliente(false);
  renderizar();
  $('in-cnpj').focus();
}

function iniciar() {
  $('btn-interpretar').addEventListener('click', interpretar);
  $('btn-imprimir').addEventListener('click', () => imprimir(true));
  $('btn-imprimir-previa').addEventListener('click', () => imprimir(false));
  $('btn-limpar').addEventListener('click', limpar);
  $('btn-recarregar').addEventListener('click', () => carregarBase(true));
  $('btn-entrar').addEventListener('click', entrarGoogle);
  let timer;
  const aoDigitar = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      identificarCliente(false);
      if (estado.interpretado) { estado.interpretado = false; estado.itens = []; renderizar(); }
    }, 350);
  };
  $('in-cnpj').addEventListener('input', aoDigitar);
  $('in-nome').addEventListener('input', aoDigitar);
  $('in-cnpj').addEventListener('blur', () => {
    const d = somenteDigitos($('in-cnpj').value);
    if (d.length === 14) $('in-cnpj').value = formatarCnpj(d);
  });
  $('in-pedido').addEventListener('keydown', e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) interpretar(); });
  renderizar();
  carregarBase(false);
}

document.addEventListener('DOMContentLoaded', iniciar);
