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

/* Pontuação progressiva do CNPJ enquanto se digita: 12345678000190 → 12.345.678/0001-90. */
function mascararCnpj(valor) {
  const d = somenteDigitos(valor).slice(0, 14);
  let s = d.slice(0, 2);
  if (d.length > 2) s += '.' + d.slice(2, 5);
  if (d.length > 5) s += '.' + d.slice(5, 8);
  if (d.length > 8) s += '/' + d.slice(8, 12);
  if (d.length > 12) s += '-' + d.slice(12, 14);
  return s;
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
  const margem = 11;              /* zona de silêncio GS1: 11 módulos à esquerda, 7 à direita */
  const largura = bits.length + margem + 7;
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
      motivo: 'Marca ou linha não reconhecida no texto. Escolha o produto.'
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
      motivo: `${totais.length} produtos combinam com o texto. Escolha um.` +
        (dif.length ? ` O pedido não diz: ${dif.join(', ')}.` : '')
    };
  }
  if (parciais.length) {
    return {
      produto: null, candidatos: parciais.slice(0, 10), pedido,
      motivo: parciais.length === 1
        ? `Confirme o produto: ${parciais[0].faltando.join('; ')}.`
        : `Há ${parciais.length} produtos parecidos, mas nenhum igual ao pedido. Escolha um.`
    };
  }
  return {
    produto: null, candidatos: fracos.slice(0, 8), pedido,
    motivo: 'Produto não encontrado na tabela do cliente.' + (fracos.length ? ' Veja os parecidos.' : ' Busque pelo nome.')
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

    // Linha com código de barras cadastrado na aba do cliente: o produto vem direto do código.
    const porCodigo = buscarCodigoNaLinha(linha, cliente.produtos);
    if (porCodigo) {
      itens.push(criarItemPorCodigo(idx, bruta, linha, porCodigo));
      return;
    }

    const cnpjs = linha.match(/\b\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}\b/g);
    if (cnpjs || /^cnpj\b/.test(n)) {
      (cnpjs || []).forEach(c => info.cnpjsNoTexto.push(somenteDigitos(c)));
      ignoradas.push({ linha: idx + 1, texto: bruta.trim(), motivo: 'CNPJ do cliente' });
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
      ignoradas.push({ linha: idx + 1, texto: bruta.trim(), motivo: 'sem quantidade nem produto' });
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

/* ============ CÓDIGO DE BARRAS ============
   Usa somente os códigos que já vêm da coluna "Código de Barras" da aba do cliente.
   Compara sem os zeros à esquerda (um leitor pode entregar o UPC de 12 dígitos
   de um produto cadastrado com 13). */
const semZerosEsquerda = d => String(d || '').replace(/^0+/, '');
const codigoDoProduto = p => p.ean || somenteDigitos(p.eanOriginal);

function produtosPorCodigo(produtos, digitos) {
  const alvo = semZerosEsquerda(digitos);
  if (!alvo) return [];
  return produtos.filter(p =>
    semZerosEsquerda(p.ean) === alvo || semZerosEsquerda(somenteDigitos(p.eanOriginal)) === alvo);
}

/* Procura na linha um número de 8 a 14 dígitos que seja código de barras de um produto da aba. */
function buscarCodigoNaLinha(linha, produtos) {
  const numeros = (linha.match(/\d+/g) || []).filter(d => d.length >= 8 && d.length <= 14);
  for (const codigo of numeros) {
    const achados = produtosPorCodigo(produtos, codigo);
    if (achados.length) return { codigo, produtos: achados };
  }
  return null;
}

function criarItemPorCodigo(idx, bruta, linha, achado) {
  const { qtd, resto } = extrairQuantidade(linha);
  const unico = achado.produtos.length === 1 ? achado.produtos[0] : null;
  return {
    id: 'i' + idx,
    linha: idx + 1,
    original: bruta.trim(),
    textoProduto: resto,
    qtd,
    qtdOriginal: qtd,
    precoNoTexto: /r\$/i.test(resto) ? ultimoValorEmReais(resto) : null,
    produto: unico,
    modo: unico ? 'auto' : null,
    motivoBusca: unico ? '' : `O código ${achado.codigo} está em ${achado.produtos.length} produtos da tabela. Escolha um.`,
    candidatos: unico ? [] : achado.produtos.map(p => ({ prod: p, nivel: 'total', obs: [] })),
    removido: false
  };
}

/* ============ ESTADO DA APLICAÇÃO ============ */
const estado = {
  base: null,
  cliente: null,
  clientePendencias: [],
  itens: [],
  info: null,
  ignoradas: [],
  interpretado: false,
  itensCodigo: [],     // itens adicionados pelo código de barras (não dependem do texto)
  clienteCodigo: null,
  // Pedido salvo (planilha de pedidos). pedidoId fica null até a 1ª gravação.
  pedidoId: null,
  numero: null,           // nº sequencial (000001…), definido na 1ª gravação
  idPendente: null,       // ID gerado para a 1ª gravação; reaproveitado se ela precisar ser repetida
  versao: null,           // versão do pedido aberta/gravada (controle contra sobrescrever)
  assinaturaSalva: null,  // conteúdo do último salvamento; diferente do atual = alterações não salvas
  salvando: false,
  msgSalvar: null         // { tipo, html, assinatura }
};

/* Itens do texto interpretado + itens adicionados pelo código de barras. */
const todosItens = () => estado.itens.concat(estado.itensCodigo);
const haPedido = () => estado.interpretado || estado.itensCodigo.length > 0;

const $ = id => document.getElementById(id);

/* "1 item", "3 itens". */
const rolagem = () => (window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth');
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

/* Ícone + texto de um botão. Só mexe na tela quando algo mudou, para não repetir a animação. */
const icone = (nome, classe) => `<svg class="ico${classe ? ' ' + classe : ''}" aria-hidden="true"><use href="#i-${nome}"/></svg>`;
function rotularBotao(bt, nomeIcone, texto, classeIcone) {
  const chave = nomeIcone + '|' + texto;
  if (bt.dataset.rotulo === chave) return;
  bt.dataset.rotulo = chave;
  bt.innerHTML = `${icone(nomeIcone, classeIcone)}<span>${escapeHtml(texto)}</span>`;
}

/* Redesenha depois que o clique ou o Tab em andamento terminar. Sem isso, o botão
   clicado logo após editar um campo era recriado no meio do clique e o clique se perdia. */
let ponteiroApertado = false;
let redesenhoPendente = false;
function renderizarDepois() {
  if (ponteiroApertado) { redesenhoPendente = true; return; }
  setTimeout(renderizar, 0);
}
document.addEventListener('pointerdown', () => { ponteiroApertado = true; }, true);
['pointerup', 'pointercancel'].forEach(ev => document.addEventListener(ev, () => {
  ponteiroApertado = false;
  if (redesenhoPendente) { redesenhoPendente = false; setTimeout(renderizar, 0); }
}, true));

/* ============ CARREGAMENTO DA PLANILHA ============ */
function definirStatusBase(tipo, texto, detalhe) {
  const el = $('status-base');
  el.className = 'status-base ' + tipo;
  $('txt-base').textContent = texto;
  $('det-base').textContent = detalhe || '';
  $('mais-base').hidden = !detalhe;
  $('mais-base').open = false;
  $('mais-base').classList.remove('com-aviso');
  $('tit-base').textContent = 'Detalhes';
  $('btn-recarregar').classList.toggle('girando', tipo === 'carregando');
  atualizarBotaoInterpretar();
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
  const faltaPermissaoPedidos = logado && window.AmipetPedidos && AmipetPedidos.configurado() && !fonte.podeGravarPlanilhas();
  $('btn-entrar').hidden = !(fonte && fonte.configurado) || (logado && !faltaPermissaoPedidos);
  $('btn-recarregar').hidden = !logado && !(window.google && google.script && google.script.run);
  $('btn-sair').hidden = !logado;
}

/* Recebe a base já lida (do Drive ou do Apps Script) e libera a tela. */
function aplicarBase(resp) {
  if (!resp || !resp.ok) {
    estado.base = null;
    definirStatusBase('erro', resp && resp.erro ? resp.erro : 'Não foi possível ler a tabela de preços. Clique em “Atualizar”.', resp && resp.detalhe);
    return;
  }
  estado.base = prepararBase(resp);
  const qtd = resp.clientes.length;
  const atualizado = resp.arquivo ? new Date(resp.arquivo.atualizadoEm).toLocaleString('pt-BR') : '';
  const avisos = resp.avisos || [];
  definirStatusBase('ok', `Preços carregados · ${plural(qtd, 'cliente', 'clientes')}`,
    [resp.arquivo ? `${resp.arquivo.nome}\nAlterada em ${atualizado}` : '', ...avisos].filter(Boolean).join('\n'));
  if (avisos.length) {
    $('tit-base').textContent = plural(avisos.length, 'aviso', 'avisos');
    $('mais-base').classList.add('com-aviso');
  }
  atualizarBotaoInterpretar();
  identificarCliente(false);
}

function falhaBase(erro) {
  estado.base = null;
  const msg = erro && erro.message ? erro.message : String(erro);
  if (erro && (erro.codigo === 'LOGIN' || erro.codigo === 'CONFIG')) {
    // Não é erro: falta entrar com o Google (ou o login ainda não foi configurado).
    definirStatusBase('login', msg, '');
  } else {
    definirStatusBase('erro', 'Não foi possível abrir a tabela de preços.', msg);
    $('mais-base').open = true;
  }
  atualizarBotoesBase();
}

function carregarBase(forcar) {
  definirStatusBase('carregando', 'Carregando preços…');
  $('btn-interpretar').disabled = true;
  const sucesso = resp => { aplicarBase(resp); atualizarBotoesBase(); };
  if (typeof window.AMIPET_CARREGAR_BASE === 'function') {
    window.AMIPET_CARREGAR_BASE(forcar).then(sucesso, falhaBase);
  } else if (window.google && google.script && google.script.run) {
    // Compatibilidade: a mesma tela ainda funciona dentro do Apps Script antigo.
    google.script.run.withSuccessHandler(sucesso).withFailureHandler(falhaBase).carregarBase(!!forcar);
  } else {
    definirStatusBase('erro', 'Não foi possível abrir a tabela de preços.', 'Os arquivos js/planilha.js e js/fonte-dados.js não foram carregados.');
  }
}

function entrarGoogle() {
  window.AmipetFonte.entrar().then(() => {
    carregarBase(true);
    if (!$('consulta').hidden) carregarConsulta();
    if (window.AmipetCupom) AmipetCupom.aoEntrar();
    renderizar();
  }, falhaBase);
}

/* Sai da conta e recarrega a página, para não deixar preços nem pedidos na tela. */
function sairGoogle() {
  if (estado.salvando) {
    alert('O pedido está sendo salvo. Espere terminar para sair.');
    return;
  }
  const naoSalvo = estado.pedidoId ? temAlteracoesNaoSalvas() : haPedido() || !!$('in-pedido').value.trim();
  if (naoSalvo && !confirm('Sair da conta? O que está na tela e não foi salvo será perdido.')) return;
  window.AmipetFonte.sair();
  if (window.AmipetCupom) AmipetCupom.esquecerProduto();
  resetarFormulario();   // o navegador pode devolver o texto dos campos ao recarregar
  location.reload();
}

/* "Ler pedido" só fica disponível com a planilha carregada e texto colado. */
function atualizarBotaoInterpretar() {
  const temTexto = !!$('in-pedido').value.trim();
  $('btn-interpretar').disabled = !estado.base || !temTexto;
  const dica = $('dica-ler');
  dica.classList.toggle('dica-teclado', !!estado.base && temTexto);
  dica.textContent = !estado.base ? 'Disponível quando os preços carregarem.' : !temTexto ? 'Cole o pedido para continuar.' : 'ou Ctrl + Enter';
  if (!haPedido()) atualizarBarraAcao(null);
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
    mostrar(exigir ? 'erro' : '', exigir ? 'Informe o CNPJ ou o nome do cliente.' : '');
    return null;
  }

  let porCnpj = null;
  if (cnpjDig) {
    if (cnpjDig.length !== 14 || !cnpjValido(cnpjDig)) {
      mostrar(cnpjDig.length < 14 && !exigir ? '' : 'erro', cnpjDig.length < 14 && !exigir ? '' : `CNPJ inválido: <strong>${escapeHtml($('in-cnpj').value)}</strong>. Confira os números.`);
      return null;
    }
    const achados = clientes.filter(c => c.cnpj === cnpjDig);
    if (!achados.length) {
      mostrar('erro', `O CNPJ <strong>${formatarCnpj(cnpjDig)}</strong> não está na tabela de preços. Confira o número ou busque pelo nome.`);
      return null;
    }
    if (achados.length > 1) {
      mostrar('erro', `O CNPJ ${formatarCnpj(cnpjDig)} está em mais de uma aba (${achados.map(c => '"' + escapeHtml(c.aba) + '"').join(', ')}). Corrija a tabela de preços para continuar.`);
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
      mostrar('erro', `<strong>CNPJ e nome são de clientes diferentes.</strong> O CNPJ é de ${escapeHtml(porCnpj.nome || porCnpj.aba)}. Corrija ou apague um dos campos.`);
      return null;
    }
    escolhido = porCnpj;
  } else if (porCnpj) {
    escolhido = porCnpj;
  } else if (porNome.length === 1) {
    escolhido = porNome[0];
  } else if (porNome.length > 1) {
    mostrar('aviso', `${porNome.length} clientes com esse nome. Escolha um:`);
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
    mostrar('erro', `Nenhum cliente com o nome <strong>${escapeHtml($('in-nome').value)}</strong>. Tente só uma parte do nome ou use o CNPJ.`);
    return null;
  }

  estado.cliente = escolhido;
  estado.clientePendencias = escolhido.problemas.slice();
  const problemas = escolhido.problemas.length
    ? `<ul class="lista-problemas">${escolhido.problemas.map(p => `<li>${escapeHtml(p)}</li>`).join('')}</ul>` : '';
  mostrar(escolhido.problemas.length ? 'aviso' : 'ok',
    `<strong>${escapeHtml(escolhido.nome || '(nome não encontrado)')}</strong>` +
    `<span>CNPJ ${escapeHtml(formatarCnpj(escolhido.cnpj) || 'não encontrado')} · aba “${escapeHtml(escolhido.aba)}” · ${plural(escolhido.produtos.length, 'produto', 'produtos')}</span>` +
    (escolhido.problemas.length ? `<span class="rot alerta">Confira antes de usar os preços:</span>${problemas}` : ''));
  return escolhido;
}

/* ============ INTERPRETAR ============ */
function interpretar() {
  const cliente = identificarCliente(true);
  if (!cliente) {
    estado.itens = [];
    estado.interpretado = false;
    renderizar();
    $('cliente-status').scrollIntoView({ behavior: rolagem(), block: 'center' });
    return;
  }
  const texto = $('in-pedido').value;
  if (!texto.trim()) {
    $('in-pedido').focus();
    return;
  }
  const r = interpretarPedido(texto, cliente);
  estado.itens = r.itens;
  estado.info = r.info;
  estado.ignoradas = r.ignoradas;
  estado.interpretado = true;
  estado.emitidoEm = new Date();
  const dataTexto = dataDoTexto(r.info.data);
  if (dataTexto) $('in-data').value = dataTexto;
  renderizar();
  $('painel-conferencia').scrollIntoView({ behavior: rolagem(), block: 'start' });
}

/* ============ ADICIONAR PELO CÓDIGO DE BARRAS (PASSO 1) ============
   Independe do texto do WhatsApp: o item vai direto para a conferência (passo 2)
   e continua lá mesmo que o texto seja interpretado de novo.
   O leitor funciona como teclado: digita os números e tecla Enter; o cursor passa
   para a quantidade, e Enter na quantidade (ou o botão "Adicionar") inclui o item. */
let produtoCodigo = null;   // produto localizado pelo código atual, aguardando a quantidade
let seqCodigo = 0;

function mostrarStatusCodigo(tipo, html) {
  const box = $('codigo-status');
  box.className = 'cliente-status' + (tipo ? ' ' + tipo : '');
  box.innerHTML = html;
}

/* Localiza o produto do código digitado na aba do cliente. Devolve o produto ou null (com mensagem). */
function localizarPorCodigo() {
  const campo = $('in-codigo');
  const digitado = campo.value.trim();
  const codigo = somenteDigitos(digitado);
  produtoCodigo = null;
  const falhar = html => { mostrarStatusCodigo('erro', html); campo.focus(); campo.select(); return null; };

  if (!digitado) return falhar('Bipe ou digite um código de barras.');
  if (/[^\d\s.\-]/.test(digitado)) return falhar('O código de barras só tem números. Confira o que foi digitado.');
  if (codigo.length < 8 || codigo.length > 14) return falhar(`Esse código tem ${plural(codigo.length, 'número', 'números')}. O código de barras tem de 8 a 14.`);
  if (!estado.base) return falhar('Os preços ainda não carregaram. Entre com o Google ou aguarde.');
  const cliente = estado.cliente || identificarCliente(true);
  if (!cliente) return falhar('Primeiro informe o cliente. Cada cliente tem os seus preços.');

  const achados = produtosPorCodigo(cliente.produtos, codigo);
  if (!achados.length) {
    return falhar(`O código <strong>${escapeHtml(codigo)}</strong> não está na tabela deste cliente. Confira o número ou peça o produto pelo texto.`);
  }
  if (achados.length > 1) {
    return falhar(`O código <strong>${escapeHtml(codigo)}</strong> está em ${achados.length} produtos da tabela deste cliente ` +
      `(${achados.map(p => escapeHtml(p.descricao)).join('; ')}). Nada foi adicionado. Corrija a tabela ou peça o produto pelo texto.`);
  }
  produtoCodigo = achados[0];
  return produtoCodigo;
}

/* Enter no campo do código: localiza o produto e leva o cursor para a quantidade. */
function confirmarCodigo() {
  const prod = localizarPorCodigo();
  if (!prod) return;
  mostrarStatusCodigo('ok', `<strong>${escapeHtml(prod.descricao)}</strong>` +
    `<span>PLU ${escapeHtml(prod.plu || '—')} · ${prod.preco > 0 ? formatarReais(prod.preco) : 'sem preço na tabela'}. Informe a quantidade e tecle Enter.</span>`);
  const q = $('in-codigo-qtd');
  q.focus();
  q.select();
}

function novoItemCodigo(prod, qtd) {
  const codigo = codigoDoProduto(prod);
  return {
    id: 'c' + (++seqCodigo),
    linha: null,
    codigo,
    original: `cód. barras ${codigo}`,
    textoProduto: prod.descricao,
    qtd,
    qtdOriginal: qtd,
    precoNoTexto: null,
    produto: prod,
    modo: 'codigo',
    motivoBusca: '',
    candidatos: [],
    removido: false
  };
}

/* Depois de incluir (ou somar): limpa os campos e volta o cursor para o próximo código. */
function concluirCodigo(titulo, prod, detalhe) {
  $('in-codigo').value = '';
  $('in-codigo-qtd').value = '1';
  produtoCodigo = null;
  estado.clienteCodigo = estado.cliente ? estado.cliente.id : null;
  if (!estado.emitidoEm) estado.emitidoEm = new Date();
  renderizar();
  mostrarStatusCodigo('ok', `<span class="rot">${titulo}</span><strong>${escapeHtml(prod.descricao)}</strong><span>${detalhe}</span>`);
  $('in-codigo').focus();
}

/* Botão "Adicionar" (ou Enter na quantidade). */
function adicionarPorCodigo() {
  const naAba = produtoCodigo && estado.cliente && estado.cliente.produtos.includes(produtoCodigo);
  const prod = naAba ? produtoCodigo : localizarPorCodigo();
  if (!prod) return;
  const inQtd = $('in-codigo-qtd');
  const txtQtd = inQtd.value.trim();
  const qtd = parseInt(txtQtd, 10);
  if (!/^\d+$/.test(txtQtd) || qtd < 1 || qtd > 9999) {
    mostrarStatusCodigo('erro', `Quantidade inválida para <strong>${escapeHtml(prod.descricao)}</strong>. Use um número inteiro, de 1 a 9999.`);
    inQtd.focus();
    inQtd.select();
    return;
  }

  // Produto já está no pedido: pergunta antes de somar.
  const existente = todosItens().find(i => !i.removido && i.produto && i.produto.id === prod.id);
  if (existente) {
    const atual = Number.isInteger(existente.qtd) ? existente.qtd : 0;
    mostrarStatusCodigo('aviso', `<span class="rot alerta">Já está no pedido</span><strong>${escapeHtml(prod.descricao)}</strong>` +
      `<span>Quantidade atual: ${atual || 'não informada'}.</span>` +
      `<div class="acoes-aviso"><button type="button" class="btn-mini" id="btn-somar-codigo">Somar ${qtd} (total ${atual + qtd})</button>` +
      `<button type="button" class="btn-mini" id="btn-cancelar-codigo">Não somar</button></div>`);
    $('btn-somar-codigo').addEventListener('click', () => {
      existente.qtd = atual + qtd;
      concluirCodigo('Somado ao pedido', prod, `Quantidade: ${existente.qtd}`);
    });
    $('btn-cancelar-codigo').addEventListener('click', () => {
      $('in-codigo').value = '';
      $('in-codigo-qtd').value = '1';
      produtoCodigo = null;
      mostrarStatusCodigo('', 'Quantidade mantida.');
      $('in-codigo').focus();
    });
    $('btn-somar-codigo').focus();
    return;
  }

  estado.itensCodigo.push(novoItemCodigo(prod, qtd));
  concluirCodigo('Adicionado ao pedido', prod, `Quantidade: ${qtd}`);
}

/* ============ CÁLCULO E PENDÊNCIAS ============ */
/* Valor unitário usado no cálculo: o digitado no passo 2 ou, sem ele, o da planilha. */
function precoDoItem(item) {
  if (item.precoManual > 0) return item.precoManual;
  return item.produto && item.produto.preco > 0 ? item.produto.preco : null;
}

const formatarValor = n => n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function avaliarItem(item) {
  const pend = [];
  const avisos = [];
  if (!Number.isInteger(item.qtd) || item.qtd < 1) pend.push(item.qtd === null ? 'O texto não diz a quantidade. Preencha o campo.' : 'Quantidade inválida. Use um número inteiro, a partir de 1.');
  const p = item.produto;
  const preco = precoDoItem(item);
  if (!p) {
    pend.push(item.motivoBusca || 'Escolha o produto.');
  } else {
    if (item.precoInvalido) pend.push(`Preço inválido (“${item.precoInvalido}”). Use este formato: 152,90.`);
    else if (!(preco > 0)) pend.push(`Sem preço na tabela do cliente${p.precoTexto && !/^[0.,]+$|^null$/.test(p.precoTexto) ? ' (está escrito “' + p.precoTexto + '”)' : ''}. Preencha o preço.`);
    if (!p.plu) pend.push('Sem código PLU na tabela. Inclua o PLU na tabela de preços e atualize.');
    if (p.eanProblema) avisos.push(p.eanProblema + '.');
    if (item.avisoExtra) avisos.push(item.avisoExtra);
    if (item.precoManual > 0) {
      avisos.push(p.preco > 0
        ? `Preço alterado: ${formatarReais(item.precoManual)}. Na tabela: ${formatarReais(p.preco)}.`
        : `Preço digitado: ${formatarReais(item.precoManual)}. Na tabela não há preço.`);
    }
    if (item.precoNoTexto !== null && preco > 0 && Math.abs(item.precoNoTexto - preco) > 0.005 &&
        Math.abs(item.precoNoTexto - preco * (item.qtd || 0)) > 0.005) {
      avisos.push(`O cliente escreveu ${formatarReais(item.precoNoTexto)}, diferente do preço ${item.precoManual > 0 ? 'digitado' : 'da tabela'}.`);
    }
  }
  const subtotal = !pend.length ? Math.round(item.qtd * preco * 100) / 100 : null;
  return { pend, avisos, subtotal };
}

function calcularPedido() {
  const ativos = todosItens().filter(i => !i.removido);
  ativos.forEach(i => { i.avaliacao = avaliarItem(i); });

  // Agrupa somente linhas confirmadas do MESMO produto (mesma linha da mesma aba) e com o mesmo valor unitário.
  const linhas = [];
  const porProduto = {};
  ativos.forEach(i => {
    const preco = precoDoItem(i);
    if (!i.avaliacao.pend.length) {
      const chave = i.produto.id + '|' + preco;
      if (porProduto[chave]) {
        const g = porProduto[chave];
        g.qtd += i.qtd;
        g.origens.push(i);
        g.subtotal = Math.round(g.qtd * preco * 100) / 100;
        return;
      }
      porProduto[chave] = { produto: i.produto, preco, qtd: i.qtd, origens: [i], subtotal: i.avaliacao.subtotal, pend: [], avisos: i.avaliacao.avisos };
      linhas.push(porProduto[chave]);
    } else {
      linhas.push({ produto: i.produto, preco, qtd: i.qtd, origens: [i], subtotal: null, pend: i.avaliacao.pend, avisos: i.avaliacao.avisos });
    }
  });

  const total = Math.round(linhas.reduce((s, l) => s + (l.subtotal || 0), 0) * 100) / 100;
  const pendGerais = estado.clientePendencias.map(p => 'Cliente/aba: ' + p);
  const info = estado.info || {};
  (info.cnpjsNoTexto || []).forEach(c => {
    if (estado.cliente && c !== estado.cliente.cnpj) pendGerais.push(`O texto traz outro CNPJ: ${formatarCnpj(c)}. Confira o cliente.`);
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
  if (p.doPedidoSalvo) {
    return `<strong>${escapeHtml(p.descricao)}</strong>
    <span class="meta">PLU ${escapeHtml(p.plu || '—')} · EAN ${escapeHtml(p.ean || '—')} · <em class="txt-pend">saiu da tabela do cliente</em></span>`;
  }
  return `<strong>${escapeHtml(p.descricao)}</strong>
    <span class="meta">PLU ${escapeHtml(p.plu || '—')} · EAN ${escapeHtml(p.ean || p.eanOriginal || '—')} · ${p.preco > 0 ? formatarReais(p.preco) : '<em class="txt-pend">sem preço</em>'}</span>`;
}

/* Os cards são recriados a cada mudança; estas duas funções devolvem o cursor ao mesmo campo. */
const CONTROLES_ITEM = ['.item-resumo', 'input[type=number]', '.in-preco', '.act-trocar', '.act-remover', '.busca-manual'];
function focoNaLista() {
  const el = document.activeElement;
  const card = el && el.closest ? el.closest('.item-card') : null;
  if (!card) return null;
  return {
    id: card.dataset.item,
    controle: CONTROLES_ITEM.find(s => el.matches(s)) || '.item-resumo',
    campo: el.matches('input[type=number], .in-preco')
  };
}
function devolverFoco(foco) {
  if (!foco) return;
  const card = [...document.querySelectorAll('.item-card')].find(c => c.dataset.item === foco.id);
  const el = card && (card.querySelector(foco.controle) || card.querySelector('.item-resumo, input[type=number]'));
  if (el) { el.focus({ preventScroll: true }); if (el.select && el.matches('input[type=number], .in-preco')) el.select(); }
}

function renderizarConferencia(calc) {
  const lista = $('lista-itens');
  const foco = focoNaLista();
  lista.innerHTML = '';
  const resumo = $('resumo-conferencia');
  if (!haPedido()) {
    // O passo 2 fica sempre visível; antes de haver itens, mostra só uma orientação.
    resumo.className = 'resumo-conferencia vazio';
    resumo.textContent = 'Os itens aparecem aqui depois de ler o pedido ou bipar um produto.';
    $('linhas-ignoradas').innerHTML = '';
    return;
  }
  const pendentes = todosItens().filter(i => !i.removido && i.avaliacao && i.avaliacao.pend.length).length;
  resumo.className = 'resumo-conferencia ' + (calc.bloqueado ? 'pendente' : 'ok');
  resumo.innerHTML = calc.bloqueado
    ? `${pendentes ? `<strong>Falta conferir ${plural(pendentes, 'item', 'itens')}.</strong>` : ''}${calc.pendGerais.length ? ' ' + calc.pendGerais.map(escapeHtml).join(' ') : ''}`.trim()
    : '<strong>Tudo conferido.</strong>';

  todosItens().forEach(item => {
    const av = item.avaliacao || { pend: [], avisos: [] };
    const card = document.createElement('div');
    const status = item.removido ? 'removido' : (av.pend.length ? 'pendente' : 'ok');
    card.className = 'item-card ' + status;
    card.dataset.item = item.id;
    const rotuloStatus = item.removido ? 'Removido' : av.pend.length ? 'Pendente' :
      item.modo === 'manual' ? 'Escolhido por você' : item.modo === 'codigo' ? 'Código de barras' :
      item.modo === 'salvo' ? 'Pedido salvo' : 'Reconhecido';
    // Item certo fica resumido em uma linha (com o texto do cliente, para comparar) e abre ao tocar.
    // Se a pessoa está digitando nele, continua aberto.
    const certo = status === 'ok';
    if (foco && foco.id === item.id && foco.campo) item.aberto = true;
    const aberto = !certo || !!item.aberto;
    if (certo && !aberto) card.classList.add('fechado');
    const origem = item.linha ? `“${escapeHtml(item.original)}”` : item.modo === 'codigo' ? `Código ${escapeHtml(item.codigo)}` : '';
    const resumoItem = certo ? `
      <button type="button" class="item-resumo" aria-expanded="${aberto}">
        <span class="res-qtd">${item.qtd}<span aria-hidden="true"> ×</span></span>
        <span class="res-produto"><strong>${escapeHtml(item.produto.descricao)}</strong>${origem || item.modo === 'manual' ? `<span class="original">${origem}${item.modo === 'manual' ? ' · escolhido por você' : ''}</span>` : ''}</span>
        <span class="res-subtotal">${formatarReais(av.subtotal)}</span>
      </button>` : '';
    card.innerHTML = certo && !aberto ? `${resumoItem}
      ${av.avisos.length ? `<ul class="avisos">${av.avisos.map(m => `<li>${escapeHtml(m)}</li>`).join('')}</ul>` : ''}` : `${resumoItem}
      <div class="item-topo" ${certo ? 'hidden' : ''}>
        <span class="chip ${status}">${rotuloStatus}</span>
        <span class="original" title="${item.linha ? 'Linha ' + item.linha + ' do texto colado' : item.modo === 'salvo' ? 'Item carregado do pedido salvo' : 'Lido pelo código de barras'}">${item.linha ? `“${escapeHtml(item.original)}”` : item.modo === 'salvo' ? '' : escapeHtml(item.codigo)}</span>
      </div>
      <div class="item-corpo">
        <label class="campo-qtd">Quant.
          <input type="number" min="1" step="1" inputmode="numeric" value="${item.qtd === null ? '' : item.qtd}" ${item.removido ? 'disabled' : ''}>
        </label>
        <label class="campo-qtd">Preço (R$)
          <input type="text" class="in-preco" inputmode="decimal" placeholder="0,00" autocomplete="off" value="${item.precoInvalido ? escapeHtml(item.precoInvalido) : (precoDoItem(item) > 0 ? formatarValor(precoDoItem(item)) : '')}" ${item.removido ? 'disabled' : ''}>
        </label>
        <div class="item-produto">${item.produto ? htmlProdutoResumo(item.produto) : '<em class="txt-pend">Produto não definido</em>'}</div>
        <div class="item-acoes">
          ${item.produto && !item.removido ? '<button type="button" class="btn-mini act-trocar" aria-expanded="${!!item.mostrarEscolha}">Trocar</button>' : ''}
          <button type="button" class="btn-mini act-remover">${item.removido ? 'Restaurar' : 'Remover'}</button>
        </div>
      </div>
      ${!item.removido && av.pend.length ? `<ul class="motivos">${av.pend.map(m => `<li>${escapeHtml(m)}</li>`).join('')}</ul>` : ''}
      ${!item.removido && av.avisos.length ? `<ul class="avisos">${av.avisos.map(m => `<li>${escapeHtml(m)}</li>`).join('')}</ul>` : ''}
      <div class="item-escolha" ${(!item.removido && (!item.produto || item.mostrarEscolha)) ? '' : 'hidden'}>
        ${item.candidatos.length ? `<div class="rot-escolha">Escolha o produto:</div><div class="candidatos"></div>` : ''}
        <div class="busca-wrapper">
          <input type="text" class="busca-manual" placeholder="Buscar por nome, PLU ou código" aria-label="Buscar outro produto na tabela do cliente" autocomplete="off">
          <div class="sugestoes-dropdown" hidden></div>
        </div>
      </div>`;

    const btResumo = card.querySelector('.item-resumo');
    if (btResumo) btResumo.addEventListener('click', () => {
      item.aberto = !aberto;
      if (!item.aberto) item.mostrarEscolha = false;
      renderizar();
    });
    lista.appendChild(card);
    if (!aberto) return;

    const inQtd = card.querySelector('input[type=number]');
    inQtd.addEventListener('change', () => {
      const v = parseInt(inQtd.value, 10);
      item.qtd = isNaN(v) ? null : v;
      renderizarDepois();
    });
    const inPreco = card.querySelector('.in-preco');
    inPreco.addEventListener('change', () => {
      const txt = inPreco.value.trim();
      const v = parsePreco(txt);
      item.precoInvalido = null;
      item.precoManual = null;
      if (!txt) {
        // Campo vazio: volta a usar o preço da planilha (se houver).
      } else if (!/^(r\$)?\s*[\d.,]+$/i.test(txt) || isNaN(v)) {
        item.precoInvalido = txt;
      } else {
        const valor = Math.round(v * 100) / 100;
        const daPlanilha = item.produto && item.produto.preco > 0 ? item.produto.preco : null;
        if (daPlanilha === null || Math.abs(valor - daPlanilha) > 0.005) item.precoManual = valor;
      }
      renderizarDepois();
    });
    // "Remover" tira o item da conferência de vez; para voltar, é só adicioná-lo de novo.
    card.querySelector('.act-remover').addEventListener('click', () => {
      estado.itens = estado.itens.filter(i => i !== item);
      estado.itensCodigo = estado.itensCodigo.filter(i => i !== item);
      renderizar();
    });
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
  });

  devolverFoco(foco);

  const ign = $('linhas-ignoradas');
  const info = estado.info || {};
  const extras = [];
  if (info.numero) extras.push(`Nº no texto: <strong>${escapeHtml(info.numero)}</strong>`);
  if (info.data) extras.push(`Data no texto: <strong>${escapeHtml(info.data)}</strong>`);
  if (info.totalInformado !== null && info.totalInformado !== undefined) extras.push(`Total no texto: <strong>${formatarReais(info.totalInformado)}</strong>`);
  ign.innerHTML = (extras.length ? `<p>${extras.join(' · ')}</p>` : '') +
    (estado.ignoradas.length ? `<details><summary>${plural(estado.ignoradas.length, 'linha ficou', 'linhas ficaram')} de fora</summary><ul>${estado.ignoradas.map(l => `<li>“${escapeHtml(l.texto)}” (${escapeHtml(l.motivo)})</li>`).join('')}</ul></details>` : '');
}

function selecionarProduto(item, prod) {
  // O valor digitado era do produto anterior; ao trocar de produto, volta ao preço da planilha.
  if (item.produto && item.produto.id !== prod.id) { item.precoManual = null; item.precoInvalido = null; }
  item.produto = prod;
  item.modo = 'manual';
  item.mostrarEscolha = false;
  item.aberto = false;
  renderizar();
}

/* Busca por palavras, restrita à tabela do cliente. Setas escolhem, Enter confirma, Esc fecha. */
let seqSugestoes = 0;
function ligarBuscaManual(input, lista, aoEscolher) {
  if (!input) return;
  // Esconde pelo JavaScript (e não por style="" no HTML) para respeitar a Content-Security-Policy.
  lista.hidden = false;
  lista.style.display = 'none';
  lista.id = 'sugestoes-' + (++seqSugestoes);
  lista.setAttribute('role', 'listbox');
  input.setAttribute('role', 'combobox');
  input.setAttribute('aria-expanded', 'false');
  input.setAttribute('aria-controls', lista.id);
  let marcado = -1;
  const opcoes = () => [...lista.querySelectorAll('[role=option]')];
  const marcar = i => {
    const ops = opcoes();
    if (!ops.length) return;
    marcado = (i + ops.length) % ops.length;
    ops.forEach((o, k) => o.setAttribute('aria-selected', String(k === marcado)));
    ops[marcado].scrollIntoView({ block: 'nearest' });
    input.setAttribute('aria-activedescendant', ops[marcado].id);
  };
  input.addEventListener('keydown', e => {
    const aberta = lista.style.display === 'block';
    if (e.key === 'ArrowDown' && aberta) { e.preventDefault(); marcar(marcado + 1); }
    else if (e.key === 'ArrowUp' && aberta) { e.preventDefault(); marcar(marcado < 0 ? -1 : marcado - 1); }
    else if (e.key === 'Enter' && aberta && marcado >= 0) { e.preventDefault(); opcoes()[marcado].escolher(); }
    else if (e.key === 'Escape' && aberta) { lista.style.display = 'none'; input.setAttribute('aria-expanded', 'false'); }
  });
  input.addEventListener('input', () => {
    lista.innerHTML = '';
    marcado = -1;
    input.removeAttribute('aria-activedescendant');
    input.setAttribute('aria-expanded', 'false');
    const termos = normalizarTexto(input.value.trim()).split(/\s+/).filter(Boolean);
    if (!termos.length || !estado.cliente) { lista.style.display = 'none'; return; }
    const digitos = somenteDigitos(input.value);
    const resultados = estado.cliente.produtos.filter(p =>
      termos.every(t => p.descNorm.includes(t)) ||
      (digitos.length >= 4 && (somenteDigitos(p.plu).includes(digitos) || p.ean.includes(digitos)))
    ).slice(0, 30);
    if (!resultados.length) {
      lista.innerHTML = '<div class="sugestao-item vazio">Nenhum produto com esse nome ou código.</div>';
      lista.style.display = 'block';
      return;
    }
    resultados.forEach((prod, k) => {
      const div = document.createElement('div');
      div.className = 'sugestao-item';
      div.id = lista.id + '-' + k;
      div.setAttribute('role', 'option');
      div.setAttribute('aria-selected', 'false');
      div.escolher = () => aoEscolher(prod);
      div.innerHTML = `<strong>${escapeHtml(prod.descricao)}</strong><span class="sug-codigo">PLU ${escapeHtml(prod.plu || '—')} · ${prod.preco > 0 ? formatarReais(prod.preco) : 'sem preço'}</span>`;
      div.addEventListener('mousedown', e => { e.preventDefault(); aoEscolher(prod); });
      lista.appendChild(div);
    });
    lista.style.display = 'block';
    input.setAttribute('aria-expanded', 'true');
  });
  input.addEventListener('blur', () => setTimeout(() => { lista.style.display = 'none'; input.setAttribute('aria-expanded', 'false'); }, 150));
}

/* ============ RENDERIZAÇÃO: DOCUMENTO (PRÉVIA = IMPRESSÃO) ============ */
function renderizarDocumento(calc) {
  const doc = $('documento');
  if (!haPedido() || !estado.cliente) {
    doc.innerHTML = '<p class="doc-vazio">A prévia da folha aparece aqui.</p>';
    doc.classList.add('vazio');
    document.body.classList.remove('pedido-pendente');
    return;
  }
  doc.classList.remove('vazio');
  const naoSalvo = !calc.bloqueado && !pedidoSalvoAtual(calc);
  document.body.classList.toggle('pedido-pendente', calc.bloqueado || naoSalvo);
  const c = estado.cliente;
  const info = estado.info || {};
  const numero = numeroDoPedido();
  const dataPedido = $('in-data').value;
  const emitido = estado.emitidoEm || new Date();

  const linhasHtml = calc.linhas.map(l => {
    const p = l.produto;
    const pend = l.pend.length;
    const variacao = p ? descreverVariacao(p) : '';
    const codigo = p && p.ean
      ? `${svgEan(p.ean)}<span class="ean-digitos">${p.ean}</span>`
      : `<span class="ean-falta">${p ? escapeHtml(p.eanProblema || 'Sem código de barras') : '—'}</span>`;
    return `<tr class="${pend ? 'linha-pendente' : ''}">
      <td class="c-check"><span class="caixa-check" aria-hidden="true"></span></td>
      <td class="c-qtd">${l.qtd === null || l.qtd === undefined ? '?' : l.qtd}</td>
      <td class="c-plu">${p ? escapeHtml(p.plu || '—') : '—'}</td>
      <td class="c-desc">
        <strong>${p ? escapeHtml(p.descricao) : 'PRODUTO NÃO IDENTIFICADO'}</strong>
        ${variacao ? `<span class="var">${escapeHtml(variacao)}</span>` : ''}
        ${pend ? `<span class="pend-txt">PENDENTE: ${escapeHtml(l.pend.join(' '))}</span>` : ''}
      </td>
      <td class="c-num">${p && l.preco > 0 ? formatarReais(l.preco) : '—'}</td>
      <td class="c-num">${l.subtotal !== null ? formatarReais(l.subtotal) : '<span class="pend-txt">fora do total</span>'}</td>
      <td class="c-ean">${codigo}</td>
    </tr>`;
  }).join('');

  const pendencias = [...calc.pendGerais];
  calc.linhas.forEach(l => {
    if (l.pend.length) pendencias.push(`${l.origens.map(o => (o.linha ? 'Linha ' + o.linha : 'Código de barras ' + o.codigo)).join(', ')} (“${l.origens[0].original}”): ${l.pend.join(' ')}`);
  });

  /* Contagem que o separador confere: linhas e unidades. */
  const nItens = calc.linhas.length;
  const nUnidades = calc.linhas.reduce((s, l) => s + (Number.isFinite(Number(l.qtd)) && l.qtd !== null ? Number(l.qtd) : 0), 0);
  const qtdIncerta = calc.linhas.some(l => l.qtd === null || l.qtd === undefined);
  const contagem = `${nItens} ${nItens === 1 ? 'item' : 'itens'} · ${nUnidades}${qtdIncerta ? '+' : ''} ${nUnidades === 1 ? 'unidade' : 'unidades'}`;
  const estadoCurto = calc.bloqueado ? 'AGUARDANDO CONFERÊNCIA — NÃO SEPARAR' : (naoSalvo ? 'PRÉVIA — NÃO SALVO' : '');
  /* Linha de identificação: fica dentro do thead e se repete no topo de cada página. */
  const identPagina = `Pedido ${numero ? escapeHtml(numero) : '(não salvo)'} · ${escapeHtml(c.nome || '')} · ${contagem}${estadoCurto ? ` · <b>${estadoCurto}</b>` : ''}`;

  doc.innerHTML = `
    ${calc.bloqueado ? '<div class="faixa-pendente">PRÉVIA — PEDIDO AGUARDANDO CONFERÊNCIA (não finalizado)</div><div class="marca-dagua" aria-hidden="true">AGUARDANDO<br>CONFERÊNCIA</div>' : ''}
    ${naoSalvo ? `<div class="faixa-pendente">PRÉVIA — ${estado.pedidoId ? 'ALTERAÇÕES AINDA NÃO SALVAS' : 'PEDIDO AINDA NÃO SALVO'}</div><div class="marca-dagua" aria-hidden="true">PRÉVIA<br>NÃO SALVO</div>` : ''}
    <header class="doc-cab">
      <div class="doc-marca">
        ${LOGO_URL ? `<img src="${LOGO_URL}" alt="Amipet" class="doc-logo">` : '<span class="doc-logo-texto">amipet</span>'}
        <h1 class="doc-titulo">Pedido de venda <span class="doc-numero">${numero ? 'nº ' + escapeHtml(numero) : '(nº gerado ao salvar)'}</span></h1>
      </div>
      <div class="doc-ident">
        <div><span class="rot">Data do pedido</span>${dataPedido ? escapeHtml(formatarDataIso(dataPedido)) : 'não informada'}</div>
        <div><span class="rot">Emitido em</span>${emitido.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</div>
      </div>
    </header>
    <section class="doc-cliente">
      <div><span class="rot">Cliente</span><strong>${escapeHtml(c.nome || '(nome não encontrado na aba)')}</strong></div>
      <div><span class="rot">CNPJ</span><strong>${escapeHtml(formatarCnpj(c.cnpj) || 'não encontrado')}</strong></div>
      <div class="doc-contagem"><span class="rot">Separar</span><strong>${contagem}</strong></div>
    </section>
    <table class="doc-tabela">
      <colgroup><col class="c-check"><col class="c-qtd"><col class="c-plu"><col class="c-desc"><col class="c-num"><col class="c-num"><col class="c-ean"></colgroup>
      <thead><tr class="linha-ident"><th colspan="7">${identPagina}</th></tr><tr>
        <th class="c-check" title="Marque ao separar"><svg class="icone-check" viewBox="0 0 12 12" role="img" aria-label="Separado"><path d="M2 6.4l2.6 2.6L10 3.4" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg></th><th class="c-qtd">Qtd</th><th class="c-plu">PLU</th><th class="c-desc">Descrição do produto</th>
        <th class="c-num">Preço unit.</th><th class="c-num">Subtotal</th><th class="c-ean">Código de barras</th>
      </tr></thead>
      <tbody>${linhasHtml || '<tr><td colspan="7" class="doc-vazio">Nenhum item.</td></tr>'}</tbody>
    </table>
    <section class="doc-totais">
      <div class="total-linha"><span class="total-contagem">${contagem}</span><span>Valor total</span><strong>${formatarReais(calc.total)}</strong></div>
      ${info.totalInformado !== null && info.totalInformado !== undefined ? `<div class="total-info ${Math.abs(calc.diferencaTotal) >= 0.01 ? 'diverge' : ''}">Total informado no texto: ${formatarReais(info.totalInformado)} ${Math.abs(calc.diferencaTotal) >= 0.01 ? `— diferença de ${formatarReais(Math.abs(calc.diferencaTotal))}` : '— confere com a planilha'}</div>` : ''}
    </section>
    ${pendencias.length ? `<section class="doc-pendencias"><h3>Pendências para conferência administrativa</h3><ul>${pendencias.map(p => `<li>${escapeHtml(p)}</li>`).join('')}</ul></section>` : ''}
`;
}

/* Logo do PDF (cópia em assets/images). Vazio = nome em texto. */
const LOGO_URL = 'assets/images/amipet-logo.png';

function renderizar() {
  const calc = haPedido() ? calcularPedido() : null;
  renderizarConferencia(calc || { bloqueado: true, pendGerais: [] });
  renderizarDocumento(calc);
  atualizarSalvarImprimir(calc);
  marcarPassos(calc);
  ajustarPrevia();
  atualizarBarraAcao(calc);
}

/* Barra fixa do celular: total e UM próximo passo (ler, conferir, salvar ou imprimir). */
let proximoPasso = null;
function atualizarBarraAcao(calc) {
  const temTexto = !!estado.base && !!$('in-pedido').value.trim();
  const salvo = pedidoSalvoAtual(calc);
  const pendentes = calc ? calc.itensPendentes : 0;
  if (estado.salvando) proximoPasso = 'salvando';
  else if (calc && salvo) proximoPasso = 'imprimir';
  else if (calc && calc.bloqueado) proximoPasso = 'conferir';
  else if (calc) proximoPasso = 'salvar';
  else proximoPasso = temTexto ? 'ler' : null;

  const barra = $('barra-acao');
  barra.hidden = !proximoPasso;
  if (proximoPasso) document.body.dataset.proximo = proximoPasso;
  else delete document.body.dataset.proximo;
  if (!proximoPasso) return;

  const bt = $('btn-proximo');
  const [ic, texto, classe] = {
    ler: ['seta', 'Ler pedido', 'ico-seta'],
    conferir: ['seta', 'Ver pendência', 'ico-seta'],
    salvar: ['salvar', estado.pedidoId ? 'Salvar alterações' : 'Salvar pedido'],
    salvando: ['girando', 'Salvando…'],
    imprimir: ['imprimir', 'Imprimir ou PDF']
  }[proximoPasso];
  rotularBotao(bt, ic, texto, classe);
  bt.disabled = proximoPasso === 'salvando' || (proximoPasso === 'salvar' && $('btn-salvar').disabled);
  bt.classList.toggle('btn-ocupado', proximoPasso === 'salvando');
  bt.classList.toggle('liberado', proximoPasso === 'imprimir');
  $('barra-rotulo').textContent = !calc ? 'Pedido colado'
    : salvo ? `Nº ${numeroDoPedido()} salvo`
    : pendentes ? `Falta conferir ${plural(pendentes, 'item', 'itens')}`
    : calc.bloqueado ? 'Há uma pendência' : 'Total do pedido';
  $('barra-total').textContent = calc ? formatarReais(calc.total) : '';
}

async function executarProximoPasso() {
  const irPara = el => el && el.scrollIntoView({ behavior: rolagem(), block: 'center' });
  if (proximoPasso === 'ler') interpretar();
  else if (proximoPasso === 'conferir') {
    const card = document.querySelector('.item-card.pendente');
    irPara(card || $('resumo-conferencia'));
    const campo = card && ['.candidato', '.busca-manual', '.in-preco'].map(c => card.querySelector(c)).find(el => el && el.offsetParent);
    if (campo) campo.focus({ preventScroll: true });
  } else if (proximoPasso === 'salvar') {
    await salvarPedido();
    // Só leva até a mensagem quando ela pede atenção.
    if (estado.msgSalvar && estado.msgSalvar.tipo !== 'ok') irPara($('salvar-status'));
  } else if (proximoPasso === 'imprimir') imprimir();
}

/* O número do passo vira um check quando a parte dele está pronta. */
function marcarPassos(calc) {
  const feito = [
    !!(estado.cliente && haPedido()),
    !!(calc && estado.cliente && !calc.bloqueado),
    pedidoSalvoAtual(calc)
  ];
  feito.forEach((ok, i) => {
    const el = $('passo-' + (i + 1));
    if (el.classList.contains('feito') === ok) return;
    el.classList.toggle('feito', ok);
    el.innerHTML = ok ? icone('check', 'ico-desenha') : String(i + 1);
  });
}

/* Em tela estreita a folha A4 encolhe até caber inteira (antes, preço e total ficavam cortados).
   O botão alterna para o tamanho real. A impressão nunca usa essa escala. */
let previaReal = false;
function ajustarPrevia() {
  const palco = $('palco');
  const doc = $('documento');
  const bt = $('btn-zoom');
  const vazio = doc.classList.contains('vazio');
  if (!palco.clientWidth) return;
  const est = getComputedStyle(palco);
  const livre = palco.clientWidth - parseFloat(est.paddingLeft) - parseFloat(est.paddingRight);
  const folha = 210 / 25.4 * 96;
  const cabe = livre >= folha;
  bt.hidden = vazio || cabe;
  bt.textContent = previaReal ? 'Ajustar à tela' : 'Ver em tamanho real';
  bt.setAttribute('aria-pressed', String(previaReal));
  doc.style.setProperty('--escala', vazio || cabe || previaReal ? '1' : String(Math.floor(livre / folha * 1000) / 1000));
}

/* ============ AÇÕES ============ */
/* Só imprime pedido sem pendências e já salvo exatamente como está na tela. */
function imprimir() {
  const calc = calcularPedido();
  if (calc.bloqueado) {
    alert('Resolva as pendências e salve o pedido antes de imprimir.');
    return;
  }
  if (!pedidoSalvoAtual(calc)) {
    alert('Salve o pedido antes de imprimir.');
    return;
  }
  window.print();
}

function limpar() {
  if (haPedido() || estado.pedidoId) {
    const pergunta = estado.pedidoId && temAlteracoesNaoSalvas()
      ? 'Começar outro pedido? As alterações não salvas serão perdidas.'
      : estado.pedidoId ? 'Fechar este pedido e começar outro? Ele continua salvo.' : 'Limpar tudo? Este pedido não foi salvo e será perdido.';
    if (!confirm(pergunta)) return;
  }
  resetarFormulario();
  $('in-cnpj').focus();
}

function resetarFormulario() {
  $('in-cnpj').value = '';
  $('in-nome').value = '';
  $('in-pedido').value = '';
  $('in-codigo').value = '';
  $('in-codigo-qtd').value = '1';
  produtoCodigo = null;
  mostrarStatusCodigo('', '');
  estado.cliente = null;
  estado.itens = [];
  estado.itensCodigo = [];
  estado.clienteCodigo = null;
  estado.emitidoEm = null;
  estado.info = null;
  estado.ignoradas = [];
  estado.interpretado = false;
  estado.pedidoId = null;
  estado.numero = null;
  estado.idPendente = null;
  estado.versao = null;
  estado.assinaturaSalva = null;
  estado.msgSalvar = null;
  $('in-data').value = hojeIso();
  identificarCliente(false);
  atualizarBotaoInterpretar();
  renderizar();
}

function iniciar() {
  $('btn-interpretar').addEventListener('click', interpretar);
  $('btn-imprimir').addEventListener('click', imprimir);
  $('btn-salvar').addEventListener('click', salvarPedido);
  $('in-data').addEventListener('change', renderizar);
  $('in-data').value = hojeIso();
  iniciarConsulta();
  $('btn-limpar').addEventListener('click', limpar);
  $('btn-recarregar').addEventListener('click', () => carregarBase(true));
  $('btn-entrar').addEventListener('click', entrarGoogle);
  $('btn-sair').addEventListener('click', sairGoogle);
  let timer;
  const aoDigitar = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      identificarCliente(false);
      let mudou = false;
      if (estado.interpretado) { estado.interpretado = false; estado.itens = []; mudou = true; }
      // Outro cliente identificado: os itens do código de barras eram da aba anterior.
      if (estado.itensCodigo.length && estado.cliente && estado.cliente.id !== estado.clienteCodigo) {
        estado.itensCodigo = [];
        produtoCodigo = null;
        mostrarStatusCodigo('aviso', 'Você trocou de cliente. Os produtos bipados saíram do pedido, porque cada cliente tem os seus preços.');
        mudou = true;
      }
      if (mudou) renderizar();
    }, 350);
  };
  // Máscara do CNPJ: aceita o número digitado ou colado com ou sem pontuação
  // e coloca os pontos, a barra e o traço sozinha. Só os dígitos contam na busca.
  $('in-cnpj').addEventListener('input', () => {
    const campo = $('in-cnpj');
    const pos = campo.selectionStart == null ? campo.value.length : campo.selectionStart;
    const digitosAntes = somenteDigitos(campo.value.slice(0, pos)).length;
    const mascarado = mascararCnpj(campo.value);
    if (mascarado !== campo.value) {
      campo.value = mascarado;
      let novaPos = 0, vistos = 0;
      while (novaPos < mascarado.length && vistos < digitosAntes) {
        if (/\d/.test(mascarado[novaPos])) vistos++;
        novaPos++;
      }
      try { campo.setSelectionRange(novaPos, novaPos); } catch (e) { /* campo sem seleção */ }
    }
    aoDigitar();
  });
  $('in-nome').addEventListener('input', aoDigitar);
  $('in-pedido').addEventListener('keydown', e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) interpretar(); });
  $('in-pedido').addEventListener('input', atualizarBotaoInterpretar);
  $('btn-proximo').addEventListener('click', executarProximoPasso);
  $('btn-codigo').addEventListener('click', adicionarPorCodigo);
  $('in-codigo').addEventListener('input', () => { produtoCodigo = null; });
  $('in-codigo').addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); confirmarCodigo(); }
  });
  $('in-codigo-qtd').addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); adicionarPorCodigo(); }
  });
  $('btn-zoom').addEventListener('click', () => { previaReal = !previaReal; ajustarPrevia(); });
  window.addEventListener('resize', ajustarPrevia);
  // Detalhes da tabela de preços: fecha com Esc ou clicando fora.
  const mais = $('mais-base');
  document.addEventListener('click', e => { if (mais.open && !mais.contains(e.target)) mais.open = false; });
  mais.addEventListener('keydown', e => { if (e.key === 'Escape' && mais.open) { mais.open = false; mais.querySelector('summary').focus(); } });
  atualizarBotaoInterpretar();
  renderizar();
  carregarBase(false);
}

