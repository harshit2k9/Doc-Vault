import sharp from 'sharp'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const assets = fileURLToPath(new URL('../assets/', import.meta.url))
const readSvg = (name) => readFile(path.join(assets, name))
const [icon, foreground, monochrome] = await Promise.all([
  readSvg('docvault-icon.svg'),
  readSvg('docvault-foreground.svg'),
  readSvg('docvault-monochrome.svg'),
])

await Promise.all([
  sharp(icon).resize(1024, 1024).png().toFile(path.join(assets, 'icon.png')),
  sharp(foreground).resize(1024, 1024).png().toFile(path.join(assets, 'android-icon-foreground.png')),
  sharp(monochrome).resize(1024, 1024).png().toFile(path.join(assets, 'android-icon-monochrome.png')),
  sharp(foreground).resize(1024, 1024).png().toFile(path.join(assets, 'splash-icon.png')),
  sharp(icon).resize(48, 48).png().toFile(path.join(assets, 'favicon.png')),
])

console.log('Generated Doc-Vault app, adaptive, splash and favicon assets.')
