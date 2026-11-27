# Kurio — Marketplace de NFTs

Solução do **Desafio Frontend da Jungle Gaming**: marketplace de NFTs em React + TypeScript, fiel ao layout do Figma, com fluxos completos de descoberta, compra e conta. A API REST e o servidor Socket.IO são simulados com **MSW**, dentro do navegador e com dados persistentes.

| Responsabilidade | Tecnologia |
| --- | --- |
| Interface | React 19 |
| Linguagem | TypeScript |
| Roteamento | TanStack Router (rotas, search params validados e rotas privadas) |
| Estado remoto | TanStack Query (consultas, mutations, cache, otimista com rollback) |
| Cliente HTTP | Axios (todas as chamadas REST) |
| Tempo real | Socket.IO (`socket.io-client`) + `@mswjs/socket.io-binding` |
| Estilização | Tailwind CSS v4 |
| Componentes | shadcn/ui (Radix), adaptados à identidade visual |
| Mocking | MSW 2 (REST + WebSocket) |
| E2E e regressão visual | Playwright |
| Auditoria | Lighthouse |

- **Aplicação publicada:** https://kurio-nft.netlify.app
- **Repositório:** https://github.com/Henrique-O/kurio-nft-marketplace

Detalhes de arquitetura, contratos e decisões estão em [ARCHITECTURE.md](ARCHITECTURE.md).

---

## Setup

Requisitos: **Node 20+** (testado com Node 22) e npm.

```bash
npm install
npx playwright install chromium   # navegador para os testes E2E e o Lighthouse
npm run dev                       # http://localhost:5173 (mocks ativos)
```

Não há backend: tudo roda a partir de um checkout limpo.

### Variáveis de ambiente

| Variável | Padrão | Descrição |
| --- | --- | --- |
| `VITE_ENABLE_MOCKS` | `true` | Ativa a camada de mocks (MSW REST + Socket.IO). Com `false`, a aplicação chama `/api` e `wss://realtime.kurio.test` de verdade. O build de demonstração usa o padrão (mocks ativos). |

Veja `.env.example`.

### Comandos

| Comando | O que faz |
| --- | --- |
| `npm run dev` | Desenvolvimento com mocks |
| `npm run build` | Verificação de tipos + build de produção (inclui os mocks) |
| `npm run preview` | Serve o build em `http://localhost:4173` |
| `npm run typecheck` | Verificação de tipos (`tsc -b`) |
| `npm run lint` | Lint (oxlint) |
| `npm run test:e2e` | Testes Playwright (gera o build e sobe o preview automaticamente) |
| `npm run test:e2e:update` | Atualiza as baselines de regressão visual |
| `npm run test:e2e:report` | Abre o relatório HTML do Playwright |
| `npm run lighthouse` | Auditoria Lighthouse (exige `npm run build` antes) |
| `npm run images` | Regera as variantes WebP a partir de `assets-src/` (exportados do Figma) |

---

## Credenciais fictícias

| Usuário | E-mail | Senha | Observações |
| --- | --- | --- | --- |
| Ana Lima | `colecionador@kurio.test` | `Kurio@123` | Carteira principal (MetaMask, conectada) e secundária "Reserva" (desconectada); 1 favorito |
| Bruno Costa | `segundo@kurio.test` | `Kurio@456` | Apenas carteira principal; sem favoritos |

Cupons: `KURIO10` (10%), `GENESIS20` (20%), `VERAO2025` (expirado). Qualquer outro código é inválido.

As senhas são guardadas como hash SHA-256 com salt no banco simulado. Nenhuma senha é guardada em texto puro, nem no cliente.

---

## Cenários simulados (seleção e reset)

Os mocks guardam o estado em `localStorage` (catálogo, carrinho, favoritos, perfil, carteiras, pedidos), então tudo sobrevive a um refresh. Há três formas de controlar a simulação:

1. **Pela URL:** `?scenario=<nome>` aplica um cenário e `?mockReset=1` restaura os dados iniciais. Os dois podem ser combinados, por exemplo `/?mockReset=1&scenario=slow`.
2. **Pelo painel de cenários:** botão com ícone de frasco no canto inferior direito (desktop) ou o link "Cenários simulados" no rodapé (mobile). Ele permite trocar o cenário, alterar preço/estoque, reenviar eventos duplicados ou antigos, derrubar e restaurar o socket, expirar sessões e resetar tudo.
3. **Pelo console ou pelos testes:** `window.__kurioMock` (`scenario()`, `reset()`, `setPrice()`, `setAvailability()`, `expireSessions()`, `realtime.*`, `orders()`).

