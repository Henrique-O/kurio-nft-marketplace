# Arquitetura

## Visão geral

```
┌──────────── Navegador ─────────────────────────────────────────────────────┐
│  UI (React + shadcn/ui + Tailwind)                                         │
│    │ hooks                                                                 │
│  TanStack Query (cache por recurso/usuário) ◄── lib/realtime.ts (socket)   │
│    │ api/endpoints.ts                               ▲  nft.updated          │
│  Axios (api/client.ts: auth, guest id, erros)       │  order.updated        │
│    │ HTTP /api/*                                    │ socket.io-client      │
│ ═══╪══════════════ camada de rede ══════════════════╪══════════════════════ │
│  MSW (Service Worker)  ──► mocks/handlers/*    mocks/realtime.ts (ws.link)  │
│                               │                      ▲                      │
│                         mocks/db.ts (estado + localStorage) ── onDbChange ──┘
└────────────────────────────────────────────────────────────────────────────┘
```

- **Componentes e hooks não contêm dados fictícios.** Toda resposta vem da rede, ou seja, do MSW. A interface não distingue mock de API real.
- **`src/api/contracts.ts`** é a fonte única dos tipos de transporte (REST e eventos). Ele é compartilhado entre a interface, a camada de estado e os mocks.
- **O banco simulado (`mocks/db.ts`)** mantém catálogo, favoritos, carrinho, cotações, pedidos, perfil e carteiras de forma consistente. Toda alteração de preço, estoque ou pedido passa por ele e notifica o servidor Socket.IO simulado, então REST e eventos nunca divergem.

## Rotas (TanStack Router)

| Rota | Tela | Observações |
| --- | --- | --- |
| `/` | Início + catálogo | Search params validados: `q`, `collections[]`, `networks[]`, `minPrice`, `maxPrice`, `sort`, `tab`, `page` |
| `/nft/$nftId` | Detalhe | Loader faz prefetch (não bloqueia; o componente mostra skeleton). 404 do recurso tratado |
| `/carrinho` | Carrinho | Funciona para visitante |
| `/entrar`, `/cadastro` | Login, cadastro | Diálogo sobre a home no desktop, tela cheia no mobile. `redirect` só aceita caminhos internos |
| `/pagamento` | Checkout | Privada |
| `/pedido/$orderId` | Pendente, confirmado ou recusado | Privada; 403/404 tratados |
| `/perfil`, `/perfil/carteiras`, `/perfil/favoritos` | Conta | Privadas |
| `*` | 404 | |

As rotas privadas ficam sob uma rota de layout (`id: 'auth'`) cujo `beforeLoad` redireciona para `/entrar?redirect=<href>`. As páginas são carregadas sob demanda (`lazyRouteComponent`), menos a home, que vai no bundle inicial para não somar um salto de rede ao LCP.

**Estado na URL:** filtros, busca, ordenação e página do catálogo vivem só na URL. Alterar qualquer filtro reinicia a paginação (`page` é removido). A busca do mobile usa debounce e `replace` para não poluir o histórico. Valores inválidos são descartados por `validateCatalogSearch`.

## Contratos REST

Base `/api`. Erros seguem sempre o formato `{ error: { code, message, fields?, details? } }`.

