import { readdir, readFile } from 'node:fs/promises'
import { extname, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = new URL('../', import.meta.url)
const rootPath = fileURLToPath(root)
const included = new Set(['.ts', '.tsx', '.css', '.md', '.mjs', '.ps1', '.html', '.json'])
const productSource = new Set(['.ts', '.tsx', '.js', '.jsx', '.css', '.html'])
const ignored = new Set(['node_modules', 'dist', 'coverage', '.git', '.vite'])

async function walk(directory) {
  const entries = await readdir(directory, { withFileTypes: true })
  const output = []
  for (const entry of entries) {
    if (ignored.has(entry.name)) continue
    const url = new URL(`${entry.name}${entry.isDirectory() ? '/' : ''}`, directory)
    if (entry.isDirectory()) output.push(...await walk(url))
    else if (included.has(extname(entry.name)) && entry.name !== 'package-lock.json') output.push(url)
  }
  return output
}

const files = await walk(root)
const groups = new Map()
let total = 0
let substantive = 0
let sample = 0
let productLines = 0
let excludedTestLines = 0
let excludedSampleLines = 0

for (const file of files) {
  const text = await readFile(file, 'utf8')
  const lines = text.split(/\r?\n/)
  const nonBlank = lines.filter((line) => line.trim()).length
  const path = relative(rootPath, fileURLToPath(file)).replaceAll('\\', '/')
  const group = path.split('/')[0]
  const isTest = /(?:^|\/)(?:__tests__|tests?)(?:\/|$)/i.test(path) ||
    /\.(?:test|spec)\.[cm]?[jt]sx?$/i.test(path)
  const isSample = /(?:^|\/)seed(?:[-.]|\/)/i.test(path) ||
    /(?:^|\/)seed\.[^/]+$/i.test(path)
  const isProductSource = productSource.has(extname(fileURLToPath(file))) && !isTest && !isSample
  const codeLines = lines.filter((line) => {
    const trimmed = line.trim()
    return trimmed && !/^(?:\/\/|\/\*|\*\/?|\*|<!--|-->)/.test(trimmed)
  }).length
  groups.set(group, (groups.get(group) ?? 0) + nonBlank)
  total += lines.length
  substantive += nonBlank
  if (isSample) {
    sample += nonBlank
    excludedSampleLines += codeLines
  }
  if (isTest) excludedTestLines += codeLines
  if (isProductSource) productLines += codeLines
}

console.log('FleetWise first-party line count')
console.log('--------------------------------')
for (const [group, count] of [...groups.entries()].sort()) {
  console.log(`${group.padEnd(18)} ${String(count).padStart(6)} non-blank lines`)
}
console.log('--------------------------------')
console.log(`Physical lines:      ${total}`)
console.log(`Non-blank lines:     ${substantive}`)
console.log(`Sample-data lines:   ${sample}`)
console.log(`Sample-data share:   ${substantive ? (sample / substantive * 100).toFixed(1) : '0.0'}%`)
console.log(`Excluded test lines: ${excludedTestLines}`)
console.log(`Excluded seed lines: ${excludedSampleLines}`)
console.log(`Product source lines (excluding tests and sample data): ${productLines}`)