/* ============ DATAS DO PEDIDO ============ */
const pad2 = n => String(n).padStart(2, '0');
function hojeIso() {
  const d = new Date();
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}
/* "11/12/26" ou "11/12/2026" (texto do WhatsApp) → "2026-12-11". Inválida → ''. */
function dataDoTexto(txt) {
  const m = String(txt || '').match(/^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/);
  if (!m) return '';
  const ano = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
  const d = new Date(ano, Number(m[2]) - 1, Number(m[1]));
  if (d.getFullYear() !== ano || d.getMonth() !== Number(m[2]) - 1 || d.getDate() !== Number(m[1])) return '';
  return `${ano}-${pad2(m[2])}-${pad2(m[1])}`;
}
const formatarDataIso = iso => (/^\d{4}-\d{2}-\d{2}/.test(iso || '') ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : (iso || ''));
const formatarMomento = t => (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(t || '') ? `${formatarDataIso(t)} ${t.slice(11, 16)}` : (t || ''));
const idCurto = id => String(id || '').slice(0, 8).toUpperCase();
const numeroDoPedido = () => (estado.pedidoId ? estado.numero || '' : '');

/* ============ SALVAR PEDIDO (planilha de pedidos) ============ */
/* Itens no formato gravado: uma entrada por linha da prévia (já agrupada). */
function itensParaSalvar(calc) {
  return calc.linhas.map(l => {
    const p = l.produto;
    const tabela = p.preco > 0 ? p.preco : null;
    return {
      qtd: l.qtd,
      plu: p.plu || '',
      ean: p.ean || '',
      descricao: p.descricao,
      variacao: descreverVariacao(p),
      preco: l.preco,
      precoTabela: tabela,
      precoAlterado: tabela === null || Math.abs(l.preco - tabela) > 0.005,
      subtotal: l.subtotal
    };
  });
}