| Método e rota | Descrição | Erros relevantes |
| --- | --- | --- |
| `POST /auth/register` | `{username,email,password}` → `SessionResponse` (mescla o carrinho do visitante) | 422 `VALIDATION_ERROR`, 409 `EMAIL_TAKEN`/`USERNAME_TAKEN` |
| `POST /auth/login` | `{email,password}` → `SessionResponse` | 422, 401 `INVALID_CREDENTIALS` |
| `GET /auth/session` | Sessão atual | 401 `SESSION_EXPIRED` |
| `POST /auth/logout` | Encerra o token | — |
| `GET /nfts` | Listagem: `q, collections, networks, minPrice, maxPrice, sort, tab, page, pageSize` → `CatalogResponse` (itens, total, páginas, facetas) | 422 (faixa de preço), 503 `TRANSIENT_FAILURE` |
| `GET /nfts/featured` | Destaques (hero e oferta) | |
| `GET /nfts/:id` | `NftDetail` (edições, estoque, limite por pedido, versão) | 404 `NOT_FOUND` |
| `GET/PUT/DELETE /favorites[/:nftId]` | Favoritos do usuário | 401, 404, 500 |
| `GET /cart` | Carrinho do dono (usuário ou `X-Guest-Id`) com resumo calculado no servidor | |
| `POST /cart/items` | `{nftId, editionId, quantity}` | 409 `AVAILABILITY_CONFLICT`, 409 `QUANTITY_LIMIT` |
| `PATCH/DELETE /cart/items/:nftId/:editionId` | Altera ou remove | 404, 409 |
| `PUT/DELETE /cart/coupon` | Aplica ou remove cupom | 422 `COUPON_INVALID`/`COUPON_EXPIRED` |
| `POST /quote` | Cotação do carrinho (preços atuais, cupom, taxa, total, `issues`, validade de 10 min) | 401, 422 (carrinho vazio) |
| `POST /orders` | Header `Idempotency-Key` + `{quoteId, walletId, provider, network, collector}` → `Order` (`pending`) | 409 `QUOTE_OUTDATED` (com `details.quote` novo), 409 `AVAILABILITY_CONFLICT`, 409 `IDEMPOTENCY_CONFLICT`, 409 `WALLET_DISCONNECTED`, 422 |
| `GET /orders/:id` | Estado e recibo (snapshot) | 403 `FORBIDDEN`, 404 |
| `GET/PATCH /profile` | Dados do perfil | 422, 409 `EMAIL_TAKEN` |
| `POST/DELETE /profile/avatar` | Upload simulado (data URL ≤ 300 KB, PNG/JPG/WebP) | 422 |
| `POST /profile/password` | `{currentPassword,newPassword}` | 422 |
| `GET /wallets`, `PUT /wallets/:slot` | Carteira principal e secundária | 422, 409 |
| `POST /wallets/:id/connect` e `/disconnect` | Conexão simulada da carteira | 409 `WALLET_REJECTED` |

**Valores em ETH** trafegam sempre como string decimal. Todos os cálculos (subtotal, desconto, taxa e total) usam `big.js` no servidor simulado, e a interface só formata (`lib/money.ts`, de 2 a 6 casas). Quantidades são inteiras e validadas.

**Idempotência:** a chave é por usuário. A mesma chave com o mesmo conteúdo (`quoteId`, carteira, provedor e rede) devolve o mesmo pedido, com status 200. A mesma chave com conteúdo diferente gera 409 `IDEMPOTENCY_CONFLICT`.

## Eventos (Socket.IO)

Conexão em `wss://realtime.kurio.test` (transporte websocket). Depois de conectar, o cliente emite `session:join { token }`, e o servidor associa a conexão ao usuário. No logout, emite `session:leave`.

Envelope comum:

```ts
{ eventId: string, type, resource: { type: 'nft' | 'order', id }, version: number, occurredAt, userId?, data }
```

| Evento | `data` | Destino |
| --- | --- | --- |
| `nft.updated` | `{ nftId, price, available, editions[] }` | Todas as conexões |
| `order.updated` | `{ orderId, status, txHash, rejectionReason }` | Só as conexões do dono do pedido (`userId`) |

Regras do cliente (`lib/realtime.ts`):

- **Deduplicação** por `eventId`: um conjunto com os últimos 500 eventos.
- **Ordenação:** cada recurso guarda a maior versão conhecida, combinando a vista no socket e a do cache REST. Eventos com `version ≤ conhecida` são descartados, então nenhum estado regride e nenhum efeito é aplicado duas vezes.
- **Isolamento:** `order.updated` só é aplicado se `userId` for o do usuário atual. Pedidos confirmados ou recusados são terminais.
- **Reconciliação:** a cada reconexão, invalida os recursos ativos (`nfts`, `cart`, pedidos do usuário), porque eventos podem ter sido perdidos enquanto a conexão estava fora.
- **Ciclo de vida:** o socket é criado uma vez (import tardio de `socket.io-client`). Na troca de sessão, a identidade é atualizada e o estado de deduplicação de pedidos é limpo. `stop()` remove todos os listeners.

### Transporte nos mocks e limitações

O servidor é um `ws.link('wss://realtime.kurio.test/*')` do MSW com `@mswjs/socket.io-binding`, que codifica e decodifica os pacotes Engine.IO/Socket.IO. Pontos de atenção:

