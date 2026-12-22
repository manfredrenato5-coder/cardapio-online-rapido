# Plano: cardápio digital por mesa

22/12/2026

## O que é e por quê
O cliente escaneia o QR Code da mesa, escolhe e pede. O pedido aparece na hora no balcão, com o número da mesa. É para vender logo a restaurantes e pizzarias: simples, poucos cliques, fácil para qualquer pessoa.

**Dá errado se:** o cliente precisar de ajuda para pedir, ou se um pedido se perder.

## O que foi decidido
- Netlify para o site, Supabase para os dados, começando nos planos grátis.
- Um QR Code por mesa, que já identifica a mesa.
- Cadastro de produto com foto, nome e descrição.
- Mesmas funções do primeiro protótipo, com visual sofisticado e itens menores.
- Funcionar bem no celular e no computador.

## O que eu proponho (aprovar ou corrigir)
- **Visual:** o da segunda versão do protótipo.
- **Um sistema só para todas as lojas**, cada uma com login, cardápio e pedidos separados.
- Preço no produto, som quando chega pedido e botão Concluir.
- Quem cria a conta de cada loja somos nós. Não há cadastro aberto.
- Um login por loja, usado no balcão e pelo dono.

## Telas
| Endereço | Quem usa | Login |
|---|---|---|
| `/m/código-da-mesa` | Cliente: cardápio e pedido | Não |
| `/pedidos` | Balcão: pedidos do mais antigo ao mais novo | Sim |
| `/produtos` | Dono: produtos, mesas e impressão dos QR Codes | Sim |

## Como funciona
```
QR da mesa 2 → site na Netlify → Supabase grava o pedido
                                       ↓ em tempo real
                              balcão: "Mesa 2: 1 pizza"
```
- **Netlify** entrega só páginas prontas (React com Vite), sem servidor próprio. Isso gasta pouco do plano grátis.
- **Supabase** cuida de banco, login, fotos e aviso em tempo real.
- **Tabelas:** lojas, mesas, produtos, pedidos e itens do pedido.

## Cuidados
- O QR leva um código aleatório, não só "mesa 2", para ninguém adivinhar o endereço de outra mesa.
- O banco calcula o total com o preço cadastrado. O celular do cliente não define preço.
- Cada loja só enxerga os próprios dados, com regra no banco e teste para isso.
- O item do pedido guarda nome e preço do momento. Mudar o produto não altera pedido antigo.
- Tocar duas vezes em "Fazer pedido" não duplica. Se a internet falhar, o cliente vê o erro e o carrinho continua lá.
- Se a tela do balcão perder a conexão, avisa e busca os pedidos de novo ao voltar.
- O navegador só libera som depois de um toque. O balcão toca uma vez em "Ativar som" ao abrir a tela.
- As fotos são reduzidas antes do envio.

## Limites dos planos grátis (consultados em 22/12/2026)
**Netlify:** 300 créditos por mês. Cada publicação gasta 15, cada GB de tráfego gasta 20 e cada 10 mil acessos gastam 2. Se acabar, **todos os sites da conta param** até o mês seguinte ou até mudar de plano. Por isso, testar no computador e publicar pouco.

**Supabase:** 500 MB de banco, 1 GB de fotos, 5 GB de tráfego por mês e 200 conexões em tempo real ao mesmo tempo. Só o balcão usa tempo real. O projeto pausa após 1 semana sem uso e não tem backup automático.

**Recomendação:** testar e demonstrar no grátis. Antes de uma loja depender do sistema no dia a dia, passar o Supabase para um plano com backup e acompanhar os créditos da Netlify.

## Fora da primeira versão
Pagamento online, cadastro de cliente, estoque, relatórios, categorias, observação no item e domínio próprio.

## Caminhos considerados
1. **Um sistema para todas as lojas (recomendado):** uma correção vale para todos e loja nova é só um cadastro. Exige separar bem os dados. Um limite estourado afeta todas as lojas.
2. **Uma cópia por loja:** dados isolados, mas cada venda vira outro site e outro banco para manter. O Supabase grátis permite só dois projetos ativos.

## Pronto quando
- Um pedido feito num celular aparece no balcão, em outro aparelho, em poucos segundos e com a mesa certa.
- Uma loja não consegue ver nem mudar dados de outra.
- Os QR Codes impressos abrem a mesa certa em Android e iPhone.
- As telas funcionam no celular e no computador.

## Fontes
- [Netlify: planos por crédito](https://docs.netlify.com/manage/accounts-and-billing/billing/billing-for-credit-based-plans/credit-based-pricing-plans/)
- [Netlify: aplicações web e uso comercial](https://www.netlify.com/solutions/web-applications/)
- [Netlify: resposta do suporte sobre sites de clientes](https://answers.netlify.com/t/netlify-for-client-websites/4859)
- [Supabase: preços](https://supabase.com/pricing)
- [Supabase: limites de tempo real](https://supabase.com/docs/guides/realtime/limits)

## Atualização
A construção foi liberada em 22/12/2026. Mudanças pedidas depois deste plano estão em [etapas.md](etapas.md). O tipo comida ou bebida entrou na primeira versão.

**Sem login:** o que este plano diz sobre login não vale mais. Criamos a loja pelo nome no nosso painel, e o link secreto dela já dá acesso.