/* Resumo do conteúdo que importa para o pedido. Se mudar, é preciso salvar de novo. */
function assinaturaDe(cliente, data, itens) {
  return JSON.stringify({
    cliente, data: data || '',
    itens: itens.map(i => [i.qtd, i.plu || '', i.ean || '', i.descricao, Math.round(i.preco * 100)])
  });
}

function assinaturaAtual(calc) {
  if (!calc || calc.bloqueado || !estado.cliente) return null;
  return assinaturaDe(estado.cliente.cnpj || estado.cliente.aba, $('in-data').value, itensParaSalvar(calc));
}

function pedidoSalvoAtual(calc) {
  const a = assinaturaAtual(calc);
  return !!(a && estado.pedidoId && estado.assinaturaSalva === a);
}

function temAlteracoesNaoSalvas() {
  const calc = haPedido() ? calcularPedido() : null;
  return !!estado.pedidoId && !pedidoSalvoAtual(calc);
}

function mostrarMsgSalvar(tipo, html) {
  const box = $('salvar-status');
  box.className = 'cliente-status ' + tipo;
  box.innerHTML = html;
}

function atualizarSalvarImprimir(calc) {
  const pedidos = window.AmipetPedidos;
  const configurado = !!(pedidos && pedidos.configurado());
  const assinatura = assinaturaAtual(calc);
  const salvo = pedidoSalvoAtual(calc);
  const semPendencia = !!(calc && !calc.bloqueado && estado.cliente);

  // Um botão principal por vez: primeiro Salvar; depois de salvo, Imprimir.
  const btSalvar = $('btn-salvar');
  btSalvar.disabled = !semPendencia || !configurado || estado.salvando || salvo;
  if (estado.salvando) rotularBotao(btSalvar, 'girando', 'Salvando…');
  else if (salvo) rotularBotao(btSalvar, 'check', 'Pedido salvo', 'ico-desenha');
  else rotularBotao(btSalvar, 'salvar', estado.pedidoId ? 'Salvar alterações' : 'Salvar pedido');
  btSalvar.classList.toggle('btn-ocupado', estado.salvando);
  btSalvar.classList.toggle('salvo', salvo && !estado.salvando);

  const btImprimir = $('btn-imprimir');
  const podeImprimir = semPendencia && salvo && !estado.salvando;
  btImprimir.classList.toggle('btn-primario', podeImprimir);
  btImprimir.classList.toggle('btn-secundario', !podeImprimir);
  btImprimir.classList.toggle('liberado', podeImprimir);
  btImprimir.disabled = !podeImprimir;

  // Mensagem abaixo dos botões
  const m = estado.msgSalvar;
  if (estado.salvando) mostrarMsgSalvar('aviso', 'Salvando. Não feche a página.');
  else if (m && m.assinatura === assinatura) mostrarMsgSalvar(m.tipo, m.html);
  else if (semPendencia && !configurado) mostrarMsgSalvar('aviso', 'Não dá para salvar nem imprimir: falta configurar a planilha de pedidos (<strong>planilhaPedidosId</strong> em js/config.js).');
  else if (estado.pedidoId && semPendencia && !salvo) mostrarMsgSalvar('aviso', 'O pedido mudou. Salve de novo para imprimir.');
  else if (calc && calc.bloqueado) mostrarMsgSalvar('', 'Resolva as pendências do passo 2 para salvar.');
  else if (semPendencia && !salvo) mostrarMsgSalvar('', 'Salve para liberar a impressão.');
  else mostrarMsgSalvar('', '');

  $('txt-numero').textContent = numeroDoPedido() || 'Criado ao salvar';
  $('txt-numero').classList.toggle('definido', !!estado.pedidoId);

  // Faixa de edição no topo
  const faixa = $('faixa-edicao');
  if (estado.pedidoId) {
    faixa.hidden = false;
    faixa.innerHTML = `<span>Pedido <strong>nº ${escapeHtml(numeroDoPedido())}</strong> ${salvo ? 'aberto, sem alterações.' : 'com alterações não salvas.'}</span>` +
      '<button type="button" class="btn-mini" id="btn-sair-edicao">Começar outro pedido</button>';
    $('btn-sair-edicao').addEventListener('click', limpar);
  } else {
    faixa.hidden = true;
    faixa.innerHTML = '';
  }
}

