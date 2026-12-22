# Cardápio digital por mesa

O cliente escaneia o QR Code da mesa, escolhe e pede. O pedido aparece na hora na loja.
Não há login nem senha: o endereço de cada loja é longo e só a loja conhece.

| Endereço | Quem usa |
|---|---|
| `/painel/chave-secreta` | Nós: digita o nome da pizzaria e cria a loja |
| `/loja/chave-secreta` | A loja: cardápio, QR Codes e pedidos |
| `/m/código` | O cliente, pelo QR Code da mesa ou pelo link do cardápio online |

## Testar neste computador

```powershell
npm run dev
```

Abra http://localhost:5173/painel/demo. Sem as chaves do Supabase, o sistema usa dados de exemplo, guardados só no navegador.

## Publicar

O passo a passo está em [PUBLICAR.md](PUBLICAR.md), escrito para uma IA seguir.

## Vender para uma loja
1. Abra o nosso painel, digite o nome da pizzaria e toque em **Criar loja**.
2. Adicione os produtos do cardápio. Ali também fica **Copiar link do cardápio online**, para quem pede de longe.
3. Toque em **Cardápio pronto, ver QR Codes** e imprima.
4. Toque em **Tudo pronto, abrir pedidos** no computador do balcão e salve a página nos favoritos.

## Se alguém de fora descobrir o endereço de uma loja
Quem abre esse endereço vê os pedidos e muda o cardápio. Para trocar, rode no **SQL Editor** do Supabase, com o nome da loja:

```sql
update public.stores set key = public.new_secret() where name = 'Papa Pizza';
```

O endereço antigo para na hora. Abra a loja de novo pelo nosso painel. Os QR Codes das mesas continuam valendo.

## Testes

```powershell
npm test
```

Rodam o arquivo do banco em um Postgres de verdade, em memória, com as partes próprias do Supabase imitadas.
Fotos antigas, trocadas ou de produtos excluídos, continuam guardadas no Supabase.
