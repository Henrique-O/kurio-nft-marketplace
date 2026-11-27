# Lighthouse — resumo (mediana de 3 execuções)

Gerado em 2026-11-27T17:35:35.697Z · Lighthouse 13.6.0 · Node v22.23.2

Ambiente: Darwin 25.6.0 (arm64) · Apple M5

Navegador: Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/159.0.0.0 Safari/537.36

Condições: Build de produção (vite build + vite preview), cenário padrão dos mocks, perfis padrão do Lighthouse (mobile: Moto G Power emulado com throttling simulado 4G lento e CPU 4x; desktop: preset desktop), cache limpo a cada execução.

| Página | Perfil | Performance | Accessibility | Best Practices | SEO | LCP | CLS | TBT |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| inicio | mobile | 93 | 100 | 100 | 100 | 3227 ms | 0.000 | 9 ms |
| inicio | desktop | 100 | 100 | 100 | 100 | 690 ms | 0.000 | 0 ms |
| detalhe | mobile | 85 | 100 | 100 | 100 | 4363 ms | 0.000 | 11 ms |
| detalhe | desktop | 99 | 100 | 100 | 100 | 856 ms | 0.000 | 0 ms |

Metas: Performance ≥ 90, Accessibility ≥ 95, Best Practices ≥ 95, SEO ≥ 90.

Relatórios completos (HTML/JSON) de cada execução em `lighthouse/reports/`.