function botaoEntrarHtml() {
  return '<div class="acoes-aviso"><button type="button" class="btn-mini act-entrar-google">Entrar com Google</button></div>';
}
function ligarBotaoEntrar(container) {
  container.querySelectorAll('.act-entrar-google').forEach(b => b.addEventListener('click', entrarGoogle));
}

async function salvarPedido() {
  const calc = calcularPedido();
  if (calc.bloqueado || !estado.cliente) {
    estado.msgSalvar = { tipo: 'erro', html: 'Resolva as pendências do passo 2 para salvar.', assinatura: assinaturaAtual(calc) };
    renderizar();
    return;
  }
  if (!$('in-data').value) $('in-data').value = hojeIso();
  const assinatura = assinaturaAtual(calc);
  const c = estado.cliente;
  if (!estado.pedidoId && !estado.idPendente) estado.idPendente = AmipetPedidos.novoId();
  const dados = {
    id: estado.pedidoId || estado.idPendente,
    data: $('in-data').value,
    cliente: c.nome || '',
    cnpj: c.cnpj || '',
    aba: c.aba,
    itens: itensParaSalvar(calc),
    total: calc.total
  };
  estado.salvando = true;
  renderizar();
  try {
    const r = await AmipetPedidos.salvar(dados, estado.pedidoId ? estado.versao : null);
    const novo = !estado.pedidoId;
    estado.pedidoId = r.pedido.id;
    estado.idPendente = null;
    estado.versao = r.pedido.versao;
    estado.numero = r.pedido.numero;
    estado.assinaturaSalva = assinatura;
    consulta.pedidos = null;   // a lista da aba "Pedidos salvos" será lida de novo
    estado.msgSalvar = {
      tipo: r.aviso ? 'aviso' : 'ok', assinatura,
      html: `<span><strong>Pedido nº ${escapeHtml(r.pedido.numero)} ${novo ? 'salvo' : 'atualizado'}.</strong> Já pode imprimir.</span>` +
        (r.aviso ? `<span>${escapeHtml(r.aviso)}</span>` : '')
    };
  } catch (e) {
    estado.msgSalvar = {
      tipo: 'erro', assinatura,
      html: `<strong>O pedido não foi salvo.</strong><span>${escapeHtml(e.message || String(e))}</span>` +
        (e.codigo === 'LOGIN' ? botaoEntrarHtml() : '')
    };
  } finally {
    estado.salvando = false;
    renderizar();
    ligarBotaoEntrar($('salvar-status'));
    atualizarBotoesBase();
  }
}

