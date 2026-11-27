// Gera variantes WebP responsivas a partir dos assets originais exportados do Figma.
import sharp from 'sharp'
import { readdir, mkdir } from 'node:fs/promises'
import path from 'node:path'

const SRC = 'assets-src'
const OUT = 'public/nfts'
const WIDTHS = [320, 480, 640, 720, 960]

await mkdir(OUT, { recursive: true })
for (const file of await readdir(SRC)) {
  if (!file.endsWith('.png')) continue
  const name = path.basename(file, '.png')
  for (const w of WIDTHS) {
    await sharp(path.join(SRC, file)).resize(w, w).webp({ quality: 78 }).toFile(path.join(OUT, `${name}-${w}.webp`))
  }
  console.log('ok', name)
}
