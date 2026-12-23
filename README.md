# Gerador de Pedidos Amipet

Ferramenta interna para montar pedidos de clientes de atacado a partir do texto copiado do WhatsApp. O site lê cada linha do pedido, encontra o produto na tabela de preços do cliente, mostra o que precisa de conferência, salva o pedido numa planilha Google e gera a folha para imprimir ou salvar em PDF.

O site tem três abas:

| Aba | Para que serve |
|---|---|
| **Pedido** | Montar, conferir, salvar e imprimir um pedido |
| **Pedidos salvos** | Consultar, abrir, alterar e cancelar pedidos já gravados |
| **Cupom** | Imprimir o banner de desconto de um produto do varejo |

## Como funciona

1. Quem usa clica em **Entrar com Google**, com uma conta que tenha acesso à tabela de preços. Não há outra forma de carregar a tabela: o site não aceita arquivos enviados pelo usuário.
2. Informa o cliente pelo CNPJ (com ou sem pontuação) ou por parte do nome.
3. Cola o texto do pedido, um produto por linha, e clica em **Ler pedido** (ou Ctrl + Enter). Também dá para bipar ou digitar o código de barras e a quantidade.
4. Confere os itens. Item certo fica resumido em uma linha e abre ao tocar, para alterar quantidade, preço ou produto. O que não foi identificado com certeza fica pendente até ser resolvido.
5. Sem pendências, clica em **Salvar pedido**. O pedido vai para a planilha Google "Pedidos Amipet".
6. Só depois de salvo, clica em **Imprimir ou PDF**. Se o pedido mudar, é preciso salvar de novo antes de imprimir.

No celular, uma barra fixa no rodapé mostra o total e o próximo passo: ler, ver pendência, salvar ou imprimir.

O site não tem servidor próprio. A tabela de preços é lida no navegador e nunca é alterada; os pedidos ficam numa planilha separada. Sem uma conta com acesso, o site não mostra nenhum preço.

### Impressão

O pedido sai em **A4 vertical**, em via única, com quantas páginas forem necessárias. A folha serve para a separação: tem uma caixa para marcar cada item, a contagem de itens e unidades e o código de barras. A identificação do pedido se repete no topo de cada página, e o rodapé mostra "Página X de Y" nos navegadores que aceitam esse recurso.

Para gerar o PDF, escolha **Salvar como PDF** em "Destino". Para manter as cores, ative "Gráficos de plano de fundo".

### Sair

O botão **Sair** encerra o acesso neste navegador e recarrega a página, para não deixar preços nem pedidos na tela. Também apaga o último produto do cupom guardado no navegador. O próximo login pergunta qual conta usar. Outros computadores com a mesma conta não são afetados.

## Pedidos salvos

- A lista tem filtros combináveis: cliente (nome ou CNPJ), produto (nome, PLU ou código de barras), nº do pedido (ex.: `125` encontra `000125`) ou começo do ID, período e situação. **Limpar filtros** volta a mostrar todos.
- Cada pedido recebe, na primeira gravação, um **nº sequencial** de 6 dígitos (`000001` até `999999`) e um **ID** interno (UUID). Nenhum dos dois é digitado e nenhum muda depois. Se duas pessoas salvarem pedidos novos no mesmo instante e os dois pegarem o mesmo número, o que ficou na linha de baixo recebe o próximo número livre antes de a impressão ser liberada.
- **Não altere nem apague linhas da aba `Pedidos`**: o próximo número é calculado a partir do maior número existente nela.
- **Abrir** carrega o pedido na aba Pedido, com os preços gravados, inclusive os alterados à mão. Ao salvar, a mesma linha da planilha é atualizada e a versão sobe.
- Pedidos salvos **não são apagados**: **Cancelar pedido** marca como "Cancelado". Pedido cancelado não pode ser editado nem impresso. Um pedido ainda não salvo pode ser descartado com **Limpar tudo**.
- A linha é sempre localizada pelo ID e conferida logo antes da gravação. Se o pedido foi alterado por outra pessoa depois de aberto, nada é gravado e o site avisa.

### Planilha "Pedidos Amipet"

| Aba | Conteúdo |
|---|---|
| `Pedidos` | Uma linha por pedido (fonte oficial): ID, nº, data, status, cliente, CNPJ, aba, qtd. de itens, total, produtos (texto), itens (JSON), versão, criado/atualizado/cancelado em. **Não edite as colunas ID, Itens (JSON) e Versão.** |
| `Itens` | Uma linha por produto, refeita automaticamente a cada gravação a partir da aba `Pedidos`, para análise. Alterações à mão nela são descartadas. |

As abas e os cabeçalhos são criados pelo próprio site no primeiro uso.

Dados gravados nessa planilha: nº e data do pedido, cliente (nome, CNPJ, aba), itens (quantidade, PLU, código de barras, descrição, variação, preço usado, preço da tabela, subtotal), total, status, versão e datas de criação, alteração e cancelamento.

### Backup e recuperação

