# Para a IA: colocar este projeto no ar

Ajude a pessoa a publicar este sistema no **Supabase** (banco) e na **Netlify** (site). Ela já tem conta nos dois. Use português simples, um passo por vez.

O código está pronto. **Não mude telas, não adicione login e não crie outras variáveis.** São só duas:

| Variável | Valor |
|---|---|
| `VITE_SUPABASE_URL` | URL do projeto no Supabase (`https://xxxx.supabase.co`) |
| `VITE_SUPABASE_KEY` | Chave **publishable** (`sb_publishable_...`) |

**Nunca** use a chave `secret` ou `service_role`: ela daria acesso total ao banco para qualquer visitante.

## 1. Supabase
1. Crie um projeto **novo**, na região de São Paulo.
2. No **SQL Editor**, cole todo o arquivo `supabase/migrations/001_cardapio.sql` e execute **uma vez só**.
3. O resultado é uma linha `/painel/...`. **Peça para a pessoa guardar: é a entrada secreta para criar lojas.** Não salve em arquivo do projeto. Para ver de novo: `select '/painel/' || key from public.panel;`
4. No botão **Connect**, ou em **Settings > API Keys**, copie a URL e a chave publishable.

## 2. Netlify
1. Importe este repositório do GitHub. Os comandos já estão no `netlify.toml`. Se o repositório não aparecer, o dono precisa dar acesso a esta conta do GitHub.
2. Cadastre as duas variáveis, **sem** marcar como secretas (*secret*): elas aparecem no site por natureza, e a Netlify pode barrar a publicação.
3. Publique. Se as variáveis entraram depois, publique de novo.
4. Escolha o endereço final **antes de imprimir QR Codes**. Se ele mudar, os impressos param.

## 3. Testar
Este sistema ainda não rodou em um Supabase real, então faça tudo, com um computador e um celular na internet móvel:

- [ ] `https://SITE/painel/...` abre, e criar a loja `Teste` cai no cardápio.
- [ ] Adicionar um produto **com foto**. A foto aparece.
- [ ] Abrir **Pedidos** no computador e ler o QR Code da mesa 3 com o celular. O pedido aparece em poucos segundos como **Mesa 3**.
- [ ] **Confirmar pedido** e depois **Levar até a mesa**: o celular mostra "foi para a cozinha" e "está indo até você".
- [ ] **Copiar link do cardápio online**, abrir no celular e pedir. Aparece como **Online**, com nome e WhatsApp.
- [ ] Atualizar a página da loja não dá erro 404.

Depois, apague a loja de teste no SQL Editor: `delete from public.stores where name = 'Teste';`

## Se der problema

| O que acontece | O que ver |
|---|---|
| "Site ainda não configurado" | Faltam as variáveis, ou falta publicar de novo depois delas. |
| "Não deu para abrir" | URL ou chave errada, ou projeto do Supabase pausado. |
| "Página não encontrada" no painel | Endereço `/painel/...` incompleto. |
| Pedido demora uns 15 segundos | Em **Realtime > Settings**, ligue **Allow public access**. |
| Foto não salva | Em **Storage**, confira se existe o bucket público `fotos`. |

## Avise a pessoa
- No plano grátis, o Supabase pausa após 1 semana sem uso e não faz backup automático.
- Na Netlify grátis, se os créditos do mês acabarem, o site para. Cada publicação gasta créditos.