/* ============ ABRIR UM PEDIDO SALVO PARA EDIÇÃO ============ */
/* Reencontra o produto na aba atual do cliente; se ele não existir mais, usa os dados gravados. */
function produtoDoItemSalvo(cliente, i) {
  const prods = cliente.produtos;
  const desc = normalizarTexto(i.descricao);
  const plu = String(i.plu || '').trim();
  let achados = i.ean ? prods.filter(p => p.ean === i.ean) : [];
  if (achados.length > 1 && plu) achados = achados.filter(p => String(p.plu).trim() === plu);
  if (achados.length > 1) achados = achados.filter(p => p.descNorm === desc);
  if (!achados.length && plu) achados = prods.filter(p => String(p.plu).trim() === plu && p.descNorm === desc);
  if (!achados.length) achados = prods.filter(p => p.descNorm === desc && (!plu || String(p.plu).trim() === plu));
  return achados.length === 1 ? achados[0] : null;
}

function abrirPedidoSalvo(p) {
  const falhar = msg => mostrarStatusConsulta('erro', escapeHtml(msg));
  if (!estado.base) return falhar('Entre com o Google para carregar os preços e abrir o pedido.');
  if (p.status === AmipetPedidos.STATUS_CANCELADO) return falhar('Este pedido foi cancelado e não pode ser editado.');
  if (!p.itensOk) return falhar(`Não dá para abrir o pedido nº ${p.numero || idCurto(p.id)}: a coluna “Itens (JSON)” foi alterada à mão na planilha.`);

  const clientes = estado.base.clientes;
  let achados = p.cnpj ? clientes.filter(c => c.cnpj === p.cnpj) : [];
  if (!achados.length) achados = clientes.filter(c => c.aba === p.aba && (!p.cnpj || !c.cnpj));
  if (achados.length !== 1) {
    return falhar(`Não dá para editar: ${p.cliente || p.aba}${p.cnpj ? ' (CNPJ ' + formatarCnpj(p.cnpj) + ')' : ''} não está na tabela de preços atual.`);
  }
  const editando = estado.pedidoId === p.id;
  if ((haPedido() || estado.pedidoId) && !editando) {
    const descarta = estado.pedidoId ? temAlteracoesNaoSalvas() : true;
    if (descarta && !confirm('Abrir este pedido? O que está na tela e não foi salvo será perdido.')) return;
  } else if (editando && temAlteracoesNaoSalvas() && !confirm('Abrir de novo? As alterações não salvas deste pedido serão perdidas.')) {
    return;
  }

  const cliente = achados[0];
  resetarFormulario();
  $('in-cnpj').value = cliente.cnpj ? formatarCnpj(cliente.cnpj) : '';
  $('in-nome').value = cliente.nome || '';
  if (!identificarCliente(true)) return falhar('Não foi possível abrir o cliente deste pedido. Confira a tabela de preços.');

  let naoEncontrados = 0;
  estado.itensCodigo = p.itens.map((i, k) => {
    let prod = produtoDoItemSalvo(cliente, i);
    let avisoExtra = '';
    if (!prod) {
      naoEncontrados++;
      prod = {
        id: 'salvo:' + p.id + ':' + k, linha: null, plu: i.plu || '', ean: i.ean || '', eanOriginal: i.ean || '',
        eanProblema: i.ean ? '' : 'Código de barras não cadastrado', descricao: i.descricao, preco: null, precoTexto: '',
        analise: analisarTexto(i.descricao), descNorm: normalizarTexto(i.descricao), doPedidoSalvo: true
      };
      avisoExtra = 'Saiu da tabela do cliente. Mantive o preço do pedido salvo.';
    }
    const item = novoItemCodigo(prod, i.qtd);
    item.modo = 'salvo';
    item.original = 'Pedido salvo: ' + i.descricao;
    item.avisoExtra = avisoExtra;
    // Mantém o preço gravado no pedido (inclusive o editado à mão).
    item.precoManual = prod.preco > 0 && Math.abs(prod.preco - i.preco) <= 0.005 ? null : i.preco;
    return item;
  });
  estado.clienteCodigo = cliente.id;
  estado.emitidoEm = new Date();
  $('in-data').value = /^\d{4}-\d{2}-\d{2}$/.test(p.data) ? p.data : '';
  estado.pedidoId = p.id;
  estado.numero = p.numero;
  estado.versao = p.versao;
  estado.assinaturaSalva = assinaturaDe(p.cnpj || p.aba, p.data, p.itens);
  estado.msgSalvar = null;
  renderizar();
  if (naoEncontrados) {
    estado.msgSalvar = {
      tipo: 'aviso', assinatura: assinaturaAtual(calcularPedido()),
      html: `${plural(naoEncontrados, 'produto saiu', 'produtos saíram')} da tabela do cliente. Mantive o preço do pedido salvo. Confira no passo 2.`
    };
    renderizar();
  }
  mostrarAba('novo');
  $('painel-conferencia').scrollIntoView({ behavior: rolagem(), block: 'start' });
}

