# Gerador de Pedidos Amipet

Ferramenta interna para montar pedidos de clientes de atacado a partir do texto copiado do WhatsApp. O site interpreta cada linha do pedido, encontra o produto na tabela de preços do cliente, mostra o que precisa de conferência e gera um pedido pronto para imprimir ou salvar em PDF.

## Como funciona

1. Quem usa entra com uma conta Google que tenha acesso à tabela de preços. Não há outra forma de carregar a tabela: o site não aceita arquivos enviados pelo usuário.
2. Escolhe o cliente pelo CNPJ ou pelo nome.
3. Cola o texto do pedido e clica em **Interpretar pedido**.
4. Confere os itens. O que não foi identificado com certeza fica pendente até ser resolvido.
5. Sem pendências, clica em **Salvar pedido**. O pedido vai para a planilha Google "Pedidos Amipet".
6. Só depois de salvo, imprime ou salva em PDF (A4 horizontal). Se o pedido mudar, é preciso salvar de novo antes de imprimir.

A tabela de preços é lida só no navegador e apenas para leitura; o site nunca a altera. Os pedidos ficam numa planilha Google separada. O site não tem servidor próprio. Sem uma conta com acesso à planilha, o site não mostra nenhum preço.

## Pedidos salvos

- A aba **Pedidos salvos** lista os pedidos gravados, com filtros combináveis: período (data inicial e final), cliente (nome ou CNPJ), produto vendido (descrição, PLU ou código de barras), nº do pedido (ex.: `125` encontra `000125`) ou começo do ID, e situação. **Limpar filtros** volta a mostrar todos.
- Cada pedido recebe, na primeira gravação, um **nº do pedido sequencial** de 6 dígitos (`000001`, `000002`… até `999999`) e um **ID** interno (UUID). Nenhum dos dois é digitado e nenhum muda depois. O site usa o ID para localizar o pedido na planilha; o número é o que aparece no pedido impresso. Se duas pessoas salvarem pedidos novos no mesmo instante e os dois pegarem o mesmo número, o que ficou na linha de baixo recebe o próximo número livre antes de a impressão ser liberada.
- **Não altere nem apague linhas da aba `Pedidos`**: o próximo número é calculado a partir do maior número existente nela.
- **Abrir e editar** carrega o pedido no fluxo normal (passos 1 a 3), com os preços gravados, inclusive os alterados à mão. Ao salvar, a mesma linha da planilha é atualizada e a versão sobe.
- Pedidos salvos **não são apagados**: **Cancelar pedido** marca como "Cancelado". Pedido cancelado não pode ser editado nem impresso. Um pedido ainda não salvo pode ser descartado com "Limpar e começar outro".
- Proteções: a linha é sempre localizada pelo ID na hora de gravar e conferida logo antes da gravação; se o pedido foi alterado por outra pessoa depois de aberto (versão diferente), nada é gravado e o site avisa.

### Planilha "Pedidos Amipet"

| Aba | Conteúdo |
|---|---|
| `Pedidos` | Uma linha por pedido (fonte oficial): ID, nº, data, status, cliente, CNPJ, aba, qtd. de itens, total, produtos (texto), itens (JSON), versão, criado/atualizado/cancelado em. **Não edite as colunas ID, Itens (JSON) e Versão.** |
| `Itens` | Uma linha por produto, refeita automaticamente a cada gravação a partir da aba `Pedidos`, para análise. Alterações à mão nela são descartadas. |

As abas e os cabeçalhos são criados pelo próprio site no primeiro salvamento.

### Configuração (uma vez)

1. No [Console do Google Cloud](https://console.cloud.google.com/), no mesmo projeto do cliente OAuth: **APIs e serviços → Biblioteca → Google Sheets API → Ativar**.
2. Em **Google Auth Platform → Acesso a dados** (tela de consentimento), adicione o escopo `https://www.googleapis.com/auth/spreadsheets`. Mantenha o app em modo de teste, com as pessoas que usam o site cadastradas como usuários de teste.
3. No Google Drive, crie uma planilha vazia chamada "Pedidos Amipet" e compartilhe como **Editor** com quem salva pedidos.
4. Copie o ID da planilha (trecho entre `/d/` e `/edit` no link) para `planilhaPedidosId` em `js/config.js`.
5. Cada pessoa clica em **Entrar com Google** de novo e aceita a nova permissão.

Dados enviados ao Google (somente para essa planilha): nº e data do pedido, cliente (nome, CNPJ, aba), itens (quantidade, PLU, código de barras, descrição, variação, preço usado, preço da tabela, subtotal), total, status, versão e datas de criação, alteração e cancelamento.

### Backup e recuperação

- **Histórico de versões** do Google Sheets (Arquivo → Histórico de versões) permite ver e restaurar qualquer momento anterior.
- **Exportar**: Arquivo → Fazer download → Microsoft Excel (.xlsx) ou CSV. Recomendo um download semanal guardado fora do Drive.
- **Cópia**: Arquivo → Fazer uma cópia gera uma cópia completa a qualquer momento.
- Se a aba `Itens` for apagada ou alterada, o botão **Atualizar aba Itens** (na aba Pedidos salvos) a refaz a partir da aba `Pedidos`.

## Tecnologia

HTML, CSS e JavaScript puros, sem build e sem dependências. O login usa o Google Identity Services.

| Caminho | Conteúdo |
|---|---|
| `index.html` | Estrutura da tela |
| `css/` | Visual da tela e da impressão |
| `js/config.js` | Configuração do site |
| `js/planilha.js` | Leitura do arquivo `.xlsx` |
| `js/fonte-dados.js` | Login Google e download da planilha do Drive |
| `js/pedidos.js` | Gravação e leitura da planilha de pedidos (Google Sheets) |
| `js/app.js` | Interpretação do pedido, conferência, salvamento, consulta e impressão |
| `assets/` | Fontes e imagens da marca |

## Rodar no computador

Na pasta do projeto, rode `python -m http.server 8000` e abra <http://localhost:8000>. O login Google só funciona em endereços cadastrados no cliente OAuth (por exemplo, `http://localhost:8000`).

## Segurança

- O site não tem banco de dados nem servidor próprio, então ataques como SQL Injection não têm onde agir. Os pedidos ficam numa planilha Google; quem pode vê-los ou alterá-los é quem tem acesso a ela no Drive.
- O texto colado do WhatsApp e os dados da planilha são sempre exibidos como texto, nunca como código.
- Uma Content-Security-Policy no `index.html` só permite scripts do próprio site e do login do Google.
- O acesso ao Google Drive é somente leitura. A permissão de planilhas é usada só para a planilha de pedidos configurada. O acesso fica guardado apenas na aba aberta do navegador.
- Os valores em `js/config.js` não são senhas. Não coloque senhas nem chaves secretas no código.

## Publicar

Funciona como site estático no GitHub Pages, na Vercel ou na Netlify, publicando a raiz do projeto, sem comando de build.