- O MSW remove o prefixo `/socket.io/` ao comparar a URL, por isso o padrão é `/*`.
- A binding faz o handshake (`0{...}`/`40`), mas não envia pings. O servidor simulado manda `2` a cada 20 s para o cliente não desconectar por timeout.
- Não há suporte a namespaces, salas ou ack. Tudo usa o namespace `/` e o roteamento por usuário é feito no próprio servidor simulado.
- O `socket.io-client` captura `WebSocket` quando o módulo é avaliado. Por isso ele é importado depois que os mocks iniciam (`mocksReady`).
- Webviews que impedem a interceptação de `WebSocket` não recebem eventos. A interface mostra "Tempo real indisponível" e segue funcionando via REST, inclusive com consulta periódica do pedido pendente.

## Estado e cache (TanStack Query)

| Chave | Dados | Política |
| --- | --- | --- |
| `['nfts','list',params]` | Catálogo | `staleTime` 30 s, `keepPreviousData` (resultado anterior esmaecido durante a troca) |
| `['nfts','detail',id]`, `['nfts','featured']` | Detalhe e destaques | `staleTime` 30 s. Eventos aplicam `setQueryData` respeitando a versão |
| `['cart', owner]` | Carrinho (`user:<id>` ou `guest:<id>`) | Mutations substituem pelo carrinho retornado. 409/404 refazem a busca. Eventos de itens no carrinho invalidam |
| `['user', id, 'favorites' \| 'profile' \| 'wallets' \| 'order', ...]` | Dados privados | Chaveados pelo usuário e removidos no logout, expiração ou troca |

- **Retries:** queries repetem até 2 vezes, com backoff exponencial de no máximo 3 s, e só em falhas transitórias (rede, timeout, 5xx). Mutations não repetem automaticamente. O pedido tem sua própria estratégia (idempotência e retentativa manual com a mesma chave).
- **Respostas obsoletas:** cada consulta tem a própria chave (parâmetros diferentes nunca sobrescrevem outros) e recebe o `AbortSignal` do Query, repassado ao Axios para cancelar requisições antigas. O teste 1 cobre isso com o cenário `out-of-order`.
- **Atualização otimista:** favoritar e desfavoritar fazem `onMutate` (cancela, salva o snapshot e escreve), `onError` (rollback e aviso) e `onSettled` (revalida).
- **Estados:** todas as telas tratam carregamento (skeletons), vazio, erro com nova tentativa, sucesso e atualização em segundo plano (`aria-busy` e opacidade).
- **Sincronização:** refetch ao focar a janela, invalidação após mutations e eventos, e reconciliação a cada conexão do socket, inclusive a primeira (fecha a janela entre a leitura REST inicial e a assinatura). Um evento que chega com uma leitura REST em andamento cancela e refaz essa leitura, para a resposta antiga não sobrescrever o valor novo.

## Sessão

- Token opaco em `localStorage` (`kurio:session`) com dados públicos do usuário. A senha nunca é guardada.
- O TTL da sessão é de 30 min no servidor simulado, e é o servidor que decide a expiração. Qualquer 401 de uma chamada autenticada encerra a sessão (`sessionStore.end('expired')`).
- **Expiração:** um aviso é exibido. Se a rota atual for privada, o app vai para `/entrar?redirect=<rota>&reason=expired`. O checkout salva um **rascunho** do formulário em `localStorage` por usuário, então depois do login o usuário volta ao pagamento com tudo preenchido.
- **Logout ou troca de usuário:** remove do cache todas as queries `['user', id]` e o carrinho do usuário, emite `session:leave` no socket e limpa a deduplicação de pedidos. Logout em outra aba é sincronizado pelo evento `storage`.
- Rotas privadas redirecionam já no `beforeLoad`, antes de qualquer requisição.

## Carrinho

- O carrinho fica **no servidor**, identificado pelo usuário autenticado ou pelo `X-Guest-Id` (UUID do visitante em `localStorage`). Por isso persiste após refresh.
- **Login ou cadastro** mesclam o carrinho do visitante no do usuário, respeitando estoque e limite por pedido.
- O servidor sempre recalcula o resumo (subtotal, desconto, taxa de rede de 0.016 ETH e total) com o preço atual. Cada linha traz `previousUnitPrice` quando o preço mudou desde que o cliente viu o item, e a interface mostra o aviso.
- Itens esgotados ou acima do disponível bloqueiam "Conectar e finalizar".
- Na confirmação, o servidor remove do carrinho **apenas os itens e quantidades comprados**. Se a compra falhar, os itens ficam.