/* ============ ABA "PEDIDOS SALVOS": CONSULTA E FILTROS ============ */
const consulta = { pedidos: null, carregando: false };

function mostrarAba(qual) {
  const salvos = qual === 'salvos';
  const cupom = qual === 'cupom';
  const novo = !salvos && !cupom;
  $('app').hidden = !novo;
  $('consulta').hidden = !salvos;
  if ($('cupom')) $('cupom').hidden = !cupom;
  document.body.classList.toggle('modo-cupom', cupom);
  [['aba-novo', novo], ['aba-salvos', salvos], ['aba-cupom', cupom]].forEach(([id, ativa]) => {
    if (!$(id)) return;
    $(id).classList.toggle('ativa', ativa);
    $(id).setAttribute('aria-selected', String(ativa));
    $(id).tabIndex = ativa ? 0 : -1;
  });
  if (novo) ajustarPrevia();
  if (salvos && !consulta.pedidos && !consulta.carregando) carregarConsulta();
  if (cupom && window.AmipetCupom) AmipetCupom.mostrar();
}

function mostrarStatusConsulta(tipo, html) {
  const box = $('consulta-status');
  box.className = 'resumo-conferencia ' + tipo;
  box.innerHTML = html;
  ligarBotaoEntrar(box);
}

async function carregarConsulta() {
  if (!window.AmipetPedidos || !AmipetPedidos.configurado()) {
    $('lista-pedidos').innerHTML = '';
    mostrarStatusConsulta('pendente', 'Falta configurar a planilha de pedidos (<strong>planilhaPedidosId</strong> em js/config.js).');
    return;
  }
  consulta.carregando = true;
  $('btn-consultar').disabled = true;
  $('btn-consultar').classList.add('girando');
  $('lista-pedidos').innerHTML = '';
  mostrarStatusConsulta('vazio', 'Carregando pedidos…');
  try {
    const lista = await AmipetPedidos.listar();
    // Mais recentes primeiro: data do pedido e, no mesmo dia, criação.
    lista.sort((a, b) => (b.data + b.criadoEm).localeCompare(a.data + a.criadoEm));
    consulta.pedidos = lista;
    filtrarPedidos();
  } catch (e) {
    consulta.pedidos = null;
    mostrarStatusConsulta('pendente', `<strong>Não foi possível carregar os pedidos.</strong> ${escapeHtml(e.message || String(e))}` +
      (e.codigo === 'LOGIN' ? botaoEntrarHtml() : ''));
  } finally {
    consulta.carregando = false;
    $('btn-consultar').disabled = false;
    $('btn-consultar').classList.remove('girando');
  }
}

