---
name: Gerador de Pedidos Amipet
description: Ferramenta interna que transforma pedidos do WhatsApp em pedidos de atacado conferidos, salvos e impressos em A4.
colors:
  verde-amipet: "#428391"
  verde-claro: "#E8F1F3"
  azul-acao: "#236fa1"
  azul-escuro: "#1D5C87"
  azul-claro: "#EBF3F8"
  amarelo-amipet: "#ecc625"
  amarelo-claro: "#FDF6D8"
  carvao: "#1E2A2E"
  cinza: "#6B7A7E"
  linha: "#E2E8EC"
  borda-campo: "#D3DCE0"
  fundo-campo: "#FBFCFD"
  creme: "#F4F8F9"
  palco: "#E9EFF1"
  branco: "#ffffff"
  ok: "#137333"
  ok-fundo: "#E6F4EA"
  ok-borda: "#81C995"
  pend: "#B3261E"
  pend-fundo: "#FCE8E6"
  pend-borda: "#F28B82"
  aviso: "#8A5A00"
  aviso-fundo: "#FEF7E0"
  aviso-borda: "#F2C94C"
typography:
  titulo-secao:
    fontFamily: "Janda Manatee, Aller, sans-serif"
    fontSize: "18px"
    fontWeight: 400
    letterSpacing: "0.01em"
  corpo:
    fontFamily: "Aller, Segoe UI, Roboto, Arial, sans-serif"
    fontSize: "13px"
    fontWeight: 400
  campo:
    fontFamily: "Aller, Segoe UI, Roboto, Arial, sans-serif"
    fontSize: "14px"
    fontWeight: 600
  botao:
    fontFamily: "Aller, Segoe UI, Roboto, Arial, sans-serif"
    fontSize: "13px"
    fontWeight: 700
  rotulo:
    fontFamily: "Aller, Segoe UI, Roboto, Arial, sans-serif"
    fontSize: "11px"
    fontWeight: 700
    letterSpacing: "0.08em"
  dica:
    fontFamily: "Aller, Segoe UI, Roboto, Arial, sans-serif"
    fontSize: "12px"
    fontWeight: 300
  mono:
    fontFamily: "Consolas, Courier New, monospace"
    fontSize: "13px"
    fontWeight: 400
    letterSpacing: "0.04em"
  doc-corpo:
    fontFamily: "Aller, Segoe UI, Roboto, Arial, sans-serif"
    fontSize: "9.5pt"
    fontWeight: 400
  doc-titulo:
    fontFamily: "Aller, Segoe UI, Roboto, Arial, sans-serif"
    fontSize: "14pt"
    fontWeight: 800
rounded:
  doc: "2mm"
  pequeno: "6px"
  campo: "10px"
  bloco: "12px"
  painel: "14px"
  pilula: "999px"
spacing:
  xs: "6px"
  sm: "10px"
  md: "14px"
  lg: "20px"
  xl: "24px"
components:
  botao-primario:
    backgroundColor: "{colors.azul-acao}"
    textColor: "{colors.branco}"
    typography: "{typography.botao}"
    rounded: "{rounded.pilula}"
    padding: "0 20px"
    height: "44px"
  botao-primario-hover:
    backgroundColor: "{colors.azul-escuro}"
  botao-secundario:
    backgroundColor: "{colors.amarelo-claro}"
    textColor: "{colors.aviso}"
    rounded: "{rounded.pilula}"
    padding: "0 20px"
    height: "44px"
  botao-perigo:
    backgroundColor: "{colors.branco}"
    textColor: "{colors.pend}"
    rounded: "{rounded.pilula}"
    padding: "0 20px"
    height: "44px"
  botao-mini:
    backgroundColor: "{colors.branco}"
    textColor: "{colors.carvao}"
    rounded: "{rounded.pilula}"
    padding: "0 14px"
    height: "32px"
  aba:
    backgroundColor: "{colors.branco}"
    textColor: "{colors.cinza}"
    rounded: "{rounded.pilula}"
    padding: "0 20px"
    height: "40px"
  aba-ativa:
    backgroundColor: "{colors.verde-amipet}"
    textColor: "{colors.branco}"
  campo-texto:
    backgroundColor: "{colors.fundo-campo}"
    textColor: "{colors.carvao}"
    typography: "{typography.campo}"
    rounded: "{rounded.campo}"
    padding: "10px 14px"
    height: "44px"
  painel:
    backgroundColor: "{colors.branco}"
    rounded: "{rounded.painel}"
    padding: "22px 24px"
  item-card:
    backgroundColor: "{colors.branco}"
    rounded: "{rounded.bloco}"
    padding: "14px 16px"
  item-card-pendente:
    backgroundColor: "#FFFBFA"
  chip-ok:
    backgroundColor: "{colors.ok-fundo}"
    textColor: "{colors.ok}"
    rounded: "{rounded.pilula}"
    padding: "4px 10px"
  chip-pendente:
    backgroundColor: "{colors.pend-fundo}"
    textColor: "{colors.pend}"
    rounded: "{rounded.pilula}"
    padding: "4px 10px"
  passo:
    backgroundColor: "{colors.verde-amipet}"
    textColor: "{colors.branco}"
    rounded: "{rounded.pilula}"
    size: "30px"
  total-pedido:
    backgroundColor: "{colors.carvao}"
    textColor: "{colors.branco}"
    rounded: "{rounded.doc}"
    padding: "2.5mm 5mm"
