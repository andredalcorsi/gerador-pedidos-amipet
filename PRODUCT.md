# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- Equipe interna da Amipet que atende clientes de **atacado** (no máximo 10 pessoas).
- Uso assíncrono ou simultâneo: até as 10 pessoas podem estar montando e salvando pedidos ao mesmo tempo.
- Dispositivos: principalmente **computador** do escritório; também celular e tablet.
- Tarefa: receber o pedido do cliente pelo WhatsApp, colar o texto no site, conferir os itens e gerar o pedido impresso/PDF com os preços da tabela daquele cliente.

## Product Purpose

Transformar o texto livre de um pedido do WhatsApp em um pedido conferido, com preço correto da aba do cliente, salvo e pronto para imprimir.

Sucesso: **montar um pedido em menos de 5 minutos**, o que já acontece hoje. O site atual atende o que a equipe precisa; trabalho futuro é refinamento, não reinvenção.

## Positioning

Ferramenta interna, feita sob medida para a tabela de preços da Amipet (uma aba por cliente) e para o jeito como os clientes escrevem pedidos no WhatsApp (quantidade no início, peso da embalagem, abreviações da planilha como AD, FILH, RP, CAR/FRA, FN). A interpretação é por regras e nunca escolhe produto por suposição.

## Operating Context

- Fluxo em 3 passos na aba "Criar / editar pedido": 1) cliente (CNPJ ou nome) e texto do pedido, ou código de barras + quantidade; 2) conferência dos itens; 3) prévia, salvar, imprimir/PDF.
- Aba "Pedidos salvos": consulta com filtros (período, cliente, produto, nº do pedido/ID, situação), abrir e editar, cancelar.
- Dados: tabela de preços **TABELA DE PREÇOS.xlsx** no Google Drive (somente leitura) e planilha Google **Pedidos Amipet** (abas `Pedidos` e `Itens`) para os pedidos salvos.
- Login com conta Google; sem acesso à planilha, o site não mostra preço nenhum.
- Impressão pelo navegador (Chrome ou Edge), "Salvar como PDF" para gerar o arquivo.

## Capabilities and Constraints

- **Versão oficial:** `pedidos-salvos-entrega/` com as correções de `fix-cnpj/` (já implantada). `site/`, `apps-script/`, `fontes/`, `backup-antes-pedidos-salvos/` e `edicao-codbarras/` são versões anteriores ou de referência.
- Site estático em HTML, CSS e JavaScript puros: sem build, sem dependências, com Content-Security-Policy restrita.
- Identificação do cliente por CNPJ (validado, preferencial) ou nome; CNPJ e nome conflitantes bloqueiam a consulta.
- Seleção automática só com **uma única** correspondência; o resto fica **pendente** com motivo e opções. Salvar só é possível sem pendências; imprimir só depois de salvar.
- Pedidos têm nº sequencial de 6 dígitos e ID (UUID) que nunca mudam; pedidos não são apagados, só cancelados; controle de versão impede sobrescrever edição de outra pessoa.
- Código de barras EAN-13/EAN-8 desenhado só quando o cadastrado é válido; nada é gerado ou completado.
- **Impressão sempre em A4.** Tamanhos internos (fontes, margens, colunas) podem ser ajustados para economizar papel.
- **Orientação:** A4 vertical (retrato), decidido em 15/12/2026. A coluna "Peso / variação" fica abaixo da descrição para caber na largura. Pacote em `impressao-vertical/`.
- Futuro, não decidido: servidor próprio com banco de dados (ver `PLANO-SERVIDOR-PROPRIO.md`). Até lá, Google Drive/Sheets continuam como fonte de dados.

## Brand Commitments

- Nome: **Amipet**; app "Gerador de pedidos · atacado".
- Ativos: `site/assets/images/amipet-logo.png`, `amipet-simbolo.png`, `favicon.png`; fontes da marca em `site/assets/fonts/` (Aller Light/Regular/Bold, Janda Manatee, Blockhead).
- Interface e documentos em português do Brasil; valores em reais (R$ 1.452,60).

## Evidence on Hand

- Exemplos reais de pedidos e resultados conferidos na aba CLIENTE EXEMPLO (ver `LEIA-ME.md`).
- Capturas de tela em `capturas/` e exemplo de impressão em `exemplo-impressao-teste.pdf`.
- Não há depoimentos, métricas formais ou dados de uso além do tempo de montagem (< 5 min); não inventar.

## Product Principles

1. Nunca associar produto errado: na dúvida, o item fica pendente para uma pessoa decidir.
2. A prévia é exatamente o que será impresso.
3. Velocidade de montagem acima de tudo: o pedido sai em menos de 5 minutos.
4. Os dados de preço são da planilha do cliente e nunca são alterados pelo site.
5. Mudanças preservam o fluxo que a equipe já conhece.