function lerFiltros() {
  return {
    inicio: $('f-inicio').value,
    fim: $('f-fim').value,
    cliente: $('f-cliente').value.trim(),
    produto: $('f-produto').value.trim(),
    numero: $('f-numero').value.trim(),
    status: $('f-status').value
  };
}

function atendeFiltros(p, f) {
  if (f.inicio && !(p.data >= f.inicio)) return false;
  if (f.fim && !(p.data && p.data <= f.fim)) return false;
  if (f.status && p.status !== f.status) return false;
  if (f.cliente) {
    const dig = somenteDigitos(f.cliente);
    const soNumeros = dig.length >= 3 && /^[\d.\/\-\s]+$/.test(f.cliente);
    if (soNumeros) {
      if (!p.cnpj.includes(dig)) return false;
    } else {
      const alvo = normalizarTexto(p.cliente + ' ' + p.aba);
      if (!normalizarTexto(f.cliente).split(/\s+/).every(t => alvo.includes(t))) return false;
    }
  }
  if (f.produto) {
    const termos = normalizarTexto(f.produto).split(/\s+/).filter(Boolean);
    const dig = somenteDigitos(f.produto);
    const casa = p.itens.some(i => termos.every(t => normalizarTexto(i.descricao).includes(t)) ||
      (dig.length >= 4 && /^\d+$/.test(f.produto.replace(/\s/g, '')) && (somenteDigitos(i.plu).includes(dig) || String(i.ean || '').includes(dig))));
    if (!casa) return false;
  }
  if (f.numero) {
    const q = normalizarTexto(f.numero).replace(/\s/g, '');
    // Só dígitos: nº exato ("12" encontra 000012). Senão: começo do ID.
    const casaNumero = /^\d+$/.test(q) && /^\d+$/.test(p.numero) && parseInt(q, 10) === parseInt(p.numero, 10);
    if (!casaNumero && !p.id.toLowerCase().startsWith(q)) return false;
  }
  return true;
}

