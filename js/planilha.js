/* =====================================================================
   GERADOR DE PEDIDOS AMIPET — LEITURA DA PLANILHA (no navegador)
   Mesmo leitor que existia no Code.gs do Apps Script, agora rodando no
   navegador. Recebe os bytes de um .xlsx e devolve { clientes, avisos }.
   Não altera, não envia e não guarda a planilha em lugar nenhum.
   ===================================================================== */

(function () {
'use strict';

/* ---------- Descompactação do .xlsx (zip) sem bibliotecas ----------
   O .xlsx é um zip de arquivos XML. Os navegadores atuais já sabem
   descompactar (DecompressionStream), então basta localizar cada arquivo. */
async function abrirZip(buffer) {
  const bytes = new Uint8Array(buffer);
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length < 22 || dv.getUint32(0, true) !== 0x04034b50) throw new Error('O arquivo não é um .xlsx válido.');

  // Fim do diretório central: assinatura 0x06054b50 nos últimos 64 KB.
  let fim = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
    if (dv.getUint32(i, true) === 0x06054b50) { fim = i; break; }
  }
  if (fim < 0) throw new Error('Arquivo .xlsx corrompido (diretório do zip não encontrado).');

  const total = dv.getUint16(fim + 10, true);
  let p = dv.getUint32(fim + 16, true);
  const entradas = {};
  const utf8 = new TextDecoder('utf-8');
  for (let n = 0; n < total; n++) {
    if (dv.getUint32(p, true) !== 0x02014b50) throw new Error('Arquivo .xlsx corrompido (entrada do zip inválida).');
    const metodo = dv.getUint16(p + 10, true);
    const tamCompactado = dv.getUint32(p + 20, true);
    const tamNome = dv.getUint16(p + 28, true);
    const tamExtra = dv.getUint16(p + 30, true);
    const tamComent = dv.getUint16(p + 32, true);
    const offsetLocal = dv.getUint32(p + 42, true);
    const nome = utf8.decode(bytes.subarray(p + 46, p + 46 + tamNome)).replace(/^\//, '');
    entradas[nome] = { metodo, tamCompactado, offsetLocal };
    p += 46 + tamNome + tamExtra + tamComent;
  }

  async function ler(nome) {
    const e = entradas[nome];
    if (!e) return null;
    const o = e.offsetLocal;
    const inicio = o + 30 + dv.getUint16(o + 26, true) + dv.getUint16(o + 28, true);
    const dados = bytes.subarray(inicio, inicio + e.tamCompactado);
    if (e.metodo === 0) return utf8.decode(dados);
    if (e.metodo !== 8) throw new Error('Compactação não suportada no .xlsx (método ' + e.metodo + ').');
    const fluxo = new Blob([dados]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return await new Response(fluxo).text();
  }
  return { nomes: Object.keys(entradas), ler };
}

/* Lê um .xlsx (ArrayBuffer) sem convertê-lo. Devolve [{nome, oculta, linhas}]. */
async function lerXlsx(buffer) {
  const zip = await abrirZip(buffer);
  const partes = {};
  for (const nome of zip.nomes) {
    if (/\.(xml|rels)$/i.test(nome)) partes[nome] = await zip.ler(nome);
  }
  return interpretarXlsx(caminho => (caminho in partes ? partes[caminho] : null));
}

/* Lê o .xlsx e já monta a base de clientes e produtos. */
async function lerPlanilha(buffer) {
  return montarBase(await lerXlsx(buffer));
}

/* =====================================================================
   A partir daqui o código é o mesmo do Code.gs (sem mudanças de regra).
   ===================================================================== */

/* Parte independente do Apps Script (testável fora dele). */
function interpretarXlsx(lerParte) {
  const workbook = lerParte('xl/workbook.xml');
  if (!workbook) throw new Error('Arquivo .xlsx sem xl/workbook.xml.');

  const rels = {};
  const relsXml = lerParte('xl/_rels/workbook.xml.rels') || '';
  (relsXml.match(/<(?:\w+:)?Relationship\b[^>]*>/g) || []).forEach(function (tag) {
    rels[atributoXml_(tag, 'Id')] = atributoXml_(tag, 'Target');
  });

  const compartilhadas = [];
  const ssXml = lerParte('xl/sharedStrings.xml');
  if (ssXml) {
    const reSi = /<(?:\w+:)?si\b[^>]*>([\s\S]*?)<\/(?:\w+:)?si>|<(?:\w+:)?si\b[^>]*\/>/g;
    let m;
    while ((m = reSi.exec(ssXml)) !== null) compartilhadas.push(textoRico_(m[1] || ''));
  }

  const abas = [];
  (workbook.match(/<(?:\w+:)?sheet\b[^>]*>/g) || []).forEach(function (tag) {
    const nome = atributoXml_(tag, 'name');
    const rid = atributoXml_(tag, 'r:id') || atributoXml_(tag, 'id');
    let alvo = rels[rid] || '';
    alvo = alvo.charAt(0) === '/' ? alvo.slice(1) : 'xl/' + alvo.replace(/^\.\//, '');
    const xml = lerParte(alvo);
    abas.push({
      nome: nome,
      oculta: /hidden/i.test(atributoXml_(tag, 'state') || ''),
      linhas: xml ? lerFolhaXml_(xml, compartilhadas) : []
    });
  });
  return abas;
}

function lerFolhaXml_(xml, compartilhadas) {
  const linhas = [];
  const reRow = /<(?:\w+:)?row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?row>)/g;
  const reCel = /<(?:\w+:)?c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?c>)/g;
  let mr, proximaLinha = 0;
  while ((mr = reRow.exec(xml)) !== null) {
    const r = parseInt(atributoXml_(mr[1], 'r'), 10);
    const idxLinha = isNaN(r) ? proximaLinha : r - 1;
    proximaLinha = idxLinha + 1;
    const linha = [];
    let mc, proximaCol = 0;
    const corpo = mr[2] || '';
    reCel.lastIndex = 0;
    while ((mc = reCel.exec(corpo)) !== null) {
      const ref = atributoXml_(mc[1], 'r');
      const col = ref ? indiceColuna_(ref) : proximaCol;
      proximaCol = col + 1;
      const t = atributoXml_(mc[1], 't') || 'n';
      const inner = mc[2] || '';
      const vMatch = inner.match(/<(?:\w+:)?v\b[^>]*>([\s\S]*?)<\/(?:\w+:)?v>/);
      const v = vMatch ? decodificarXml_(vMatch[1]) : '';
      let valor;
      if (t === 's') valor = compartilhadas[parseInt(v, 10)] || '';
      else if (t === 'inlineStr') valor = textoRico_(inner);
      else if (t === 'str' || t === 'e') valor = v;
      else if (t === 'b') valor = v === '1' ? 'VERDADEIRO' : 'FALSO';
      else valor = v === '' ? '' : (isNaN(Number(v)) ? v : Number(v));
      linha[col] = valor;
    }
    for (let i = 0; i < linha.length; i++) if (linha[i] === undefined) linha[i] = '';
    linhas[idxLinha] = linha;
  }
  for (let i = 0; i < linhas.length; i++) if (!linhas[i]) linhas[i] = [];
  return linhas;
}

function textoRico_(xml) {
  const semFonetica = xml.replace(/<(?:\w+:)?rPh\b[\s\S]*?<\/(?:\w+:)?rPh>/g, '');
  const partes = semFonetica.match(/<(?:\w+:)?t\b[^>]*>[\s\S]*?<\/(?:\w+:)?t>/g) || [];
  return partes.map(function (p) {
    return decodificarXml_(p.replace(/^<[^>]*>/, '').replace(/<\/[^>]*>$/, ''));
  }).join('');
}

function atributoXml_(tag, nome) {
  const re = new RegExp('(?:^|\\s)' + nome.replace(':', '\\:') + '="([^"]*)"');
  const m = tag.match(re);
  return m ? decodificarXml_(m[1]) : '';
}

function decodificarXml_(s) {
  return String(s)
    .replace(/&#x([0-9a-f]+);/gi, function (_, h) { return String.fromCodePoint(parseInt(h, 16)); })
    .replace(/&#(\d+);/g, function (_, d) { return String.fromCodePoint(parseInt(d, 10)); })
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

function indiceColuna_(ref) {
  const letras = String(ref).replace(/[^A-Z]/gi, '').toUpperCase();
  let n = 0;
  for (let i = 0; i < letras.length; i++) n = n * 26 + (letras.charCodeAt(i) - 64);
  return n - 1;
}

/* ======================= INTERPRETAÇÃO DAS ABAS ======================= */

function normalizar_(s) {
  return String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/\s+/g, ' ').trim();
}

function textoCelula_(v) {
  if (v === null || v === undefined) return '';
  if (typeof v === 'number') return Number.isInteger(v) ? v.toFixed(0) : String(v);
  if (v instanceof Date) return v.toISOString();
  return String(v).trim();
}

function cnpjValido(digitos) {
  if (!/^\d{14}$/.test(digitos) || /^(\d)\1{13}$/.test(digitos)) return false;
  const calc = function (base) {
    const pesos = base.length === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    let soma = 0;
    for (let i = 0; i < pesos.length; i++) soma += Number(base[i]) * pesos[i];
    const r = soma % 11;
    return r < 2 ? 0 : 11 - r;
  };
  const d1 = calc(digitos.slice(0, 12));
  const d2 = calc(digitos.slice(0, 12) + d1);
  return digitos.slice(12) === String(d1) + String(d2);
}

function eanValido(digitos) {
  if (!/^(\d{8}|\d{13})$/.test(digitos)) return false;
  const a = digitos.split('').map(Number);
  const dv = a.pop();
  let soma = 0;
  a.reverse().forEach(function (x, i) { soma += x * (i % 2 === 0 ? 3 : 1); });
  return (10 - (soma % 10)) % 10 === dv;
}

function lerPreco_(v) {
  if (typeof v === 'number') return v > 0 ? Math.round(v * 100) / 100 : null;
  let s = String(v == null ? '' : v).replace(/[^\d,.\-]/g, '');
  if (!/\d/.test(s)) return null;
  if (s.indexOf(',') > -1) s = s.replace(/\./g, '').replace(',', '.');
  else if ((s.match(/\./g) || []).length > 1) s = s.replace(/\.(?=.*\.)/g, '');
  const n = parseFloat(s);
  return isNaN(n) || n <= 0 ? null : Math.round(n * 100) / 100;
}

/* Devolve os 14 dígitos do CNPJ contido em um texto, ou '' se não houver um CNPJ válido.
   Só os dígitos importam: pontos, barras, traços e espaços são ignorados.
   Célula numérica do Excel perde o zero à esquerda (ex.: 0123... vira 123...),
   então 12 ou 13 dígitos são completados com zeros quando o resultado é válido. */
function extrairCnpj_(texto) {
  const s = String(texto == null ? '' : texto);
  const blocos = s.match(/\d[\d.\/\-\s]*\d/g) || [];
  for (let i = 0; i < blocos.length; i++) {
    const d = blocos[i].replace(/\D/g, '');
    if (d.length === 14 && cnpjValido(d)) return d;
    if ((d.length === 12 || d.length === 13) && cnpjValido(d.padStart(14, '0'))) return d.padStart(14, '0');
  }
  return '';
}

/* Procura um rótulo e devolve o valor ao lado (mesma célula, abaixo ou à direita). */
function procurarRotulo_(linhas, reRotulo, aceitar) {
  for (let r = 0; r < Math.min(linhas.length, 40); r++) {
    const linha = linhas[r] || [];
    for (let c = 0; c < linha.length; c++) {
      const bruto = textoCelula_(linha[c]);
      const m = normalizar_(bruto).match(reRotulo);
      if (!m) continue;
      const resto = bruto.replace(/^[^:]*?(cnpj|empresa|cliente|social)\s*:?\s*/i, '').trim();
      if (resto && aceitar(resto)) return { valor: resto, celula: ref_(r, c) };
      // "Rótulo:" costuma ter o valor à direita; rótulo sem dois-pontos, abaixo.
      const vizinhos = /:\s*$/.test(bruto)
        ? [[r, c + 1], [r, c + 2], [r + 1, c], [r + 2, c]]
        : [[r + 1, c], [r + 2, c], [r, c + 1], [r, c + 2]];
      for (let i = 0; i < vizinhos.length; i++) {
        const lr = linhas[vizinhos[i][0]] || [];
        const val = textoCelula_(lr[vizinhos[i][1]]);
        if (val && aceitar(val)) return { valor: val, celula: ref_(vizinhos[i][0], vizinhos[i][1]) };
      }
    }
  }
  return null;
}

function ref_(r, c) {
  let s = '', n = c + 1;
  while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); }
  return s + (r + 1);
}

/* Localiza o CNPJ do cliente na parte de cima da aba (acima do cabeçalho de produtos).
   1) Procura um rótulo "CNPJ" em qualquer grafia (CNPJ, C.N.P.J., CNPJ/CPF, CPF/CNPJ,
      "CNPJ do cliente"...) e lê o valor na mesma célula, à direita (até 6 colunas,
      por causa de células mescladas) ou abaixo.
   2) Sem rótulo, aceita qualquer célula acima do cabeçalho cujos dígitos formem
      um CNPJ válido.
   Devolve { valor, cnpj, celula } — cnpj vazio quando há rótulo mas o número é inválido. */
function localizarCnpj_(linhas, limite) {
  const fim = Math.min(linhas.length, Math.max(limite, 1), 40);
  const reRotulo = /\bc\.?\s?n\.?\s?p\.?\s?j\b/;
  let invalido = null;
  for (let r = 0; r < fim; r++) {
    const linha = linhas[r] || [];
    for (let c = 0; c < linha.length; c++) {
      const bruto = textoCelula_(linha[c]);
      if (!bruto || !reRotulo.test(normalizar_(bruto))) continue;
      const proprio = extrairCnpj_(bruto);
      if (proprio) return { valor: bruto, cnpj: proprio, celula: ref_(r, c) };
      const vizinhos = [];
      for (let k = 1; k <= 6; k++) vizinhos.push([r, c + k]);
      vizinhos.push([r + 1, c], [r + 2, c], [r + 1, c + 1]);
      for (let i = 0; i < vizinhos.length; i++) {
        const lr = linhas[vizinhos[i][0]] || [];
        const val = textoCelula_(lr[vizinhos[i][1]]);
        if (!val) continue;
        const d = extrairCnpj_(val);
        if (d) return { valor: val, cnpj: d, celula: ref_(vizinhos[i][0], vizinhos[i][1]) };
        if (!invalido && val.replace(/\D/g, '').length >= 11)
          invalido = { valor: val, cnpj: '', celula: ref_(vizinhos[i][0], vizinhos[i][1]) };
      }
    }
  }
  for (let r = 0; r < fim; r++) {
    const linha = linhas[r] || [];
    for (let c = 0; c < linha.length; c++) {
      const bruto = textoCelula_(linha[c]);
      const d = bruto ? extrairCnpj_(bruto) : '';
      if (d) return { valor: bruto, cnpj: d, celula: ref_(r, c) };
    }
  }
  return invalido;
}

function localizarCabecalho_(linhas) {
  for (let r = 0; r < Math.min(linhas.length, 40); r++) {
    const linha = linhas[r] || [];
    const mapa = { descricao: -1, plu: -1, ean: -1, preco: -1 };
    const precos = [];
    for (let c = 0; c < linha.length; c++) {
      const t = normalizar_(textoCelula_(linha[c]));
      if (!t || t.length > 40) continue;
      if (/barra|\bean\b|gtin/.test(t)) { if (mapa.ean < 0) mapa.ean = c; }
      else if (/descri/.test(t)) { if (mapa.descricao < 0) mapa.descricao = c; }
      else if (/\bplu\b|^cod(igo|\.)?\s*(do\s+)?(produto|interno|item|prod\.?)?$/.test(t)) { if (mapa.plu < 0) mapa.plu = c; }
      else if (/preco|valor|venda/.test(t) && !/total|custo/.test(t)) precos.push({ c: c, t: t });
    }
    if (mapa.descricao < 0) continue;
    let problemaPreco = null;
    if (precos.length === 1) mapa.preco = precos[0].c;
    else if (precos.length > 1) {
      const venda = precos.filter(function (p) { return /venda|unit/.test(p.t); });
      if (venda.length === 1) mapa.preco = venda[0].c;
      else problemaPreco = 'Há mais de uma coluna que parece ser de preço (' + precos.map(function (p) { return ref_(r, p.c); }).join(', ') + ').';
    }
    if (mapa.preco < 0 && mapa.plu < 0 && mapa.ean < 0) continue;
    return { linha: r, mapa: mapa, problemaPreco: problemaPreco };
  }
  return null;
}

/**
 * Transforma as abas lidas em clientes. Nenhuma correspondência é inventada:
 * tudo o que não puder ser lido com segurança vira "problema" para conferência.
 */
function montarBase(abas) {
  const clientes = [];
  const avisos = [];

  abas.forEach(function (aba, indice) {
    const linhas = aba.linhas || [];
    const nomeInfo = procurarRotulo_(linhas, /^(nome da empresa|nome do cliente|razao social|cliente|empresa)\b/, function (v) {
      const t = normalizar_(v);
      return !/^(nome da empresa|nome do cliente|razao social|cliente|empresa)\s*:?$/.test(t) &&
        !/^cnpj\b/.test(t) && !/^\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}$/.test(t);
    });
    const cab = localizarCabecalho_(linhas);
    const cnpjInfo = localizarCnpj_(linhas, cab ? cab.linha : Math.min(linhas.length, 40));

    if (!nomeInfo && !cnpjInfo && !cab) {
      avisos.push('Aba "' + aba.nome + '" ignorada: não tem identificação de cliente nem tabela de produtos' +
        (linhas.some(function (l) { return l && l.some(function (c) { return textoCelula_(c); }); }) ? '.' : ' (está vazia).'));
      return;
    }

    const problemas = [];
    const nome = nomeInfo ? nomeInfo.valor : '';
    const cnpjTexto = cnpjInfo ? cnpjInfo.valor : '';
    const cnpj = cnpjInfo ? cnpjInfo.cnpj : '';
    if (!nome) problemas.push('Nome do cliente não encontrado na aba.');
    if (!cnpjInfo) problemas.push('CNPJ não encontrado na aba.');
    else if (!cnpj) problemas.push('CNPJ da aba é inválido (' + cnpjTexto + ', célula ' + cnpjInfo.celula + ').');
    if (aba.oculta) problemas.push('A aba está oculta na planilha.');

    const produtos = [];
    if (!cab) {
      problemas.push('Cabeçalho da tabela de produtos não encontrado (esperado: Descrição, Código PLU, Código de Barras, Preço).');
    } else {
      const m = cab.mapa;
      if (m.preco < 0) problemas.push(cab.problemaPreco || 'Coluna de preço não encontrada no cabeçalho.');
      if (m.plu < 0) problemas.push('Coluna de código PLU não encontrada.');
      if (m.ean < 0) problemas.push('Coluna de código de barras não encontrada.');
      for (let r = cab.linha + 1; r < linhas.length; r++) {
        const l = linhas[r] || [];
        const descricao = textoCelula_(l[m.descricao]);
        if (!descricao) continue;
        if (/^total\b/i.test(normalizar_(descricao))) continue;
        const plu = m.plu >= 0 ? textoCelula_(l[m.plu]) : '';
        const eanBruto = m.ean >= 0 ? textoCelula_(l[m.ean]) : '';
        const eanDigitos = /^[\d\s.\-]+$/.test(eanBruto) ? eanBruto.replace(/\D/g, '') : '';
        const precoBruto = m.preco >= 0 ? l[m.preco] : '';
        const preco = m.preco >= 0 ? lerPreco_(precoBruto) : null;
        produtos.push({
          id: indice + ':' + (r + 1),
          linha: r + 1,
          plu: plu,
          eanOriginal: eanBruto,
          ean: eanValido(eanDigitos) ? eanDigitos : '',
          eanProblema: !eanBruto ? 'Código de barras não cadastrado' : (eanValido(eanDigitos) ? '' : 'Código de barras inválido (' + eanBruto + ')'),
          descricao: descricao,
          preco: preco,
          precoTexto: textoCelula_(precoBruto)
        });
      }
      if (!produtos.length) problemas.push('Nenhum produto encontrado abaixo do cabeçalho.');
    }

    clientes.push({
      id: String(indice),
      aba: aba.nome,
      nome: nome,
      nomeCelula: nomeInfo ? nomeInfo.celula : '',
      cnpj: cnpj,
      cnpjTexto: cnpjTexto,
      cnpjCelula: cnpjInfo ? cnpjInfo.celula : '',
      cabecalhoLinha: cab ? cab.linha + 1 : null,
      problemas: problemas,
      produtos: produtos
    });
  });

  // Duplicidades entre abas
  clientes.forEach(function (c) {
    clientes.forEach(function (o) {
      if (o === c) return;
      if (c.cnpj && c.cnpj === o.cnpj) c.problemas.push('CNPJ repetido na aba "' + o.aba + '".');
      if (c.nome && normalizar_(c.nome) === normalizar_(o.nome)) c.problemas.push('Nome de cliente repetido na aba "' + o.aba + '".');
    });
  });

  return { clientes: clientes, avisos: avisos };
}

/* Única coisa exposta para o resto do site. */
window.AmipetPlanilha = { lerPlanilha: lerPlanilha };
})();
