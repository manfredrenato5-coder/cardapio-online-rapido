# Etapas da construção

**Objetivo:** cardápio digital por mesa, para várias lojas, com Netlify (telas) e Supabase (dados).
**Base:** [plano.md](plano.md). **Tecnologia:** React, Vite, TypeScript, Supabase.

## Combinado na conversa depois do plano
- O QR Code abre direto no cardápio, sem tela antes.
- Comidas primeiro, bebidas depois, na mesma página.
- Mais espaço e letra maior no celular.
- O dono define o nome da pizzaria, que aparece no topo do cardápio.
- Link do cardápio online, sem mesa: o pedido chega como "Online", com nome e WhatsApp.
- Andamento: o balcão toca em Confirmar pedido e depois em Levar até a mesa, que finaliza. O cliente vê cada passo.
- Sem login. Sequência da venda: digitar o nome, criar a loja, montar o cardápio, gerar os QR Codes.

## Etapas
1. **Banco** (`supabase/migrations/`): tabelas, regras de acesso, `get_menu` e `place_order`. Teste em `tests/banco.test.ts`.
2. **Dados** (`src/api.ts`, `src/supabase.ts`, `src/demo.ts`): uma interface, duas versões. A demo só existe em desenvolvimento.
3. **Cardápio** (`src/Menu.tsx`): `/m/código`.
4. **Loja e nosso painel** (`src/Loja.tsx`, `src/Pedidos.tsx`, `src/Cardapio.tsx`, `src/QrCodes.tsx`, `src/Painel.tsx`): entrada pelo link, sem login.
5. **Publicação:** `netlify.toml` e `README.md`.

## O que mais pode dar errado, e o que o sistema faz
- Toque duplo ou internet caindo no envio: o pedido leva um número único e não duplica.
- Preço mudou ou produto saiu com o cardápio aberto: avisa, atualiza e não envia com valor errado.
- Alguém tenta mandar quantidade ou preço falso: o banco recusa.
- Uma loja tenta ler ou mudar outra: o banco bloqueia, porque cada link só abre a própria loja.
- Balcão toca em Concluir sem querer: aparece "Desfazer".