function filtrarPedidos() {
  const lista = $('lista-pedidos');
  if (!consulta.pedidos) return;
  const f = lerFiltros();
  const filtrando = Object.values(f).some(Boolean);
  $('btn-limpar-filtros').hidden = !filtrando;
  lista.innerHTML = '';
  if (f.inicio && f.fim && f.inicio > f.fim) {
    mostrarStatusConsulta('pendente', 'A data “De” é depois da data “Até”. Corrija o período.');
    return;
  }
  const total = consulta.pedidos.length;
  if (!total) {
    mostrarStatusConsulta('vazio', 'Nenhum pedido salvo ainda. O primeiro aparece aqui quando você salvar.');
    return;
  }
  const achados = consulta.pedidos.filter(p => atendeFiltros(p, f));
  if (!achados.length) {
    mostrarStatusConsulta('vazio', 'Nenhum pedido com esses filtros.');
    return;
  }
  const soma = achados.filter(p => p.status !== AmipetPedidos.STATUS_CANCELADO).reduce((s, p) => s + p.total, 0);
  mostrarStatusConsulta('ok', `<strong>${plural(achados.length, 'pedido', 'pedidos')}</strong>${filtrando ? ' de ' + total : ''} · ativos somam <strong>${formatarReais(Math.round(soma * 100) / 100)}</strong>`);
  achados.forEach(p => lista.appendChild(cartaoPedido(p)));
}

function cartaoPedido(p) {
  const cancelado = p.status === AmipetPedidos.STATUS_CANCELADO;
  const card = document.createElement('article');
  card.className = 'pedido-card' + (cancelado ? ' cancelado' : '');
  const linhasItens = p.itens.map(i => `<tr>
      <td class="c-qtd">${escapeHtml(i.qtd)}</td>
      <td>${escapeHtml(i.descricao)}${i.variacao ? `<span class="meta"> · ${escapeHtml(i.variacao)}</span>` : ''}</td>
      <td data-rotulo="PLU">${escapeHtml(i.plu || '—')}</td>
      <td data-rotulo="Cód.">${escapeHtml(i.ean || '—')}</td>
      <td class="c-num">${formatarReais(i.preco)}${i.precoAlterado ? '<span class="meta" title="Diferente da tabela de preços no momento do salvamento"> (alterado)</span>' : ''}</td>
      <td class="c-num">${formatarReais(i.subtotal)}</td>
    </tr>`).join('');
  card.innerHTML = `
    <div class="pedido-topo">
      <strong class="pedido-num" title="ID ${escapeHtml(p.id)}">nº ${escapeHtml(p.numero || '—')}</strong>
      <span class="pedido-data">${escapeHtml(formatarDataIso(p.data) || 'sem data')}</span>
      ${cancelado ? '<span class="chip removido">Cancelado</span>' : ''}
      <strong class="pedido-total">${formatarReais(p.total)}</strong>
    </div>
    <div class="pedido-cliente"><strong>${escapeHtml(p.cliente || p.aba || '(sem nome)')}</strong>
      <span class="meta">CNPJ ${escapeHtml(formatarCnpj(p.cnpj) || 'não informado')} · ${plural(p.itens.length, 'item', 'itens')} · ID ${escapeHtml(idCurto(p.id))} · salvo em ${escapeHtml(formatarMomento(p.criadoEm))}` +
      `${p.versao > 1 ? ' · alterado em ' + escapeHtml(formatarMomento(p.atualizadoEm)) + '' : ''}` +
      `${cancelado && p.canceladoEm ? ' · cancelado em ' + escapeHtml(formatarMomento(p.canceladoEm)) : ''}</span></div>
    <div class="pedido-pe">
    <details class="pedido-itens">
      <summary>${p.itensOk ? 'Ver itens' : 'Itens ilegíveis na planilha'}</summary>
      ${p.itensOk ? `<table class="tabela-itens">
        <thead><tr><th class="c-qtd">Qtd</th><th>Produto</th><th>PLU</th><th>Código de barras</th><th class="c-num">Preço</th><th class="c-num">Subtotal</th></tr></thead>
        <tbody>${linhasItens}</tbody>
      </table>` : `<p class="meta">${escapeHtml(p.produtos)}</p>`}
    </details>
    ${cancelado ? '' : `<div class="item-acoes">
      <button type="button" class="btn-mini act-editar">Abrir</button>
      <button type="button" class="btn-mini btn-mini-perigo act-cancelar">Cancelar pedido</button>
    </div>`}
    </div>`;
  if (!cancelado) {
    card.querySelector('.act-editar').addEventListener('click', () => abrirPedidoSalvo(p));
    card.querySelector('.act-cancelar').addEventListener('click', () => cancelarPedidoSalvo(p));
  }
  return card;
}

async function cancelarPedidoSalvo(p) {
  const nome = 'nº ' + (p.numero || idCurto(p.id));
  if (!confirm(`Cancelar o pedido ${nome} de ${p.cliente || p.aba}?\n\nEle continua na lista como “Cancelado”, mas não poderá mais ser editado nem impresso.`)) return;
  mostrarStatusConsulta('vazio', 'Cancelando…');
  try {
    const r = await AmipetPedidos.cancelar(p.id, p.versao);
    if (estado.pedidoId === p.id) resetarFormulario();   // o pedido aberto na outra aba não pode mais ser editado
    await carregarConsulta();
    const msg = `Pedido ${escapeHtml(nome)} cancelado.` + (r.aviso ? ' ' + escapeHtml(r.aviso) : '');
    const box = $('consulta-status');
    box.innerHTML = msg + ' ' + box.innerHTML;
  } catch (e) {
    mostrarStatusConsulta('pendente', `<strong>O pedido não foi cancelado.</strong> ${escapeHtml(e.message || String(e))}` +
      (e.codigo === 'LOGIN' ? botaoEntrarHtml() : ''));
  }
}

async function atualizarAbaItensManual() {
  const bt = $('btn-itens-aba');
  bt.disabled = true;
  try {
    const n = await AmipetPedidos.atualizarAbaItens();
    alert(`Aba “Itens” refeita com ${plural(n, 'linha', 'linhas')}.`);
  } catch (e) {
    mostrarStatusConsulta('pendente', `<strong>A aba “Itens” não foi atualizada.</strong> ${escapeHtml(e.message || String(e))}` +
      (e.codigo === 'LOGIN' ? botaoEntrarHtml() : ''));
  } finally {
    bt.disabled = false;
  }
}

function limparFiltros() {
  ['f-inicio', 'f-fim', 'f-cliente', 'f-produto', 'f-numero', 'f-status'].forEach(id => { $(id).value = ''; });
  filtrarPedidos();
  $('f-cliente').focus();
}

function iniciarConsulta() {
  $('aba-novo').addEventListener('click', () => mostrarAba('novo'));
  $('aba-salvos').addEventListener('click', () => mostrarAba('salvos'));
  if ($('aba-cupom')) $('aba-cupom').addEventListener('click', () => mostrarAba('cupom'));
  // Setas do teclado trocam de aba.
  const abas = ['aba-novo', 'aba-salvos', 'aba-cupom'].map($).filter(Boolean);
  abas.forEach((aba, i) => aba.addEventListener('keydown', e => {
    const passo = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!passo) return;
    e.preventDefault();
    const outra = abas[(i + passo + abas.length) % abas.length];
    outra.click();
    outra.focus();
  }));
  $('btn-consultar').addEventListener('click', carregarConsulta);
  $('btn-limpar-filtros').addEventListener('click', limparFiltros);
  $('btn-itens-aba').addEventListener('click', atualizarAbaItensManual);
  let timer;
  ['f-inicio', 'f-fim', 'f-status'].forEach(id => $(id).addEventListener('change', filtrarPedidos));
  ['f-cliente', 'f-produto', 'f-numero'].forEach(id => $(id).addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(filtrarPedidos, 200);
  }));
  const link = $('link-planilha-pedidos');
  if (window.AmipetPedidos && AmipetPedidos.configurado()) {
    link.href = AmipetPedidos.linkPlanilha();
    link.hidden = false;
  }
  if (!window.AmipetPedidos || !AmipetPedidos.configurado()) $('btn-itens-aba').hidden = true;
}

document.addEventListener('DOMContentLoaded', iniciar);