| Cenário | Efeito |
| --- | --- |
| `default` | Sucesso, latência realista (80–240 ms, determinística) |
| `fast` | Latência mínima (usado nos testes) |
| `slow` | 2,2 s por requisição: mostra os skeletons |
| `variable` | Latência variável (100–1800 ms) |
| `out-of-order` | Listagens ímpares do catálogo respondem depois das seguintes |
| `empty` | Catálogo vazio |
| `catalog-error` | 3 respostas 503 seguidas no catálogo (esgota os retries), depois recupera |
| `offline` | Todas as chamadas REST falham na rede |
| `session-expired` | A próxima chamada autenticada responde 401 |
| `favorites-fail` | Favoritar ou desfavoritar responde 500 (rollback otimista) |
| `price-change` | O preço do 1º item muda logo após a revisão do pedido |
| `sold-out` | A edição do 1º item esgota logo após a revisão |
| `payment-declined` | O pagamento é recusado |
| `order-timeout` | O pedido é criado, mas a resposta chega depois do timeout do cliente (6 s) |
| `pending-long` | O pedido fica pendente por 20 s |
| `wallet-reject` | A conexão da carteira é recusada |

### Como reproduzir os fluxos de falha

- **Respostas fora de ordem:** `/?mockReset=1&scenario=out-of-order`. Marque rapidamente dois filtros: o resultado final é sempre o da última combinação.
- **Falha e nova tentativa:** `/?mockReset=1&scenario=catalog-error`. Aparece o erro com "Tentar novamente", que recupera.
- **Sessão expirada:** entre, aplique `session-expired` (ou use "Expirar sessões" no painel) e navegue para Perfil ou Pagamento. Você volta ao login e, depois de entrar, retorna ao ponto em que estava (o rascunho do checkout é preservado).
- **Favorito com falha:** cenário `favorites-fail`. O coração muda na hora, volta ao estado anterior e um aviso aparece.
- **Preço muda no checkout:** adicione um NFT, vá ao pagamento e, no painel, use "Alterar preço" com o ID dele (ex.: `nft-042`). Também dá para usar o cenário `price-change`. A cotação é refeita, a revisão mostra as diferenças e exige nova confirmação.
- **Edição esgotada:** cenário `sold-out`, ou "Esgotar edição" no painel.
- **Pagamento recusado:** cenário `payment-declined`. A tela de recusa aparece e os itens continuam no carrinho.
- **Timeout e idempotência:** cenário `order-timeout`. Depois de 6 s aparece "Tentar novamente", e a nova tentativa usa a mesma chave de idempotência e recupera o mesmo pedido. Recarregar a página também oferece "Retomar pedido".
- **Desconexão do socket:** no painel, "Derrubar socket" mostra o aviso "Tempo real indisponível". Altere um preço e use "Restaurar socket": a interface reconcilia com o REST e mostra o valor novo.
- **Eventos duplicados ou antigos:** "Reenviar último" e "Evento antigo" no painel. A interface não regride.
- **Pedido pendente:** cenário `pending-long`. Confirme a compra e recarregue a página: o status continua de onde parou, sem criar outra compra.
- **Carteira recusa a conexão:** cenário `wallet-reject`. No pagamento, clique em "Conectar" na carteira "Reserva".

---

## Testes E2E (Playwright)

```bash
npm run test:e2e
```

- Cada teste começa num contexto novo com `?mockReset=1&scenario=fast`, então o estado é isolado e determinístico.
- Projetos: **desktop** (Chromium 1440×900) e **mobile** (Pixel 7, 390×844).
- Os testes de tempo real passam pelo `socket.io-client`. Os eventos são disparados no servidor simulado (`window.__kurioMock`), nunca direto no estado da interface.
- O relógio é controlado com `page.clock` no cenário de expiração de sessão.
- Saída: relatório HTML em `playwright-report/` e traces das falhas (`trace: retain-on-failure`). Para abrir: `npm run test:e2e:report`.
- O relatório HTML da última execução fica versionado em [`docs/playwright-report/`](docs/playwright-report/). Para abrir sem rodar os testes: `npx playwright show-report docs/playwright-report`. Os traces só são gerados quando um teste falha, e nessa execução nenhum falhou.
- Regressão visual (início, detalhe, carrinho e pagamento, em desktop e mobile) com baselines versionadas em `tests/e2e/visual.spec.ts-snapshots/`. As baselines foram geradas em macOS; em outro sistema, rode `npm run test:e2e:update` uma vez.