## Checkout (cotação, revalidação e idempotência)

1. Ao abrir `/pagamento`, o formulário é preenchido com perfil + carteira principal (ou com o rascunho salvo), e uma **cotação** é criada (`POST /quote`).
2. Um `nft.updated` de um item da cotação aciona o aviso "valores alterados" e uma nova cotação.
3. "Confirmar compra" valida os campos, exige a carteira conectada e **revalida a cotação** antes de abrir a revisão. A revisão lista as diferenças em relação à cotação anterior e exige nova confirmação.
4. A confirmação envia `POST /orders` com a `Idempotency-Key` da tentativa. A tentativa (chave + payload exato) fica em `localStorage`:
   - **Clique repetido:** o botão é desabilitado e a mesma chave é usada, então só existe um pedido.
   - **Timeout ou erro de rede:** a mensagem informa que não haverá cobrança duplicada, e "Tentar novamente" reenvia o mesmo payload com a mesma chave, recuperando o mesmo pedido.
   - **Refresh** depois de uma tentativa sem resposta: aparece "Retomar pedido", que faz a mesma coisa.
   - **409 `QUOTE_OUTDATED`/`AVAILABILITY_CONFLICT`:** a nova cotação vem no erro, as mudanças são exibidas e a tentativa é descartada. A nova confirmação usa outra chave, porque o conteúdo mudou.
5. O pedido nasce `pending`. A tela `/pedido/$id` acompanha o status via socket, com consulta a cada 5 s enquanto estiver pendente. O recibo só aparece com `confirmed` e reproduz o **snapshot** do pedido (linhas, preços, cupom e taxas copiados da cotação). Mudanças posteriores no catálogo não alteram o recibo. O teste 6 cobre isso.
6. O mock agenda a liquidação do pedido em `settlements` com um horário (`settleAt`). Por isso um refresh ou uma queda de conexão não perde o pedido: ao reiniciar, os vencidos são liquidados e o restante é reagendado.

## Camada de mocks (MSW)

- Fica em `src/mocks/`: `fixtures.ts` (54 NFTs determinísticos, 2 usuários, cupons), `db.ts` (estado e regras), `handlers/` (REST), `realtime.ts` (Socket.IO), `config.ts` (cenários e PRNG determinístico para as latências) e `browser.ts` (inicialização e `window.__kurioMock`).
- É ativada por `VITE_ENABLE_MOCKS` (padrão `true`) e vem incluída no build de demonstração.
- A interface renderiza na hora. Os mocks começam depois da primeira pintura, e as requisições aguardam `mocksReady` (interceptor do Axios), sem nenhum caminho alternativo de negócio.
- **Fallback sem Service Worker:** se o registro falhar (webviews), a página recarrega uma vez com interceptação direta de fetch/XHR.
- O painel de cenários (`mocks/scenario-panel.tsx`) é uma ferramenta da demonstração e não faz parte do produto. Ele aciona o servidor simulado, e os eventos chegam à interface pelo socket.

## Interface, responsividade e acessibilidade

- Tokens de cor extraídos do Figma (`index.css`, `@theme`) e fonte **JetBrains Mono** servida localmente (400/700). Os componentes shadcn/ui foram reestilizados com esses tokens.
- Breakpoints validados em 390, 768 e 1440 px. Filtros viram drawer abaixo de 1024 px, e no mobile há barra inferior e barra fixa de compra no detalhe. O teste 11 verifica que não há overflow horizontal.
- **Skeletons** com shimmer no catálogo, no detalhe, no carrinho, na cotação e nos formulários. Eles têm as dimensões finais (sem CLS) e o shimmer é desligado com `prefers-reduced-motion`.
- **Acessibilidade:**
  - link "Pular para o conteúdo" e foco visível;
  - diálogos e drawers com foco preso e Escape (Radix);
  - labels e erros associados (`aria-describedby`, `aria-invalid`), com foco movido ao primeiro campo inválido;
  - `alt` em todas as imagens relevantes;
  - feedback de mutations e de tempo real por toasts (`aria-live`) e regiões `role="status"`;
  - estados que não dependem só de cor (rótulos "Esgotado", "Conectada", texto riscado com prefixo para leitor de tela);
  - alvos de toque de 24 px ou mais.

