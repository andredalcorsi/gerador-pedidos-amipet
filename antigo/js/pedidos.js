/* =====================================================================
   GERADOR DE PEDIDOS AMIPET — PEDIDOS SALVOS (PLANILHA GOOGLE)
   Grava e lê os pedidos numa planilha Google SEPARADA da tabela de preços
   (ID em js/config.js → planilhaPedidosId). Usa o mesmo login Google do
   site; não há chave secreta no navegador. Quem pode ler ou gravar é quem
   tem acesso à planilha no Google Drive.

   Estrutura da planilha:
   - Aba "Pedidos": UMA LINHA POR PEDIDO. É a fonte oficial.
     O ID (coluna A) é gerado uma vez e nunca muda.
   - Aba "Itens": UMA LINHA POR PRODUTO, gerada automaticamente a partir
     da aba "Pedidos" a cada gravação. Serve só para leitura e análise;
     se for alterada à mão, a próxima gravação a refaz.

   Proteções contra gravar no pedido errado:
   - A linha é sempre localizada pelo ID no momento da gravação (nunca por
     uma posição guardada antes).
   - Cada pedido tem um número de versão. Se a versão na planilha mudou
     desde que o pedido foi aberto, a gravação é recusada.
   - Só a linha do pedido é gravada (intervalo A{n}:O{n}).

   Nº do pedido: sequencial de 6 dígitos (000001 a 999999), definido na
   1ª gravação e nunca mais alterado. Se duas pessoas salvarem pedidos novos
   no mesmo instante e os dois pegarem o mesmo número, quem ficou na linha
   de baixo recebe o próximo número livre logo em seguida (antes de liberar
   a impressão), então não ficam números repetidos.
   Expõe window.AmipetPedidos.
   ===================================================================== */
