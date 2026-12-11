# Gerador de Pedidos Amipet

Ferramenta interna para montar pedidos de clientes de atacado a partir do texto copiado do WhatsApp. O site interpreta cada linha do pedido, encontra o produto na tabela de preços do cliente, mostra o que precisa de conferência e gera um pedido pronto para imprimir ou salvar em PDF.

## Como funciona

1. Quem usa entra com uma conta Google que tenha acesso à tabela de preços. Não há outra forma de carregar a tabela: o site não aceita arquivos enviados pelo usuário.
2. Escolhe o cliente pelo CNPJ ou pelo nome.
3. Cola o texto do pedido e clica em **Interpretar pedido**.
4. Confere os itens. O que não foi identificado com certeza fica pendente até ser resolvido.
5. Imprime ou salva em PDF (A4 horizontal).

A tabela é lida só no navegador e apenas para leitura. O site não tem servidor próprio, não guarda dados e não altera a planilha. Sem uma conta com acesso à planilha, o site não mostra nenhum preço.

## Tecnologia

HTML, CSS e JavaScript puros, sem build e sem dependências. O login usa o Google Identity Services.

| Caminho | Conteúdo |
|---|---|
| `index.html` | Estrutura da tela |
| `css/` | Visual da tela e da impressão |
| `js/config.js` | Configuração do site |
| `js/planilha.js` | Leitura do arquivo `.xlsx` |
| `js/fonte-dados.js` | Login Google e download da planilha do Drive |
| `js/app.js` | Interpretação do pedido, conferência e impressão |
| `assets/` | Fontes e imagens da marca |

## Rodar no computador

Na pasta do projeto, rode `python -m http.server 8000` e abra <http://localhost:8000>. O login Google só funciona em endereços cadastrados no cliente OAuth (por exemplo, `http://localhost:8000`).

## Segurança

- O site não tem banco de dados nem servidor, então ataques como SQL Injection não têm onde agir.
- O texto colado do WhatsApp e os dados da planilha são sempre exibidos como texto, nunca como código.
- Uma Content-Security-Policy no `index.html` só permite scripts do próprio site e do login do Google.
- O acesso ao Google Drive é somente leitura e fica guardado apenas na aba aberta do navegador.
- Os valores em `js/config.js` não são senhas. Não coloque senhas nem chaves secretas no código.

## Publicar

Funciona como site estático no GitHub Pages, na Vercel ou na Netlify, publicando a raiz do projeto, sem comando de build.
