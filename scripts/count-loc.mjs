import { readdir, readFile } from 'node:fs/promises'
import { extname, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = new URL('../', import.meta.url)
const rootPath = fileURLToPath(root)
const productExtensions = new Set(['.ts', '.tsx', '.css'])
const ignored = new Set(['node_modules', 'dist', 'coverage', '.git', '.vite'])
const minimumProductLines = 20_000

async function walk(directory) {
  const entries = await readdir(directory, { withFileTypes: true })
  const output = []
  for (const entry of entries) {
    if (ignored.has(entry.name)) continue
    const url = new URL(`${entry.name}${entry.isDirectory() ? '/' : ''}`, directory)
    if (entry.isDirectory()) output.push(...await walk(url))
    else output.push(url)
  }
  return output
}

const files = await walk(new URL('../src/', import.meta.url))
const productFiles = files.filter((file) => {
  const path = relative(rootPath, fileURLToPath(file)).replaceAll('\\', '/')
  if (!productExtensions.has(extname(path))) return false
  if (/(^|\/)(test|tests|__tests__)\//i.test(path)) return false
  if (/\.(test|spec)\.[^.]+$/i.test(path)) return false
  if (/(^|\/)(seed|seeds|fixtures|samples|generated)(\/|\.|$)/i.test(path)) return false
  return true
})

const counts = []
let productLines = 0
for (const file of productFiles) {
  const text = await readFile(file, 'utf8')
  const path = relative(rootPath, fileURLToPath(file)).replaceAll('\\', '/')
  const count = text.split(/\r?\n/).filter((line) => line.trim()).length
  counts.push({ path, count })
  productLines += count
}

console.log('FleetWise PRODUCT-ONLY nonblank LOC')
console.log('Excludes tests, seeds, fixtures, samples, generated files, docs, and tooling.')
console.log('--------------------------------------------------------------------------')
for (const { path, count } of counts.sort((a, b) => a.path.localeCompare(b.path))) {
  console.log(`${String(count).padStart(6)}  ${path}`)
}
console.log('--------------------------------------------------------------------------')
console.log(`PRODUCT-ONLY NONBLANK LOC: ${productLines.toLocaleString('en-US')}`)
console.log(`PACKAGING MINIMUM:         ${minimumProductLines.toLocaleString('en-US')}`)
if (productLines < minimumProductLines) {
  console.error(`LOC GATE FAILED: add ${(minimumProductLines - productLines).toLocaleString('en-US')} authentic product lines under src.`)
  process.exitCode = 1
} else {
  console.log(`LOC GATE PASSED: margin ${String(productLines - minimumProductLines).padStart(5)} lines.`)
}
