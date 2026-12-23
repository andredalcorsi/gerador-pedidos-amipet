/* =====================================================================
   ABA "CUPOM DE DESCONTO" — banner A4 paisagem com De/Por e faixas
   Veio do projeto cupom-amipet. Diferenças da versão antiga:
   - a base de produtos é a planilha Google "produtos", lida pela
     Google Sheets API com o MESMO login do site (somente leitura).
     Não usa mais o CSV publicado na web;
   - o QR Code é desenhado por js/vendor/qrcode.js (arquivo local),
     porque o site só executa scripts próprios e do login do Google;
   - textos vindos da planilha são exibidos sempre como texto.
   Expõe window.AmipetCupom (usado pelo app.js).
   ===================================================================== */
(function () {
  'use strict';

  const CFG = window.AMIPET_CONFIG || {};
  const API = 'https://sheets.googleapis.com/v4/spreadsheets/';
  const LINK_QR = 'https://linktr.ee/amipetgrupo';
  const FAIXAS = [
    { pct: 15, min: 300 },
    { pct: 20, min: 1000 }
  ];
  const PREFIXO = 'amipet_cupom_';   // chaves no localStorage (não guarda preços da base)
  const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
  const $ = id => document.getElementById(id);

  let iniciado = false;
  let carregando = false;
  let baseProdutos = {};       // código normalizado -> item
  let listaProdutos = [];
  let precoAtual = 0;

  /* ---------- normalização (igual ao cupom original) ---------- */
  function normalizarTexto(str) {
    if (!str) return '';
    return String(str).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  }
  function normalizarCodigo(codigo) {
    if (codigo === null || codigo === undefined) return '';
    return String(codigo).trim().replace(/[-\s]/g, '').replace(/^0+/, '');
  }
  function parsePreco(valor) {
    if (typeof valor === 'number') return valor > 0 ? valor : NaN;
    if (!valor) return NaN;
    let s = String(valor).replace(/[^\d,.-]/g, '');
    if (s.indexOf(',') > -1) s = s.replace(/\./g, '').replace(',', '.');
    const n = parseFloat(s);
    return (isNaN(n) || n <= 0) ? NaN : n;
  }

  /* ---------- status da base ---------- */
  function status(tipo, texto) {
    const box = $('cp-status-base');
    box.classList.toggle('carregado', tipo === 'ok');
    box.classList.toggle('erro', tipo === 'erro');
    $('cp-txt-base').textContent = texto;
  }
  function aviso(html) {
    const el = $('cp-aviso');
    el.hidden = !html;
    el.innerHTML = html || '';
    el.querySelectorAll('.act-entrar-google').forEach(b => b.addEventListener('click', entrar));
  }
  function entrar() {
    if (typeof window.entrarGoogle === 'function') return window.entrarGoogle();
    if (window.AmipetFonte) window.AmipetFonte.entrar().then(aoEntrar, e => aviso(escapar(e.message)));
  }
  function escapar(t) {
    return String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  /* ---------- leitura da planilha "produtos" pela Sheets API ---------- */
  async function chamar(url, token) {
    const resp = await fetch(url, { headers: { Authorization: 'Bearer ' + token } });
    if (resp.status === 401) {
      if (window.AmipetFonte) AmipetFonte.esquecerAcesso();
      throw new Error('LOGIN');
    }
    if (resp.status === 403 || resp.status === 404) throw new Error('ACESSO');
    if (!resp.ok) throw new Error('O Google respondeu com erro ' + resp.status + '.');
    return resp.json();
  }

  function indiceColuna(cab, opcoes, contem) {
    for (const o of opcoes) {
      const i = cab.indexOf(normalizarTexto(o));
      if (i > -1) return i;
    }
    return cab.findIndex(c => c.includes(contem));
  }

  function montarBase(linhas) {
    baseProdutos = {};
    listaProdutos = [];
    if (!linhas.length) return 0;
    const cab = linhas[0].map(c => normalizarTexto(String(c).trim()));
    const iCod = indiceColuna(cab, ['Código Barra Principal', 'Código de Barras'], 'barra');
    const iDesc = indiceColuna(cab, ['Descrição', 'Descrição Completa'], 'descri');
    const iVenda = indiceColuna(cab, ['Venda'], 'venda');
    if (iCod < 0 || iDesc < 0 || iVenda < 0) {
      throw new Error('A aba não tem as colunas esperadas (Código de Barras, Descrição Completa e Venda).');
    }
    for (let i = 1; i < linhas.length; i++) {
      const l = linhas[i] || [];
      const codigoOriginal = l[iCod] === undefined ? '' : String(l[iCod]).trim();
      const nome = l[iDesc] === undefined ? '' : String(l[iDesc]).trim();
      const codigoNorm = normalizarCodigo(codigoOriginal);
      if (!codigoNorm || !nome) continue;
      const item = { codigoOriginal, codigoNorm, nome, nomeNorm: normalizarTexto(nome), preco: parsePreco(l[iVenda]) };
      baseProdutos[codigoNorm] = item;
      listaProdutos.push(item);
    }
    return listaProdutos.length;
  }

  async function carregarBase() {
    if (carregando) return;
    if (!CFG.cupomPlanilhaId) {
      status('erro', 'Produtos não configurados');
      aviso('Falta configurar a planilha do cupom (<strong>cupomPlanilhaId</strong> em js/config.js).');
      return;
    }
    const token = window.AmipetFonte && AmipetFonte.token();
    if (!token) {
      status('erro', 'Entre com o Google');
      aviso('Entre com o Google para carregar os produtos.<div class="acoes-aviso"><button type="button" class="btn-mini act-entrar-google">Entrar com Google</button></div>');
      return;
    }
    carregando = true;
    status('', 'Carregando produtos…');
    $('cp-recarregar').classList.add('girando');
    aviso('');
    try {
      const id = encodeURIComponent(CFG.cupomPlanilhaId);
      const meta = await chamar(API + id + '?fields=sheets.properties(sheetId,title)', token);
      const abas = (meta.sheets || []).map(s => s.properties);
      const aba = abas.find(p => String(p.sheetId) === String(CFG.cupomAbaGid)) || abas[0];
      if (!aba) throw new Error('A planilha do cupom não tem abas.');
      const faixa = "'" + aba.title.replace(/'/g, "''") + "'";
      const dados = await chamar(API + id + '/values/' + encodeURIComponent(faixa) +
        '?valueRenderOption=UNFORMATTED_VALUE&majorDimension=ROWS', token);
      const total = montarBase(dados.values || []);
      status('ok', total.toLocaleString('pt-BR') + ' produtos');
      $('cp-status-base').title = 'Aba "' + aba.title + '" · lida às ' + new Date().toLocaleTimeString('pt-BR');
    } catch (e) {
      if (e.message === 'LOGIN') {
        status('erro', 'Entre com o Google');
        aviso('O acesso ao Google expirou. Entre de novo.<div class="acoes-aviso"><button type="button" class="btn-mini act-entrar-google">Entrar com Google</button></div>');
      } else if (e.message === 'ACESSO') {
        status('erro', 'Sem acesso');
        aviso('Esta conta Google não abre a planilha <strong>produtos</strong>. Entre com outra conta ou peça acesso de Leitor.');
      } else {
        status('erro', 'Erro ao carregar');
        aviso('Não foi possível ler a planilha do cupom: ' + escapar(e.message));
      }
    } finally {
      $('cp-recarregar').classList.remove('girando');
      carregando = false;
    }
  }

  /* ---------- produto na folha ---------- */
  function carregarProduto(prod) {
    $('cp-produto').textContent = prod.nome;
    $('cp-descricao').textContent = 'Cód: ' + prod.codigoOriginal;
    precoAtual = isNaN(prod.preco) ? 0 : prod.preco;
    if (!precoAtual) aviso('Este produto está sem preço na planilha. Escolha outro ou corrija a planilha.');
    else aviso('');
    calcular();
    atualizarBotaoEdicao();
  }

  function calcular() {
    const valido = !isNaN(precoAtual) && precoAtual > 0;
    $('cp-preco-original').textContent = valido ? brl.format(precoAtual) : 'R$ 0,00';
    $('cp-preco-10').textContent = valido ? brl.format(precoAtual * 0.9) : 'R$ 0,00';
    FAIXAS.forEach(f => {
      $('cp-final-' + f.pct).textContent = valido ? brl.format(precoAtual * (100 - f.pct) / 100) : 'R$ —';
    });
    salvarTela();
  }

  function bipar(e) {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const campo = $('cp-codigo');
    const cod = normalizarCodigo(campo.value);
    if (!cod) return;
    if (!listaProdutos.length) { aviso('Os produtos ainda não carregaram.'); return; }
    if (baseProdutos[cod]) {
      carregarProduto(baseProdutos[cod]);
      campo.value = '';
      campo.focus();
    } else {
      aviso('Código <strong>' + escapar(campo.value.trim()) + '</strong> não encontrado. Confira o número ou busque pelo nome.');
      campo.select();
    }
  }

  function buscar() {
    const lista = $('cp-sugestoes');
    const termos = normalizarTexto($('cp-busca').value.trim()).split(/\s+/).filter(Boolean);
    lista.textContent = '';
    if (!termos.length) { lista.hidden = true; return; }
    const res = listaProdutos.filter(p => termos.every(t => p.nomeNorm.includes(t))).slice(0, 30);
    if (!res.length) {
      const d = document.createElement('div');
      d.className = 'cp-sug-item vazio';
      d.textContent = listaProdutos.length ? 'Nenhum produto com esse nome.' : 'Os produtos ainda não carregaram.';
      lista.appendChild(d);
    }
    res.forEach(prod => {
      const d = document.createElement('div');
      d.className = 'cp-sug-item';
      d.setAttribute('role', 'option');
      d.tabIndex = 0;
      const forte = document.createElement('strong');
      forte.textContent = prod.nome;
      const info = document.createElement('span');
      info.className = 'sug-codigo';
      info.textContent = 'Cód: ' + prod.codigoOriginal + ' · ' + (isNaN(prod.preco) ? 'sem preço' : brl.format(prod.preco));
      d.append(forte, info);
      const escolher = () => {
        carregarProduto(prod);
        $('cp-busca').value = '';
        lista.hidden = true;
        $('cp-codigo').focus();
      };
      d.addEventListener('click', escolher);
      d.addEventListener('keydown', ev => { if (ev.key === 'Enter') escolher(); });
      lista.appendChild(d);
    });
    lista.hidden = false;
  }

  /* ---------- textos editáveis e memória local ---------- */
  function salvarTela() {
    try {
      localStorage.setItem(PREFIXO + 'produto', $('cp-produto').textContent);
      localStorage.setItem(PREFIXO + 'descricao', $('cp-descricao').textContent);
      localStorage.setItem(PREFIXO + 'preco', String(precoAtual || 0));
      document.querySelectorAll('#cupom .cp-edit').forEach(el => {
        localStorage.setItem(PREFIXO + 'texto_' + el.dataset.key, el.textContent);
      });
    } catch (e) { /* sem armazenamento */ }
  }

  function carregarTela() {
    try {
      const p = localStorage.getItem(PREFIXO + 'produto');
      if (p) $('cp-produto').textContent = p;
      const d = localStorage.getItem(PREFIXO + 'descricao');
      if (d) $('cp-descricao').textContent = d;
      precoAtual = parseFloat(localStorage.getItem(PREFIXO + 'preco')) || 0;
      document.querySelectorAll('#cupom .cp-edit').forEach(el => {
        const t = localStorage.getItem(PREFIXO + 'texto_' + el.dataset.key);
        if (t) el.textContent = t;
      });
    } catch (e) { /* sem armazenamento */ }
  }

  function temProduto() {
    const nome = $('cp-produto').textContent.trim();
    return nome !== '' && nome !== 'Nome do produto' && precoAtual > 0;
  }

  function atualizarBotaoEdicao() {
    const btn = $('cp-editar');
    if (temProduto()) {
      btn.disabled = false;
    } else {
      btn.disabled = true;
      pararEdicao();
    }
  }

  function pararEdicao() {
    document.querySelectorAll('#cupom .cp-edit').forEach(el => el.removeAttribute('contenteditable'));
    const btn = $('cp-editar');
    btn.textContent = 'Editar textos';
    btn.classList.remove('editando');
  }

  function alternarEdicao() {
    const btn = $('cp-editar');
    if (btn.disabled) return;
    if (!btn.classList.contains('editando')) {
      document.querySelectorAll('#cupom .cp-edit').forEach(el => el.setAttribute('contenteditable', 'plaintext-only'));
      document.querySelectorAll('#cupom .cp-edit').forEach(el => {
        if (el.contentEditable !== 'plaintext-only') el.setAttribute('contenteditable', 'true');
      });
      $('cp-produto').focus();
      btn.textContent = 'Concluir edição';
      btn.classList.add('editando');
    } else {
      pararEdicao();
      salvarTela();
    }
  }

  function limpar() {
    if (!confirm('Limpar o produto do cupom? Os textos editados continuam.')) return;
    $('cp-produto').textContent = 'Nome do produto';
    $('cp-descricao').textContent = 'Código do produto';
    precoAtual = 0;
    aviso('');
    calcular();
    atualizarBotaoEdicao();
    $('cp-codigo').value = '';
    $('cp-codigo').focus();
  }

  /* ---------- QR Code (SVG desenhado aqui, sem script externo) ---------- */
  function desenharQr() {
    const caixa = $('cp-qrcode');
    if (!caixa || typeof window.qrcode !== 'function') return;
    const qr = window.qrcode(0, 'H');
    qr.addData(LINK_QR);
    qr.make();
    const n = qr.getModuleCount();
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 ' + n + ' ' + n);
    svg.setAttribute('shape-rendering', 'crispEdges');
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', 'QR Code para ' + LINK_QR);
    let d = '';
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.isDark(y, x)) d += 'M' + x + ' ' + y + 'h1v1h-1z';
    const fundo = document.createElementNS(ns, 'rect');
    fundo.setAttribute('width', n); fundo.setAttribute('height', n); fundo.setAttribute('fill', '#fff');
    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', d);
    path.setAttribute('fill', '#1E2A2E');
    svg.append(fundo, path);
    caixa.textContent = '';
    caixa.appendChild(svg);
  }

  function imprimir() {
    pararEdicao();
    salvarTela();
    document.body.classList.add('modo-cupom');
    window.print();
  }

  /* Usado pelo botão Sair: apaga deste navegador o último produto e o preço.
     Os textos editados do banner continuam. */
  function esquecerProduto() {
    try {
      ['produto', 'descricao', 'preco'].forEach(c => localStorage.removeItem(PREFIXO + c));
    } catch (e) { /* sem armazenamento */ }
  }

  /* ---------- ciclo de vida ---------- */
  function iniciar() {
    if (iniciado || !$('cupom')) return;
    iniciado = true;
    carregarTela();
    calcular();
    desenharQr();
    atualizarBotaoEdicao();
    $('cp-codigo').addEventListener('keydown', bipar);
    $('cp-busca').addEventListener('input', buscar);
    document.addEventListener('click', e => {
      if (!$('cp-busca').contains(e.target) && !$('cp-sugestoes').contains(e.target)) $('cp-sugestoes').hidden = true;
    });
    $('cp-editar').addEventListener('click', alternarEdicao);
    $('cp-limpar').addEventListener('click', limpar);
    $('cp-imprimir').addEventListener('click', imprimir);
    $('cp-recarregar').addEventListener('click', carregarBase);
    document.querySelectorAll('#cupom .cp-edit').forEach(el => el.addEventListener('input', salvarTela));
  }

  function mostrar() {
    iniciar();
    if (!listaProdutos.length) carregarBase();
    $('cp-codigo').focus();
  }

  function aoEntrar() {
    if (iniciado && !$('cupom').hidden) carregarBase();
    else listaProdutos = [];   // recarrega quando a aba for aberta
  }

  window.AmipetCupom = { mostrar: mostrar, aoEntrar: aoEntrar, recarregar: carregarBase, esquecerProduto: esquecerProduto };
})();