- **Histórico de versões** do Google Sheets (Arquivo → Histórico de versões) permite ver e restaurar versões anteriores.
- **Exportar**: Arquivo → Fazer download → Microsoft Excel (.xlsx) ou CSV. Recomendado: um download semanal guardado fora do Drive.
- **Cópia**: Arquivo → Fazer uma cópia gera uma cópia completa a qualquer momento.
- Se a aba `Itens` for apagada ou alterada, o botão **Refazer aba Itens** (em Pedidos salvos) a refaz a partir da aba `Pedidos`.

## Cupom

- Bipe o código de barras ou busque pelo nome. O banner mostra o preço original e os preços com 10%, 15% e 20% de desconto.
- **Editar textos** libera os textos do banner. Eles ficam guardados só naquele navegador; mudar um texto não muda o cálculo dos descontos.
- **Imprimir ou PDF** sai em **A4 horizontal**, uma folha.
- Os produtos vêm de outra planilha Google, "produtos", lida com o mesmo login e apenas para leitura. Quem usa precisa de acesso de Leitor a ela.

## Configuração (uma vez)

### Login Google

1. No [Console do Google Cloud](https://console.cloud.google.com/), em **APIs e serviços → Biblioteca**, ative a **Google Drive API** e a **Google Sheets API**.
2. Crie um cliente OAuth do tipo **Aplicativo da Web** e cadastre os endereços do site em **Origens JavaScript autorizadas**. O site não usa a chave secreta do cliente: não a coloque no código.
3. Em **Google Auth Platform → Acesso a dados**, adicione os escopos `https://www.googleapis.com/auth/drive.readonly` e `https://www.googleapis.com/auth/spreadsheets`. Mantenha o app em modo de teste, com as pessoas que usam o site cadastradas como usuários de teste.

### Planilhas

1. No Google Drive, crie uma planilha vazia chamada "Pedidos Amipet" e compartilhe como **Editor** com quem salva pedidos.
2. Compartilhe a tabela de preços e a planilha "produtos" como **Leitor** com quem usa o site.
3. Deixe as três planilhas em acesso **Restrito**, nunca "Qualquer pessoa com o link".

### `js/config.js`

| Campo | O que colocar |
|---|---|
| `arquivoId` | ID da tabela de preços (trecho entre `/d/` e `/edit` no link) |
| `googleClientId` | ID do cliente OAuth |
| `planilhaPedidosId` | ID da planilha "Pedidos Amipet" |
| `cupomPlanilhaId` | ID da planilha "produtos" |
| `cupomAbaGid` | Número depois de `gid=` no link da aba de produtos |

## Tecnologia

HTML, CSS e JavaScript puros, sem build e sem instalação de pacotes. O login usa o Google Identity Services. A única biblioteca incluída é a `qrcode-generator` (licença MIT), em `js/vendor/`.

| Caminho | Conteúdo |
|---|---|
| `index.html` | Estrutura da tela |
| `css/style.css` | Visual da tela e impressão do pedido |
| `css/cupom.css` | Visual e impressão do cupom |
| `js/config.js` | Configuração do site |
| `js/planilha.js` | Leitura do arquivo `.xlsx` |
| `js/fonte-dados.js` | Login Google e download da tabela de preços |
| `js/pedidos.js` | Gravação e leitura da planilha de pedidos |
| `js/app.js` | Leitura do pedido, conferência, salvamento, consulta e impressão |
| `js/cupom.js` | Aba Cupom |
| `js/vendor/` | Gerador de QR Code |
| `assets/` | Fontes e imagens da marca |
| `antigo/` | Versão anterior do site, guardada para consulta |

## Rodar no computador

Na pasta do projeto, rode `python -m http.server 8000` e abra <http://localhost:8000>. O login Google só funciona em endereços cadastrados no cliente OAuth (por exemplo, `http://localhost:8000`).

## Publicar

Funciona como site estático no GitHub Pages, na Vercel ou na Netlify, publicando a raiz do projeto, sem comando de build.

Ao mudar algo em `css/` ou `js/`, troque o número depois de `?v=` em **todas** as linhas do `index.html` que o usam (ex.: `?v=AAAAMMDD-1`). Sem isso, o navegador pode continuar usando o arquivo antigo.

## Segurança

- **Este repositório é publicado.** Não coloque nele senhas, chaves secretas, planilhas, pedidos reais, CNPJs de clientes nem capturas de tela com preços.
- Os valores em `js/config.js` são identificadores, não senhas, e ficam visíveis para quem abre o site. Quem protege os dados é o compartilhamento de cada planilha no Google Drive.
- O site pede ao Google leitura do Drive e acesso a planilhas. Ele lê a tabela de preços e a planilha "produtos" e só grava na planilha de pedidos configurada.
- O acesso do Google vale cerca de 1 hora e fica guardado apenas na aba aberta do navegador. O último produto do cupom, com o preço, fica guardado no navegador até alguém clicar em **Sair**. Os textos editados do banner continuam guardados.
- O texto colado do WhatsApp e os dados das planilhas são sempre exibidos como texto, nunca como código.
- Uma Content-Security-Policy no `index.html` só permite scripts do próprio site e do login do Google.