| # | Grupo | Arquivo |
| --- | --- | --- |
| 1 | Busca, filtros combinados, ordenação, paginação e histórico | `01-catalog.spec.ts` |
| 2 | Acesso direto ao detalhe e recurso inexistente | `02-detail.spec.ts` |
| 3 | Cadastro, login, expiração de sessão, logout e troca de usuário | `03-auth.spec.ts` |
| 4 | Favoritos, falha de mutation e recuperação | `04-favorites.spec.ts` |
| 5 | Carrinho, quantidades, remoção, cupom e persistência | `05-cart.spec.ts` |
| 6 | Compra completa até o recibo | `06-purchase.spec.ts` |
| 7 | Pagamento recusado, clique repetido, timeout com recuperação | `07-payment-failure.spec.ts` |
| 8 | Perfil, avatar, senha e carteiras com validação | `08-profile.spec.ts` |
| 9 | Preço e disponibilidade via Socket.IO durante o checkout | `09-realtime-checkout.spec.ts` |
| 10 | Eventos duplicados ou antigos, desconexão, pedido pendente | `10-realtime-resilience.spec.ts` |
| 11 | Teclado, foco de diálogos, validação, overflow | `11-a11y.spec.ts` |
| 12 | Skeletons, falha e recuperação | `12-loading.spec.ts` |
| — | Regressão visual | `visual.spec.ts` |

Última execução local: **94 testes, 92 aprovados e 2 ignorados de propósito** (no mobile, o teste de filtros laterais e o de respostas fora de ordem não se aplicam, porque os filtros ficam em um drawer).

---

## Lighthouse

```bash
npm run build && npm run lighthouse
```

O script (`scripts/lighthouse.mjs`) sobe o build otimizado, audita início e detalhe nos perfis mobile e desktop, faz **3 medições** por combinação e registra a mediana, além de LCP, CLS e TBT. Os relatórios HTML/JSON de cada execução ficam em `lighthouse/reports/`. O resumo, com versões das ferramentas, ambiente e condições, fica em [`lighthouse/SUMMARY.md`](lighthouse/SUMMARY.md) e `lighthouse/summary.json`.

Mediana das 3 execuções (Lighthouse 13.6, Chrome 159 headless, Apple M5):

| Página | Perfil | Performance | Accessibility | Best Practices | SEO | LCP | CLS | TBT |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Início | mobile | **87** | 100 | 100 | 100 | 4,1 s | 0 | 14 ms |
| Início | desktop | **99** | 100 | 100 | 100 | 0,9 s | 0 | 0 ms |
| Detalhe | mobile | **86** | 100 | 100 | 100 | 4,2 s | 0 | 11 ms |
| Detalhe | desktop | **99** | 100 | 100 | 100 | 0,8 s | 0 | 0 ms |

**Abaixo da meta:** Performance no mobile, no início (87) e no detalhe (86), com meta 90. A causa está em [ARCHITECTURE.md › Performance](ARCHITECTURE.md#performance-e-lighthouse). Em resumo: nas duas páginas o LCP é uma imagem que só é conhecida depois da resposta da API (o destaque do hero e a arte do NFT). Na demonstração, essa API é o próprio MSW rodando no navegador, cujo pacote (~165 KB gzip) fica no caminho crítico sob o 4G lento simulado. Com uma API real, esse pacote sai do bundle.

---

## Deploy (Netlify)

Publicado em **https://kurio-nft.netlify.app**, com deploy automático a cada push na `main`.

O projeto tem `netlify.toml` com build `npm run build`, saída `dist`, Node 22, fallback SPA (acesso direto e refresh em qualquer rota) e cache dos assets.

1. Em [app.netlify.com/start](https://app.netlify.com/start), escolha **GitHub** e selecione o repositório.
2. As configurações vêm do `netlify.toml`. Clique em **Deploy**.
3. Não precisa de variáveis: os mocks já vêm ativos no build de demonstração.

Também funciona na Vercel (`vercel.json` incluso) ou no Cloudflare Pages, configurando o fallback SPA para `/index.html`.

> **Nota:** navegadores ou webviews que bloqueiam Service Workers recarregam a página uma vez no *modo fallback* do MSW, que intercepta fetch/XHR na própria página. Ambientes que também impedem a interceptação de `WebSocket` mostram o aviso "Tempo real indisponível". Nesse caso, a aplicação continua funcionando com reconciliação via REST, e a tela do pedido pendente consulta o status periodicamente.

---

## Estrutura

```
src/
  api/          contratos tipados, cliente Axios, endpoints e hooks TanStack Query
  components/   layout, componentes compartilhados e ui/ (shadcn adaptado)
  features/     catálogo, checkout (tentativa idempotente) e carteiras
  lib/          dinheiro (big.js), sessão, tempo real (socket.io-client), utilidades
  mocks/        MSW: fixtures, banco simulado, handlers REST, Socket.IO e cenários
  pages/        telas (início, detalhe, carrinho, auth, pagamento, pedido, perfil)
  router.tsx    árvore de rotas do TanStack Router
tests/e2e/      Playwright (12 grupos + regressão visual)
scripts/        auditoria Lighthouse e otimização de imagens
assets-src/     imagens originais exportadas do Figma
lighthouse/     relatórios e resumo da auditoria
docs/           relatório HTML da última execução do Playwright
```
