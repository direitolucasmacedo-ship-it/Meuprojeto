# Sport Wave — App de vendas e gestão (iPhone)

App web instalável (PWA) para iPhone: abre em tela cheia, tem ícone próprio e funciona sem internet.
Não precisa de Mac, Xcode nem App Store.

## Como colocar no iPhone
1. Publique a pasta `sportwave/` em qualquer hospedagem com HTTPS (Vercel, Netlify, GitHub Pages).
2. Abra o endereço no **Safari** › **Compartilhar** › **Adicionar à Tela de Início**.

Para testar no computador: `cd sportwave && python3 -m http.server` e abra http://localhost:8000.

## O que tem
- **Início**: faturamento do mês x meta, vendas de hoje, ticket médio, lucro, a receber, alertas (atrasados, contas a pagar, estoque baixo, aniversariantes) e gráfico de 14 dias.
- **Vender (PDV)**: catálogo com busca e categorias, grade tamanho/cor, item avulso, cliente, canal (loja, Instagram, WhatsApp, site), entrega com frete, desconto em R$ ou %, cupom.
- **Pagamentos**: Pix (QR Code + copia e cola com o valor), dinheiro (troco), débito, crédito até 12x, link de pagamento, boleto e crediário com entrada.
  Calcula juros ao cliente (tabela Price, acima de N parcelas sem juros), taxa da maquininha por parcela, valor líquido e lucro da venda.
- **Vendas**: filtros por período e status, detalhes, recibo (compartilhar, WhatsApp, imprimir/PDF), envio com rastreio, cancelamento/devolução que devolve o estoque.
- **Produtos**: foto, SKU, categoria, custo, preço, promoção, margem e markup, grade de variações, entrada de mercadoria (pode virar conta a pagar), histórico de movimentações.
- **Clientes**: cadastro completo (CPF validado, CEP automático), histórico, total gasto, débito, aniversariantes, WhatsApp.
- **Financeiro**: contas a receber (crediário/boleto com multa e juros de atraso, cobrança pelo WhatsApp, repasses de cartão D+30), contas a pagar (recorrentes e parceladas), fluxo de caixa mensal e projeção de 30/60/90 dias.
- **Relatórios**: DRE simplificado (receita, taxas, CMV, despesas, lucro líquido), vendas por forma de pagamento, canal e categoria, mais vendidos, tamanhos, melhores clientes.
- **Cupons**, **Configurações** (loja, Pix, taxas, juros, metas) e **Backup** (exportar/restaurar JSON, planilhas CSV).

## Importante
- Os dados ficam **no próprio iPhone**. Faça backup toda semana (Mais › Backup).
- Um aparelho = um banco de dados. Para vários vendedores/aparelhos sincronizados seria preciso um servidor (próximo passo).
- O app **registra e calcula** os pagamentos; a cobrança no cartão continua sendo feita na maquininha/gateway.
