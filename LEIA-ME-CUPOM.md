# Aba "Cupom de desconto" no Gerador de Pedidos

Esta pasta é o site completo (versão oficial: pedidos salvos + correção do CNPJ + impressão vertical) com uma terceira aba, **Cupom de desconto**, que veio do projeto `cupom-amipet`. Nada mudou nas abas de pedido.

## O que a aba faz

- Bipar o código de barras (ou digitar e teclar Enter) ou pesquisar pelo nome.
- Mostra De / Por com 10%, e os valores com 15% (acima de R$ 300) e 20% (acima de R$ 1.000).
- **Editar textos** libera os selos e textos do banner; ficam guardados neste navegador.
- **Imprimir / Salvar PDF** sai em **A4 paisagem**, uma folha. O pedido continua saindo em A4 vertical.

## De onde vêm os produtos

- Planilha Google **produtos** (aba `gid=902317033`, colunas Código de Barras, Descrição Completa e Venda), lida com o **mesmo login Google** do site, só para leitura, pela Google Sheets API.
- Configuração em `js/config.js`: `cupomPlanilhaId` e `cupomAbaGid`.
- Quem usa precisa ter acesso (Leitor basta) à planilha **produtos**. Hoje ela pertence à conta do escritório.
- O site **não usa mais o CSV publicado na web**. Depois que esta versão estiver no ar, dá para despublicar a planilha (Arquivo › Compartilhar › Publicar na web › Interromper publicação). Isso é decisão sua; o site não muda nada na planilha.

## Arquivos novos ou alterados

| Arquivo | Mudança |
|---|---|
| `index.html` | Botão da aba e o bloco `#cupom`; inclui `css/cupom.css`, `js/vendor/qrcode.js` e `js/cupom.js`. |
| `css/cupom.css` | Estilos do banner, todos presos a `#cupom`, e a impressão A4 paisagem (página nomeada `cupom`). |
| `js/cupom.js` | Leitura da planilha, busca, cálculo, edição de textos, QR Code e impressão. |
| `js/vendor/qrcode.js` | Gerador de QR Code (qrcode-generator 2.0.4, licença MIT), local porque o site só executa scripts próprios. |
| `js/config.js` | `cupomPlanilhaId` e `cupomAbaGid`. |
| `js/app.js` | `mostrarAba` passou a aceitar a terceira aba; depois do login, a aba do cupom recarrega os produtos. |

O visual ainda será revisado com o /impeccable.