---

# Design System: Gerador de Pedidos Amipet

## Overview

**Creative North Star: "O Balcão de Conferência"**

O site é um balcão de conferência: a pessoa da equipe cola o texto do WhatsApp, olha item por item e só libera o pedido quando tudo está confirmado. Cada decisão visual serve a essa leitura rápida e segura. O verde-petróleo da Amipet dá a identidade, o azul marca o que é ação, e as três cores de estado (verde de confirmado, vermelho de pendente, âmbar de aviso) dizem em um olhar o que falta resolver. A personalidade da marca aparece em poucos lugares bem escolhidos: o logo, o selo "Gerador de pedidos · atacado" e os títulos dos passos na fonte Janda Manatee.

A superfície é de **operação**, não de vitrine. Fundo creme claro, painéis brancos com cantos generosos e sombra suave, campos altos (44px) fáceis de acertar no computador e no celular. A densidade é média: o suficiente para ver vários itens na conferência sem rolar demais, sem virar planilha.

A prévia é um objeto à parte: uma folha A4 vertical branca sobre um "palco" cinza-azulado, com unidades em milímetros e pontos. Ela é exatamente o que sai na impressora, por isso segue regras de papel (cabeçalho de tabela verde, total em faixa carvão, código de barras de 34 × 10 mm), não regras de tela.

**Key Characteristics:**
- Fluxo em três passos numerados (círculo verde de 30px + título em Janda Manatee).
- Estado sempre visível por cor e por texto: borda esquerda de 5px nos cards, chips em caixa alta, faixas de resumo.
- Botões em pílula; azul para a ação principal, amarelo para ação com ressalva, vermelho contornado para descartar.
- Prévia de impressão fiel ao papel, em A4 vertical.
- Português do Brasil em toda a interface; valores em reais com números tabulares.

## Colors

Paleta clara e funcional: um verde-petróleo de marca, um azul de ação e um trio semântico de estado que domina a tela de conferência.

