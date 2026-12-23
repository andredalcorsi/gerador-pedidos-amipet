/* =====================================================================
   GERADOR DE PEDIDOS AMIPET — DE ONDE VEM A PLANILHA
   1) Google Drive, com o login Google de quem usa o site (padrão).
      O navegador pede ao Google um acesso de SOMENTE LEITURA, baixa o
      .xlsx e lê aqui mesmo. Nada passa por servidor da Amipet.
   Não existe outra forma de carregar a tabela: o site não aceita arquivos
   enviados pelo usuário.
   O mesmo login também pede permissão para planilhas Google, usada SÓ para
   gravar e consultar a planilha de pedidos (js/pedidos.js). A tabela de
   preços continua sendo apenas lida.
   Expõe window.AMIPET_CARREGAR_BASE (usado pelo app.js) e window.AmipetFonte.
   ===================================================================== */
(function () {
  'use strict';

  const CFG = window.AMIPET_CONFIG || {};
  const ESCOPO_DRIVE = 'https://www.googleapis.com/auth/drive.readonly';
  const ESCOPO_PLANILHAS = 'https://www.googleapis.com/auth/spreadsheets';
  const ESCOPO = ESCOPO_DRIVE + ' ' + ESCOPO_PLANILHAS;
  const CHAVE_SESSAO = 'amipet_token_drive';
  const CHAVE_TROCAR = 'amipet_escolher_conta';   // depois de sair, o próximo login pergunta qual conta usar
  const API = 'https://www.googleapis.com/drive/v3/files/';
  const MIME_XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  const MIME_SHEETS = 'application/vnd.google-apps.spreadsheet';

  let token = null;   // { valor, expiraEm }
  let cache = null;   // { chave, base } — evita baixar de novo se o arquivo não mudou

  function erro(codigo, mensagem) {
    const e = new Error(mensagem);
    e.codigo = codigo;
    return e;
  }

  /* O acesso vale cerca de 1 hora. Fica guardado só nesta aba do navegador
     (sessionStorage), para que recarregar a página não peça login de novo. */
  function tokenValido() {
    if (!token) {
      try { token = JSON.parse(sessionStorage.getItem(CHAVE_SESSAO) || 'null'); } catch (e) { token = null; }
    }
    return !!(token && token.valor && token.expiraEm > Date.now() + 60000);
  }

  function esquecerToken() {
    token = null;
    try { sessionStorage.removeItem(CHAVE_SESSAO); } catch (e) { /* sem armazenamento */ }
  }

  function bibliotecaGoogle() {
    return new Promise((resolve, reject) => {
      let tentativas = 0;
      (function esperar() {
        if (window.google && google.accounts && google.accounts.oauth2) return resolve(google.accounts.oauth2);
        if (++tentativas > 100) return reject(erro('GOOGLE', 'Não foi possível carregar o login do Google. Verifique a internet ou se algum bloqueador está impedindo accounts.google.com.'));
        setTimeout(esperar, 100);
      })();
    });
  }

  /* Abre a janela de login do Google. Precisa ser chamado a partir de um clique. */
  async function entrar() {
    if (!CFG.googleClientId) throw erro('CONFIG', 'O login Google ainda não foi configurado (googleClientId vazio em js/config.js).');
    const oauth2 = await bibliotecaGoogle();
    return new Promise((resolve, reject) => {
      const cliente = oauth2.initTokenClient({
        client_id: CFG.googleClientId,
        scope: ESCOPO,
        callback: resp => {
          if (resp.error) return reject(erro('LOGIN', 'O Google não liberou o acesso: ' + (resp.error_description || resp.error)));
          token = { valor: resp.access_token, expiraEm: Date.now() + Number(resp.expires_in || 3600) * 1000, escopo: resp.scope || '' };
          try {
            sessionStorage.setItem(CHAVE_SESSAO, JSON.stringify(token));
            localStorage.removeItem(CHAVE_TROCAR);
          } catch (e) { /* sem armazenamento */ }
          resolve();
        },
        error_callback: e => reject(erro('LOGIN', e && e.type === 'popup_closed'
          ? 'O login não terminou. Entre de novo.'
          : 'O navegador bloqueou a janela do Google. Libere pop-ups para este site e tente de novo.'))
      });
      let escolherConta = false;
      try { escolherConta = localStorage.getItem(CHAVE_TROCAR) === '1'; } catch (e) { /* sem armazenamento */ }
      cliente.requestAccessToken({ prompt: escolherConta ? 'select_account' : '' });
    });
  }

  /* Sai só neste navegador. Não revoga a permissão no Google: isso derrubaria
     também os outros computadores que usam a mesma conta. */
  function sair() {
    esquecerToken();
    try { localStorage.setItem(CHAVE_TROCAR, '1'); } catch (e) { /* sem armazenamento */ }
    cache = null;
  }

  async function chamarDrive(url, comoBytes) {
    const resp = await fetch(url, { headers: { Authorization: 'Bearer ' + token.valor } });
    if (resp.status === 401) {
      esquecerToken();
      throw erro('LOGIN', 'O acesso ao Google expirou. Entre de novo.');
    }
    if (resp.status === 403 || resp.status === 404) {
      throw erro('ACESSO', 'Esta conta Google não abre a tabela de preços. Entre com outra conta ou peça acesso a ela.');
    }
    if (!resp.ok) throw erro('DRIVE', 'O Google Drive respondeu com erro ' + resp.status + '.');
    return comoBytes ? resp.arrayBuffer() : resp.json();
  }

  /* Chamado pelo app.js. forcar = true ignora a cópia já lida. */
  async function carregarDoDrive(forcar) {
    if (!CFG.googleClientId) throw erro('CONFIG', 'O login Google ainda não foi configurado (googleClientId vazio em js/config.js).');
    if (!tokenValido()) throw erro('LOGIN', 'Entre para ver os preços.');

    const id = encodeURIComponent(CFG.arquivoId);
    const meta = await chamarDrive(API + id + '?fields=name,mimeType,modifiedTime&supportsAllDrives=true');
    const chave = meta.modifiedTime;
    if (!forcar && cache && cache.chave === chave) return Object.assign({}, cache.base, { doCache: true });

    const ehSheets = meta.mimeType === MIME_SHEETS;
    const url = ehSheets
      ? API + id + '/export?mimeType=' + encodeURIComponent(MIME_XLSX)
      : API + id + '?alt=media&supportsAllDrives=true';
    const bytes = await chamarDrive(url, true);

    const base = await window.AmipetPlanilha.lerPlanilha(bytes);
    base.ok = true;
    base.arquivo = {
      nome: meta.name,
      tipo: ehSheets ? 'Planilha Google' : 'Arquivo Excel (.xlsx) no Drive',
      fonte: 'Google Drive',
      atualizadoEm: meta.modifiedTime,
      lidoEm: new Date().toISOString()
    };
    cache = { chave: chave, base: base };
    return base;
  }

  /* Usados por js/pedidos.js. */
  function podeGravarPlanilhas() {
    return tokenValido() && String(token.escopo || '').split(/\s+/).includes(ESCOPO_PLANILHAS);
  }

  window.AMIPET_CARREGAR_BASE = carregarDoDrive;
  window.AmipetFonte = {
    configurado: !!CFG.googleClientId,
    logado: tokenValido,
    entrar: entrar,
    sair: sair,
    token: () => (tokenValido() ? token.valor : null),
    podeGravarPlanilhas: podeGravarPlanilhas,
    esquecerAcesso: esquecerToken
  };
})();