(function () {
  'use strict';

  const CFG = window.AMIPET_CONFIG || {};
  const API = 'https://sheets.googleapis.com/v4/spreadsheets/';
  const ABA_PEDIDOS = 'Pedidos';
  const ABA_ITENS = 'Itens';
  const COLUNAS_PEDIDOS = ['ID', 'Nº do pedido', 'Data do pedido', 'Status', 'Cliente', 'CNPJ', 'Aba do cliente',
    'Qtd. de itens', 'Total (R$)', 'Produtos', 'Itens (JSON — não editar)', 'Versão', 'Criado em', 'Atualizado em', 'Cancelado em'];
  const COLUNAS_ITENS = ['ID do pedido', 'Nº do pedido', 'Data do pedido', 'Status', 'Cliente', 'CNPJ', 'Qtd', 'PLU',
    'Código de barras', 'Descrição', 'Variação', 'Preço unit. (R$)', 'Preço da tabela (R$)', 'Preço alterado?', 'Subtotal (R$)'];
  const ULTIMA_COL = 'O';   // 15 colunas nas duas abas
  const STATUS_ATIVO = 'Ativo';
  const STATUS_CANCELADO = 'Cancelado';

  const NUMERO_MAX = 999999;
  const formatarNumero = n => String(n).padStart(6, '0');

  let estruturaOk = false;

  function erro(codigo, mensagem) {
    const e = new Error(mensagem);
    e.codigo = codigo;
    return e;
  }

  function configurado() { return !!CFG.planilhaPedidosId; }

  function exigirAcesso() {
    if (!configurado()) throw erro('CONFIG', 'A planilha de pedidos ainda não foi configurada (planilhaPedidosId vazio em js/config.js).');
    const fonte = window.AmipetFonte;
    if (!fonte || !fonte.logado()) throw erro('LOGIN', 'Entre com a sua conta Google para salvar e consultar pedidos.');
    if (!fonte.podeGravarPlanilhas()) throw erro('LOGIN', 'Falta a permissão para gravar na planilha de pedidos. Clique em “Entrar com Google” e aceite a nova permissão.');
    return fonte.token();
  }

  async function chamar(caminho, opcoes) {
    const token = exigirAcesso();
    const op = opcoes || {};
    const resp = await fetch(API + encodeURIComponent(CFG.planilhaPedidosId) + caminho, {
      method: op.metodo || 'GET',
      headers: Object.assign({ Authorization: 'Bearer ' + token }, op.corpo ? { 'Content-Type': 'application/json' } : {}),
      body: op.corpo ? JSON.stringify(op.corpo) : undefined
    });
    if (resp.status === 401) {
      window.AmipetFonte.esquecerAcesso();
      throw erro('LOGIN', 'O acesso ao Google expirou. Entre de novo.');
    }
    if (resp.status === 403 || resp.status === 404) {
      let detalhe = '';
      try { detalhe = JSON.stringify(await resp.json()); } catch (e) { /* sem corpo */ }
      if (/SERVICE_DISABLED|has not been used|is disabled/i.test(detalhe)) {
        throw erro('API', 'A Google Sheets API não está ativada no projeto do Google Cloud usado pelo login. Ative-a no Console do Google Cloud (veja o README).');
      }
      if (/ACCESS_TOKEN_SCOPE_INSUFFICIENT|insufficient.*scope/i.test(detalhe)) {
        window.AmipetFonte.esquecerAcesso();
        throw erro('LOGIN', 'Falta a permissão para gravar na planilha de pedidos. Clique em “Entrar com Google” e aceite a nova permissão.');
      }
      throw erro('ACESSO', 'A conta Google usada não tem acesso de edição à planilha de pedidos. Peça para compartilharem a planilha com você como Editor.');
    }
    if (resp.status === 429) throw erro('LIMITE', 'O Google limitou temporariamente as requisições. Aguarde um minuto e tente de novo.');
    if (!resp.ok) throw erro('SHEETS', 'O Google Sheets respondeu com erro ' + resp.status + '.');
    return resp.json();
  }

  const faixa = (aba, intervalo) => encodeURIComponent("'" + aba + "'!" + intervalo);

  async function lerValores(aba, intervalo) {
    const r = await chamar('/values/' + faixa(aba, intervalo) + '?valueRenderOption=UNFORMATTED_VALUE&majorDimension=ROWS');
    return r.values || [];
  }

  async function gravarValores(aba, intervalo, linhas) {
    return chamar('/values/' + faixa(aba, intervalo) + '?valueInputOption=RAW', {
      metodo: 'PUT', corpo: { range: "'" + aba + "'!" + intervalo, majorDimension: 'ROWS', values: linhas }
    });
  }

  /* Cria as abas "Pedidos" e "Itens" (com cabeçalho) se ainda não existirem. */
  async function garantirEstrutura() {
    if (estruturaOk) return;
    const meta = await chamar('?fields=sheets.properties(sheetId,title)');
    const titulos = (meta.sheets || []).map(s => s.properties.title);
    const faltam = [ABA_PEDIDOS, ABA_ITENS].filter(t => !titulos.includes(t));
    if (faltam.length) {
      await chamar(':batchUpdate', {
        metodo: 'POST',
        corpo: { requests: faltam.map(t => ({ addSheet: { properties: { title: t, gridProperties: { frozenRowCount: 1 } } } })) }
      });
    }
    // Aviso (não bloqueio) para quem abrir a planilha e tentar editar à mão.
    // Gravações feitas pelo site não são afetadas.
    const meta2 = await chamar('?fields=sheets(properties(sheetId,title),protectedRanges(protectedRangeId))');
    const semAviso = (meta2.sheets || []).filter(sh => [ABA_PEDIDOS, ABA_ITENS].includes(sh.properties.title) && !(sh.protectedRanges || []).length);
    if (semAviso.length) {
      await chamar(':batchUpdate', {
        metodo: 'POST',
        corpo: { requests: semAviso.map(sh => ({ addProtectedRange: { protectedRange: {
          range: { sheetId: sh.properties.sheetId },
          description: sh.properties.title === ABA_ITENS
            ? 'Gerada automaticamente pelo Gerador de Pedidos a partir da aba Pedidos. Não edite.'
            : 'Pedidos gravados pelo Gerador de Pedidos. Não edite à mão: use o site.',
          warningOnly: true
        } } })) }
      });
    }
    const cabP = await lerValores(ABA_PEDIDOS, 'A1:' + ULTIMA_COL + '1');
    if (!cabP.length || cabP[0][0] !== COLUNAS_PEDIDOS[0]) {
      if (cabP.length && cabP[0].some(v => v !== '' && v !== null)) {
        throw erro('ESTRUTURA', 'A aba "Pedidos" da planilha de pedidos tem um cabeçalho diferente do esperado. Nada foi gravado.');
      }
      await gravarValores(ABA_PEDIDOS, 'A1:' + ULTIMA_COL + '1', [COLUNAS_PEDIDOS]);
    }
    const cabI = await lerValores(ABA_ITENS, 'A1:' + ULTIMA_COL + '1');
    if (!cabI.length || cabI[0][0] !== COLUNAS_ITENS[0]) await gravarValores(ABA_ITENS, 'A1:' + ULTIMA_COL + '1', [COLUNAS_ITENS]);
    estruturaOk = true;
  }

  /* ---------- Conversão linha ↔ pedido ---------- */
  const agora = () => {
    const d = new Date();
    const p = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
  };
  const txt = v => (v === null || v === undefined ? '' : String(v));
  const num = v => (typeof v === 'number' ? v : parseFloat(String(v || '').replace(',', '.')) || 0);

  function linhaParaPedido(l, numeroLinha) {
    let itens = [];
    let itensOk = true;
    try { itens = JSON.parse(txt(l[10]) || '[]'); if (!Array.isArray(itens)) throw new Error(); } catch (e) { itens = []; itensOk = false; }
    return {
      linha: numeroLinha,
      id: txt(l[0]).trim(),
      numero: txt(l[1]).trim(),
      data: txt(l[2]).trim(),
      status: txt(l[3]).trim() || STATUS_ATIVO,
      cliente: txt(l[4]),
      cnpj: txt(l[5]).replace(/\D/g, ''),
      aba: txt(l[6]),
      qtdItens: num(l[7]),
      total: num(l[8]),
      produtos: txt(l[9]),
      itens: itens,
      itensOk: itensOk,
      versao: num(l[11]) || 1,
      criadoEm: txt(l[12]),
      atualizadoEm: txt(l[13]),
      canceladoEm: txt(l[14])
    };
  }

  function resumoProdutos(itens) {
    return itens.map(i => `${i.qtd}x ${i.descricao}${i.variacao ? ' (' + i.variacao + ')' : ''}`).join(' · ');
  }

  function pedidoParaLinha(p) {
    return [p.id, p.numero || '', p.data || '', p.status, p.cliente || '', p.cnpj || '', p.aba || '',
      p.itens.length, p.total, resumoProdutos(p.itens), JSON.stringify(p.itens), p.versao,
      p.criadoEm || '', p.atualizadoEm || '', p.canceladoEm || ''];
  }

  async function lerTodos() {
    const linhas = await lerValores(ABA_PEDIDOS, 'A2:' + ULTIMA_COL);
    return linhas.map((l, i) => linhaParaPedido(l, i + 2)).filter(p => p.id);
  }

  /* Localiza o pedido pelo ID AGORA (não usa posição guardada). */
  async function localizar(id) {
    const ids = await lerValores(ABA_PEDIDOS, 'A2:A');
    const achados = [];
    ids.forEach((l, i) => { if (txt(l[0]).trim() === id) achados.push(i + 2); });
    if (achados.length > 1) throw erro('DUPLICADO', `O ID ${id} aparece ${achados.length} vezes na aba "Pedidos". Corrija a planilha antes de gravar; nada foi alterado.`);
    if (!achados.length) return null;
    const linha = achados[0];
    const valores = await lerValores(ABA_PEDIDOS, `A${linha}:${ULTIMA_COL}${linha}`);
    const p = linhaParaPedido(valores[0] || [], linha);
    if (p.id !== id) throw erro('MUDOU', 'A planilha de pedidos mudou durante a gravação. Nada foi alterado; tente de novo.');
    return p;
  }

  async function gravarLinha(p) {
    // Confere mais uma vez, imediatamente antes de gravar, que a linha ainda é deste pedido.
    const conf = await lerValores(ABA_PEDIDOS, `A${p.linha}:A${p.linha}`);
    if (!conf.length || txt(conf[0][0]).trim() !== p.id) throw erro('MUDOU', 'A planilha de pedidos foi reorganizada durante a gravação. Nada foi alterado; tente de novo.');
    await gravarValores(ABA_PEDIDOS, `A${p.linha}:${ULTIMA_COL}${p.linha}`, [pedidoParaLinha(p)]);
  }

  /* Refaz a aba "Itens" a partir da aba "Pedidos". Falha aqui não afeta os pedidos. */
  async function atualizarAbaItens() {
    await garantirEstrutura();
    const pedidos = await lerTodos();
    const linhas = [];
    pedidos.forEach(p => p.itens.forEach(i => {
      linhas.push([p.id, p.numero, p.data, p.status, p.cliente, p.cnpj, i.qtd, i.plu || '', i.ean || '', i.descricao || '',
        i.variacao || '', i.preco, i.precoTabela === null || i.precoTabela === undefined ? '' : i.precoTabela,
        i.precoAlterado ? 'Sim' : 'Não', i.subtotal]);
    }));
    await chamar('/values/' + faixa(ABA_ITENS, 'A2:' + ULTIMA_COL) + ':clear', { metodo: 'POST', corpo: {} });
    if (linhas.length) await gravarValores(ABA_ITENS, `A2:${ULTIMA_COL}${linhas.length + 1}`, linhas);
    return linhas.length;
  }

  async function atualizarItensSemFalhar() {
    try { await atualizarAbaItens(); return ''; } catch (e) {
      return 'O pedido foi salvo, mas a aba "Itens" não foi atualizada (' + e.message + '). Ela será refeita na próxima gravação ou pelo botão “Atualizar aba Itens”.';
    }
  }

  /* Maior nº sequencial já usado (ignora valores que não são números). */
  function maiorNumero(linhas) {
    return linhas.reduce((m, l) => {
      const v = txt(l[1]).trim();
      return /^\d{1,6}$/.test(v) ? Math.max(m, parseInt(v, 10)) : m;
    }, 0);
  }

  function proximoNumero(linhas) {
    const n = maiorNumero(linhas) + 1;
    if (n > NUMERO_MAX) throw erro('LIMITE_NUMERO', 'A numeração de pedidos chegou a 999999. Nada foi gravado; é preciso decidir como continuar a numeração.');
    return formatarNumero(n);
  }

  /* Depois de incluir um pedido novo: se outro pedido com o mesmo nº ficou numa
     linha acima (gravado no mesmo instante), este pega o próximo nº livre. */
  async function resolverNumeroRepetido(p) {
    for (let tentativa = 0; tentativa < 5; tentativa++) {
      const linhas = await lerValores(ABA_PEDIDOS, 'A2:B');
      const minha = linhas.findIndex(l => txt(l[0]).trim() === p.id);
      if (minha < 0) throw erro('SUMIU', 'O pedido foi gravado, mas não foi encontrado logo depois na planilha. Atualize a lista de pedidos salvos antes de continuar.');
      const repetidoAcima = linhas.some((l, i) => i < minha && txt(l[0]).trim() !== p.id && txt(l[1]).trim() === p.numero);
      if (!repetidoAcima) return p;
      p.numero = proximoNumero(linhas);
      p.linha = minha + 2;
      await gravarLinha(p);
    }
    throw erro('NUMERO', 'Não foi possível garantir um nº de pedido único (muitas gravações ao mesmo tempo). Confira a aba "Pedidos" antes de imprimir.');
  }

  /* Salva um pedido.
     dados: { id, data, cliente, cnpj, aba, itens, total }  (o nº é definido aqui)
     versaoEsperada: versão aberta para edição (null para pedido novo).
     O ID vem pronto do app (gerado uma vez por pedido): se a primeira
     tentativa gravou mas a resposta se perdeu, repetir não duplica. */
  async function salvar(dados, versaoEsperada) {
    if (!dados.id) throw erro('ID', 'Pedido sem identificador. Nada foi gravado.');
    await garantirEstrutura();
    const existente = await localizar(dados.id);
    const momento = agora();
    let pedido;
    if (existente) {
      if (existente.status === STATUS_CANCELADO) throw erro('CANCELADO', 'Este pedido está cancelado e não pode mais ser alterado.');
      const esperada = versaoEsperada === null || versaoEsperada === undefined ? null : versaoEsperada;
      // Pedido novo cuja 1ª gravação já tinha chegado à planilha: aceita como a mesma gravação.
      const repeticao = esperada === null && existente.versao === 1;
      if (!repeticao && existente.versao !== esperada) {
        throw erro('VERSAO', `Este pedido foi alterado por outra pessoa ou em outra aba (versão ${existente.versao} na planilha, você abriu a versão ${esperada || 'nova'}). ` +
          'Nada foi gravado. Abra o pedido de novo pela aba “Pedidos salvos” para ver a versão atual.');
      }
      pedido = Object.assign({}, existente, dados, {
        numero: existente.numero,   // o nº do pedido nunca muda
        status: STATUS_ATIVO,
        versao: repeticao ? 1 : existente.versao + 1,
        criadoEm: existente.criadoEm,
        atualizadoEm: repeticao ? existente.atualizadoEm : momento,
        canceladoEm: ''
      });
      await gravarLinha(pedido);
    } else {
      if (versaoEsperada) throw erro('SUMIU', 'O pedido não foi encontrado na planilha (a linha pode ter sido apagada à mão). Nada foi gravado.');
      const numero = proximoNumero(await lerValores(ABA_PEDIDOS, 'A2:B'));
      pedido = Object.assign({}, dados, { numero: numero, status: STATUS_ATIVO, versao: 1, criadoEm: momento, atualizadoEm: momento, canceladoEm: '' });
      await chamar('/values/' + faixa(ABA_PEDIDOS, 'A:' + ULTIMA_COL) + ':append?valueInputOption=RAW&insertDataOption=INSERT_ROWS', {
        metodo: 'POST', corpo: { majorDimension: 'ROWS', values: [pedidoParaLinha(pedido)] }
      });
      await resolverNumeroRepetido(pedido);
    }
    const aviso = await atualizarItensSemFalhar();
    return { pedido: pedido, aviso: aviso };
  }

  /* Marca como cancelado. Nunca apaga a linha. */
  async function cancelar(id, versaoEsperada) {
    await garantirEstrutura();
    const p = await localizar(id);
    if (!p) throw erro('SUMIU', 'O pedido não foi encontrado na planilha. Nada foi alterado.');
    if (p.status === STATUS_CANCELADO) throw erro('CANCELADO', 'Este pedido já está cancelado.');
    if (p.versao !== versaoEsperada) throw erro('VERSAO', 'Este pedido foi alterado desde que a lista foi carregada. Atualize a lista e tente de novo; nada foi alterado.');
    const momento = agora();
    const novo = Object.assign({}, p, { status: STATUS_CANCELADO, versao: p.versao + 1, atualizadoEm: momento, canceladoEm: momento });
    await gravarLinha(novo);
    const aviso = await atualizarItensSemFalhar();
    return { pedido: novo, aviso: aviso };
  }

  async function listar() {
    await garantirEstrutura();
    return lerTodos();
  }

  function novoId() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    const b = crypto.getRandomValues(new Uint8Array(16));
    b[6] = (b[6] & 0x0f) | 0x40; b[8] = (b[8] & 0x3f) | 0x80;
    const h = [...b].map(x => x.toString(16).padStart(2, '0')).join('');
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
  }

  window.AmipetPedidos = {
    configurado: configurado,
    novoId: novoId,
    salvar: salvar,
    cancelar: cancelar,
    listar: listar,
    atualizarAbaItens: atualizarAbaItens,
    STATUS_ATIVO: STATUS_ATIVO,
    STATUS_CANCELADO: STATUS_CANCELADO,
    linkPlanilha: () => configurado() ? 'https://docs.google.com/spreadsheets/d/' + encodeURIComponent(CFG.planilhaPedidosId) + '/edit' : ''
  };
})();