## Performance e Lighthouse

Otimizações aplicadas:

- Imagens do Figma (PNG de 2 MB) convertidas para WebP em 320/480/640/720/960 px com `srcset`/`sizes`, `width`/`height` fixos e `loading="lazy"` fora da dobra.
- As fontes são pré-carregadas (`<link rel="preload">`). O hero mostra um skeleton até `GET /nfts/featured` responder e só então renderiza a imagem do primeiro destaque, com `fetchpriority="high"`. O componente não tem nenhum destaque fixo no código: tudo vem da API. Essa escolha custa alguns pontos de LCP no mobile, porque a imagem só é descoberta depois da resposta.
- Code splitting por rota, com chunks separados para React, TanStack e mocks. `socket.io-client` é importado sob demanda. A validação de search params usa funções próprias em vez de uma biblioteca de schemas (-25 KB gzip no bundle inicial).
- Os mocks são carregados depois da primeira pintura, sem competir com os recursos críticos.
- `min-height` no `<main>` evita que o rodapé se desloque enquanto o conteúdo carrega (CLS 0).

**Resultado abaixo da meta:** Performance no **mobile: início = 87 e detalhe = 86** (meta 90; LCP ≈ 4,1–4,2 s simulado). Causa identificada nos relatórios (`lcp-breakdown`): nas duas páginas, a imagem do LCP só é conhecida depois da API (`GET /api/nfts/featured` no início e `GET /api/nfts/:id` no detalhe). Na demonstração, essa API é o MSW rodando no próprio navegador, cujo pacote (~165 KB gzip, entre MSW, interceptors e handlers) precisa ser baixado e executado antes da resposta. No 4G lento simulado (1,6 Mbps, CPU 4x), isso soma cerca de 1 s ao LCP.

O início já chegou a 93 pré-carregando a imagem do primeiro destaque e mostrando-a antes da resposta da API. Abri mão disso porque deixava um destaque fixo no componente, e o enunciado pede que os componentes não contenham respostas fictícias. A auditoria não usa nenhuma simplificação exclusiva: o build auditado é o mesmo do deploy. Com uma API real, o pacote do MSW sai do bundle. As demais combinações atingem as metas: desktop 99 e Accessibility/Best Practices/SEO 100 em todas.

## Desvios do Figma e decisões de UX

- **Assets:** as 4 imagens dos NFTs foram exportadas do arquivo do Figma (originais em `assets-src/`, com variantes WebP em `public/nfts/`). A ilustração "Thank you" da confirmação foi refeita em SVG. Os ícones de redes sociais são SVGs simples, porque o lucide não tem ícones de marca.
- **Contagens das coleções:** no Figma os números são ilustrativos. Aqui eles vêm das facetas da API e consideram os demais filtros ativos.
- **Login e cadastro:** seguem o Figma (diálogo sobre a home no desktop, tela cheia no mobile), mas também têm rotas próprias (`/entrar`, `/cadastro`) para permitir acesso direto e retorno ao fluxo.
- **Checkout:** os campos são os do Figma. Somei a seleção de carteiras cadastradas com conectar/desconectar (exigência do enunciado) e uma etapa de **revisão** em diálogo antes do envio. "Usar outra carteira?" alterna para a carteira secundária.
- **Ações fora do escopo** (Criadores, Aprenda, Central de ajuda, newsletter, login social, recuperação de senha, Atividade, Ofertas, Arquivos, Suporte, artigos do Diário): ficam visíveis como no layout, mas mostram "não está disponível nesta demonstração" em vez de simular sucesso. "Lista de interesse" virou a tela de favoritos.
- **Busca no desktop:** o ícone de lupa do cabeçalho abre um diálogo de busca. Acima do grid aparecem chips dos filtros ativos com "Limpar filtros", algo que não estava no layout.
- **Contraste:** o tom de texto secundário foi levemente clareado (`#9d8b7c`) para atingir 4.5:1.
- **Abas do catálogo** ("Todos", "Novos lançamentos", "Em alta") são filtros (`tab` na URL), implementados como botões com `aria-pressed`.