### Primary
- **Verde Amipet** (#428391): identidade. Borda superior de 4px da barra, círculo dos passos, aba ativa, cabeçalho da tabela e linha sob o cabeçalho do documento impresso, borda esquerda dos cards de pedidos salvos.
- **Verde Claro** (#E8F1F3): fundo do selo "Gerador de pedidos · atacado".

### Secondary
- **Azul de Ação** (#236fa1): botão primário, títulos dos painéis, links, anel de foco, número do pedido definido, título "Pedido de venda" no documento.
- **Azul Escuro** (#1D5C87): hover do azul de ação; texto da faixa de edição.
- **Azul Claro** (#EBF3F8): hover de opções, candidatos e sugestões; fundo da faixa de edição e do status de login.

### Tertiary
- **Amarelo Amipet** (#ecc625): só como borda do botão secundário.
- **Amarelo Claro** (#FDF6D8): fundo do botão secundário ("Imprimir prévia").

### Neutral
- **Carvão** (#1E2A2E): texto principal; faixa do total no documento.
- **Cinza** (#6B7A7E): rótulos, dicas, metadados, texto original do pedido.
- **Linha** (#E2E8EC): bordas de painéis, cards e divisórias.
- **Borda de Campo** (#D3DCE0) e **Fundo de Campo** (#FBFCFD): campos e botões neutros.
- **Creme** (#F4F8F9): fundo da página e da faixa de cliente no documento.
- **Palco** (#E9EFF1): área atrás da folha A4 na prévia.

### Estados
- **Confirmado**: texto #137333, fundo #E6F4EA, borda #81C995.
- **Pendente**: texto #B3261E, fundo #FCE8E6, borda #F28B82. Também a faixa "Prévia — pedido aguardando conferência" e a marca d'água impressa.
- **Aviso**: texto #8A5A00, fundo #FEF7E0, borda #F2C94C.

### Named Rules
**The Três Estados Rule.** Verde, vermelho e âmbar são reservados para confirmado, pendente e aviso. Nunca use essas cores para decoração, e nunca mostre um estado só pela cor: sempre há um chip, rótulo ou frase dizendo o que é.

**The Azul Age Rule.** Azul significa "isto é clicável ou é a ação principal". O verde da marca identifica; o azul age.

## Typography

**Texto:** Aller (Light 300, Regular 400, Bold 700), com Segoe UI, Roboto e Arial de reserva. Humanista e legível em tamanhos pequenos, carrega quase toda a interface.
**Destaque:** Janda Manatee, só nos títulos dos painéis (passos 1, 2 e 3). É o toque de marca e não aparece em outro lugar.
**Mono:** Consolas / Courier New para PLU, dígitos do código de barras, ID e número do pedido.

### Hierarchy
- **Título de seção** (Janda Manatee 400, 18px, +0.01em, azul): título de cada painel, ao lado do círculo do passo.
- **Campo** (Aller 600, 14px): valor digitado em inputs; textarea usa 500 com entrelinha 1.45.
- **Corpo** (Aller 400, 13px): status, cards, opções.
- **Botão** (Aller 700, 13px; 12px no mini).
- **Rótulo** (Aller 700, 11px, +0.08em, caixa alta, cinza): rótulos de campo, "QTD", selo do app. Chips usam 10px e +0.06em.
- **Dica** (Aller 300, 12px, cinza): texto de ajuda abaixo dos campos.
- **Documento** (9.5pt na tela, 9pt impresso; título 14pt 800; rótulos 7.5pt caixa alta; tabela 8pt no cabeçalho; quantidade 11pt 800; total 13pt).

**The Rótulo Caixa-Alta Rule.** Todo rótulo de campo ou de dado é pequeno, em negrito, caixa alta e espaçado, em cinza. O valor logo abaixo é que tem peso.

## Layout

- Conteúdo centralizado com largura máxima de 1400px e respiro lateral de 20px (12px no celular).
- Painéis empilhados em coluna com 20px entre eles (14px abaixo de 920px); padding interno de 22px × 24px (18px × 16px no celular).
- Linhas de campos em flex com quebra: campos curtos com base de 240px, campos largos de 320px; filtros de consulta com 170px e 220px.
- Candidatos de produto em grade `auto-fill` com mínimo de 280px (uma coluna no celular).
- Barra superior fixa no topo em telas largas; deixa de ser fixa abaixo de 920px.
- Breakpoints: 920px (compacta espaçamentos, status ocupa a linha toda) e 600px (botões de ação em largura total, campos em 100%, abas dividem a largura).
- Ritmo de espaçamento observado: 6, 10, 14, 20 e 24px.
- Documento: largura de 210mm, padding de 8mm na tela; margem de página de 8mm na impressão.

## Elevation & Depth

Profundidade baixa e ambiente. Painéis flutuam levemente sobre o fundo creme; cards só ganham sombra ao passar o mouse.

**Shadow Vocabulary**
- **sombra** (`0 1px 2px rgba(30,42,46,.06), 0 6px 20px rgba(30,42,46,.06)`): painéis, abas e hover de cards.
- **sombra-forte** (`0 10px 30px rgba(30,42,46,.12)`): lista suspensa de sugestões.
- **sombra-folha** (`0 10px 34px rgba(30,42,46,.16)`): a folha A4 sobre o palco.
- **sombra-barra** (`0 2px 10px rgba(30,42,46,.05)`): barra superior.
- **sombra-botão** (`0 4px 12px rgba(30,42,46,.14)`, com subida de 1px): hover dos botões grandes.

**The Papel Sem Sombra Rule.** Na impressão, nenhuma sombra, fundo de palco ou canto arredondado de tela sobrevive. O documento impresso é plano.

## Shapes

- Painéis com cantos de 14px; blocos, cards, status e lista de sugestões com 12px; campos com 10px; etiquetas de ID com 6px.
- Botões, abas, chips e selo do app são pílulas (999px). O círculo do passo é um círculo perfeito.
- Bordas finas de 1px na cor Linha delimitam quase tudo; a borda esquerda grossa (5px) é o marcador de estado de cards.
- Estado vazio usa borda tracejada (#C9D4D8).
- No documento, cantos discretos em mm (1.5 a 2mm).

## Components

### Botões
Pílulas de 44px de altura, 13px em negrito, com transição de 0.15s.
- **Primário** (azul, texto branco): "Interpretar pedido", "Salvar", "Confirmar e imprimir". Hover: azul escuro, sobe 1px com sombra.
- **Secundário** (amarelo claro, borda amarela, texto âmbar): ação permitida com ressalva, como "Imprimir prévia (aguardando conferência)".
- **Perigo** (branco, borda #E8B4B0, texto vermelho): "Limpar e começar outro", cancelar. Hover: fundo vermelho claro.
- **Mini** (32px, 12px): "Trocar produto", "Remover", ações em cards. Hover: azul claro com borda azul. Variante perigo com texto vermelho.
- **Foco:** contorno de 3px em azul a 35%, afastado 2px. **Desabilitado:** opacidade 0.45, cursor bloqueado, sem sombra nem movimento.

### Campos
44px de altura, fundo quase branco, borda #D3DCE0, cantos de 10px. Placeholder #9AA7AB em peso 400. Hover escurece a borda; foco troca a borda para azul, o fundo para branco e adiciona um halo de 4px em azul a 14%. Textarea do pedido com no mínimo 200px e redimensionável na vertical.

### Abas
Pílulas de 40px acima do conteúdo ("Criar / editar pedido", "Pedidos salvos"). Inativa: branca com texto cinza; ativa: verde Amipet com texto branco.

### Painel com passo
Cartão branco, cantos de 14px, sombra ambiente, título em Janda Manatee azul precedido pelo círculo verde numerado.

### Status (cliente, base, conferência)
Caixas de 12px de canto com borda de 1px na cor do estado e fundo claro correspondente. Rótulo em caixa alta de 10px no topo. A versão vazia usa fundo #F7F9FA, borda tracejada e texto centralizado.

### Card de item (conferência)
Borda de 1px com **borda esquerda de 5px** na cor do estado (verde confirmado, vermelho pendente, cinza removido com opacidade 0.6). Topo com chip de estado e a linha original do WhatsApp em itálico cinza; corpo com quantidade, produto e ações; motivos em vermelho e avisos em âmbar como listas. Pendente ganha fundo #FFFBFA e uma área de escolha com candidatos.

### Chips
Pílulas pequenas (10px, negrito, caixa alta) com fundo claro e texto escuro do estado: "Identificado automaticamente", "Pendente de conferência".

### Candidatos e sugestões
Botões-cartão de 10px de canto em grade; hover azul claro; selecionado em verde confirmado. A busca abre uma lista suspensa com sombra forte e itens separados por linha fina.

### Card de pedido salvo
Como o card de item, com borda esquerda verde Amipet. ID em etiqueta mono sobre fundo creme, número em azul, total alinhado à direita. Cancelado: borda cinza, fundo #FAFAFA e total riscado.

### Signature Component: Documento A4
Folha de 210mm sobre o palco cinza-azulado. Cabeçalho com logo e título azul sobre uma linha verde de 0.8mm; faixa de cliente em creme; tabela com cabeçalho verde e texto branco em caixa alta, linhas zebradas (#FAFCFC), quantidade grande em negrito, PLU em mono, peso/variação em letra menor abaixo da descrição, valores à direita com números tabulares e código de barras EAN de 34 × 10 mm. Total em faixa carvão alinhada à direita. Pendências e avisos em caixas nas cores de estado. Pedido pendente leva faixa vermelha no topo e, impresso, marca d'água vermelha a 10% girada em -18°. Cabeçalho da tabela repete em cada página e nenhuma linha é cortada entre páginas.

## Do's and Don'ts

### Do:
- **Do** usar Verde Amipet (#428391) para identidade e Azul de Ação (#236fa1) para tudo que é clicável ou principal.
- **Do** mostrar estado com cor e texto juntos: borda esquerda de 5px, chip em caixa alta e motivo escrito.
- **Do** manter campos e botões principais com 44px de altura e botões em pílula.
- **Do** escrever rótulos em Aller 700, 11px, caixa alta, +0.08em, em cinza (#6B7A7E).
- **Do** usar Janda Manatee só nos títulos dos painéis.
- **Do** usar mono (Consolas) para PLU, EAN, ID e número do pedido, e números tabulares nos valores em reais.
- **Do** tratar a prévia como papel: medidas em mm/pt, A4 vertical, sem sombras na impressão, e conferir que a prévia é idêntica ao impresso.

### Don't:
- **Don't** usar verde #137333, vermelho #B3261E ou âmbar #8A5A00 como decoração; eles significam confirmado, pendente e aviso.
- **Don't** usar o amarelo da marca (#ecc625) como fundo cheio ou cor de texto; ele aparece só como borda do botão secundário.
- **Don't** criar novas cores de botão; os papéis são primário, secundário, perigo e mini.
- **Don't** adicionar sombras fortes a painéis ou cards; a sombra forte é só para listas suspensas.
- **Don't** mudar a orientação ou o tamanho do papel: a impressão é sempre A4 vertical.
- **Don't** reorganizar o fluxo de três passos ou as duas abas; mudanças visuais refinam o que a equipe já conhece.
