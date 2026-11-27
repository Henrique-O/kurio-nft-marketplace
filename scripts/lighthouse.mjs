/**
 * Auditoria Lighthouse do build otimizado com o cenário padrão dos mocks.
 *
 * - Páginas: início e detalhe do NFT; perfis mobile e desktop.
 * - 3 medições por página/perfil; reporta a mediana de cada categoria.
 * - Saída: lighthouse/reports/*.html|json, lighthouse/summary.json e
 *   lighthouse/SUMMARY.md (versões das ferramentas, ambiente e condições).
 *
 * Uso: npm run build && npm run lighthouse
 * Navegador: CHROME_PATH ou o Chromium instalado pelo Playwright.
 */
import { spawn } from 'node:child_process'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { chromium } from '@playwright/test'
import * as chromeLauncher from 'chrome-launcher'
import lighthouse from 'lighthouse'
import desktopConfig from 'lighthouse/core/config/desktop-config.js'

const PORT = 4180
const BASE = `http://localhost:${PORT}`
const RUNS = Number(process.env.LH_RUNS ?? 3)
const OUT = 'lighthouse'
const PAGES = [
  { id: 'inicio', path: '/' },
  { id: 'detalhe', path: '/nft/nft-042' },
]
const PROFILES = ['mobile', 'desktop']
const CATEGORIES = ['performance', 'accessibility', 'best-practices', 'seo']
const TARGETS = { performance: 90, accessibility: 95, 'best-practices': 95, seo: 90 }

const median = (values) => {
  const s = [...values].sort((a, b) => a - b)
  return s[Math.floor(s.length / 2)]
}

async function startPreview() {
  const child = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' })
  for (let i = 0; i < 60; i++) {
    try {
      const res = await fetch(BASE)
      if (res.ok) return child
    } catch {
      /* aguardando */
    }
    await sleep(250)
  }
  child.kill()
  throw new Error('vite preview não iniciou')
}

async function main() {
  await mkdir(path.join(OUT, 'reports'), { recursive: true })
  const preview = await startPreview()
  const chromePath = process.env.CHROME_PATH || chromium.executablePath()
  const chrome = await chromeLauncher.launch({ chromePath, chromeFlags: ['--headless=new', '--no-sandbox'] })
  const results = []
  let chromeVersion = 'desconhecida'
  try {
    for (const page of PAGES) {
      for (const profile of PROFILES) {
        const runs = []
        for (let run = 1; run <= RUNS; run++) {
          const flags = { port: chrome.port, output: ['html', 'json'], logLevel: 'error', onlyCategories: CATEGORIES }
          const config = profile === 'desktop' ? desktopConfig : undefined
          // Erros do próprio Lighthouse (ex.: NO_NAVSTART) invalidam a medição:
          // repete a execução em vez de registrar um resultado vazio.
          let result
          for (let attempt = 1; attempt <= 3; attempt++) {
            result = await lighthouse(`${BASE}${page.path}`, flags, config)
            if (!result.lhr.runtimeError) break
            console.warn(`${page.id}-${profile}-run${run}: ${result.lhr.runtimeError.code}, repetindo (tentativa ${attempt})`)
          }
          const lhr = result.lhr
          chromeVersion = lhr.environment?.hostUserAgent ?? chromeVersion
          const base = `${page.id}-${profile}-run${run}`
          await writeFile(path.join(OUT, 'reports', `${base}.html`), result.report[0])
          await writeFile(path.join(OUT, 'reports', `${base}.json`), result.report[1])
          const scores = Object.fromEntries(CATEGORIES.map((c) => [c, Math.round((lhr.categories[c]?.score ?? 0) * 100)]))
          const metrics = {
            lcp: lhr.audits['largest-contentful-paint']?.numericValue ?? null,
            cls: lhr.audits['cumulative-layout-shift']?.numericValue ?? null,
            tbt: lhr.audits['total-blocking-time']?.numericValue ?? null,
          }
          runs.push({ run, scores, metrics })
          console.log(`${base}:`, JSON.stringify(scores), `LCP=${Math.round(metrics.lcp)}ms CLS=${metrics.cls?.toFixed(3)} TBT=${Math.round(metrics.tbt)}ms`)
        }
        results.push({
          page: page.id,
          url: page.path,
          profile,
          median: {
            scores: Object.fromEntries(CATEGORIES.map((c) => [c, median(runs.map((r) => r.scores[c]))])),
            lcp: median(runs.map((r) => r.metrics.lcp)),
            cls: median(runs.map((r) => r.metrics.cls)),
            tbt: median(runs.map((r) => r.metrics.tbt)),
          },
          runs,
        })
      }
    }
  } finally {
    await chrome.kill()
    preview.kill()
  }

  const pkg = JSON.parse(await readFile('package.json', 'utf8'))
  const lhPkg = JSON.parse(await readFile('node_modules/lighthouse/package.json', 'utf8'))
  const environment = {
    date: new Date().toISOString(),
    node: process.version,
    os: `${os.type()} ${os.release()} (${os.arch()})`,
    cpu: os.cpus()[0]?.model,
    lighthouse: lhPkg.version,
    browser: chromeVersion,
    app: `${pkg.name}@${pkg.version}`,
    conditions:
      'Build de produção (vite build + vite preview), cenário padrão dos mocks, perfis padrão do Lighthouse (mobile: Moto G Power emulado com throttling simulado 4G lento e CPU 4x; desktop: preset desktop), cache limpo a cada execução.',
  }
  await writeFile(path.join(OUT, 'summary.json'), JSON.stringify({ environment, targets: TARGETS, results }, null, 2))

  const lines = [
    '# Lighthouse — resumo (mediana de 3 execuções)',
    '',
    `Gerado em ${environment.date} · Lighthouse ${environment.lighthouse} · Node ${environment.node}`,
    '',
    `Ambiente: ${environment.os} · ${environment.cpu}`,
    '',
    `Navegador: ${environment.browser}`,
    '',
    `Condições: ${environment.conditions}`,
    '',
    '| Página | Perfil | Performance | Accessibility | Best Practices | SEO | LCP | CLS | TBT |',
    '| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |',
    ...results.map(
      (r) =>
        `| ${r.page} | ${r.profile} | ${r.median.scores.performance} | ${r.median.scores.accessibility} | ${r.median.scores['best-practices']} | ${r.median.scores.seo} | ${Math.round(r.median.lcp)} ms | ${r.median.cls.toFixed(3)} | ${Math.round(r.median.tbt)} ms |`,
    ),
    '',
    `Metas: Performance ≥ ${TARGETS.performance}, Accessibility ≥ ${TARGETS.accessibility}, Best Practices ≥ ${TARGETS['best-practices']}, SEO ≥ ${TARGETS.seo}.`,
    '',
    'Relatórios completos (HTML/JSON) de cada execução em `lighthouse/reports/`.',
  ]
  await writeFile(path.join(OUT, 'SUMMARY.md'), lines.join('\n') + '\n')
  console.log(`\nResumo salvo em ${OUT}/SUMMARY.md`)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
