# Lighthouse — resumo (mediana de 3 execuções)

Gerado em 2026-11-27T19:53:22.665Z · Lighthouse 13.6.0 · Node v22.23.2

Ambiente: Darwin 25.6.0 (arm64) · Apple M5

Navegador: Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/159.0.0.0 Safari/537.36

Condições: Build de produção (vite build + vite preview), cenário padrão dos mocks, perfis padrão do Lighthouse (mobile: Moto G Power emulado com throttling simulado 4G lento e CPU 4x; desktop: preset desktop), cache limpo a cada execução.

| Página | Perfil | Performance | Accessibility | Best Practices | SEO | LCP | CLS | TBT |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| inicio | mobile | 87 | 100 | 100 | 100 | 4142 ms | 0.000 | 14 ms |
| inicio | desktop | 99 | 100 | 100 | 100 | 875 ms | 0.000 | 0 ms |
| detalhe | mobile | 86 | 100 | 100 | 100 | 4213 ms | 0.000 | 11 ms |
| detalhe | desktop | 99 | 100 | 100 | 100 | 833 ms | 0.000 | 0 ms |

Metas: Performance ≥ 90, Accessibility ≥ 95, Best Practices ≥ 95, SEO ≥ 90.

Relatórios completos (HTML/JSON) de cada execução em `lighthouse/reports/`.
