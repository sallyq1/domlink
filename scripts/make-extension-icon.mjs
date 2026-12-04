import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const logoPath = path.join(root, 'logo.svg')
const outPath = path.join(root, 'packages/domlink-vscode/icon.png')

const markInner = fs
  .readFileSync(logoPath, 'utf8')
  // Marketplace icons need contrast; keep the mark light on a dark tile.
  .replaceAll('fill="white"', 'fill="#FFFFFF"')
  .replaceAll('fill="currentColor"', 'fill="#FFFFFF"')
  .replace(/^[\s\S]*?<svg[^>]*>/, '')
  .replace(/<\/svg>\s*$/, '')

const size = 512
const logoW = 70
const logoH = 34
const scale = (size * 0.58) / logoW
const x = (size - logoW * scale) / 2
const y = (size - logoH * scale) / 2

const iconSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <rect width="${size}" height="${size}" rx="96" fill="#111111"/>
  <g transform="translate(${x} ${y}) scale(${scale})">${markInner}</g>
</svg>`

await sharp(Buffer.from(iconSvg)).png().toFile(outPath)
console.log('wrote', outPath)
