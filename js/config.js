/* =====================================================================
   CONFIGURAÇÃO DO GERADOR DE PEDIDOS AMIPET
   Os dois valores abaixo NÃO são senhas: o ID do arquivo só abre a
   planilha para quem tem acesso a ela no Google Drive, e o ID do cliente
   OAuth é público por natureza (o Google só aceita os endereços de site
   cadastrados nele). Veja o README, seção "Login Google".
   ===================================================================== */
window.AMIPET_CONFIG = {
  /* Trecho entre /d/ e /edit no link da planilha "TABELA DE PREÇOS.xlsx". */
  arquivoId: '1_fOQMoEPyd-fhqGHuN-o1y6MXwMzOslx',

  /* ID do cliente OAuth (termina em .apps.googleusercontent.com).
     Enquanto estiver vazio, o site não consegue abrir a planilha. */
  googleClientId: '339466379922-2mtv1h5k1cqnnmb6jt2rouvc3nchft5g.apps.googleusercontent.com',

  /* ID da planilha Google "Pedidos Amipet" (trecho entre /d/ e /edit no link).
     É uma planilha SEPARADA da tabela de preços, compartilhada como Editor
     com quem salva pedidos. Também não é senha. Enquanto estiver vazio,
     o site não salva nem consulta pedidos. */
  planilhaPedidosId: '1jw3aUDZp4j4d52OvHgSHgQ3GiRwWJSPL4c0yENhl0Cw',

  /* Aba "Cupom de desconto": planilha Google "produtos" (varejo), lida com o
     mesmo login, só para leitura. cupomPlanilhaId = trecho entre /d/ e /edit;
     cupomAbaGid = número depois de "gid=" no link (a aba com Código de Barras,
     Descrição Completa e Venda). Também não são senhas. */
  cupomPlanilhaId: '1t4EBdjXd5CGF3IW7WZhjhH5N_tBtfBEfeRFAh5g3ayc',
  cupomAbaGid: 902317033
};
