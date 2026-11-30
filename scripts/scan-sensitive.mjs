import { readdir, readFile } from 'node:fs/promises'
import { extname, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const rootUrl = new URL('../', import.meta.url)
const rootPath = fileURLToPath(rootUrl)
const ignored = new Set(['node_modules', 'dist', 'coverage', '.git', '.vite'])
const textExtensions = new Set(['.ts', '.tsx', '.js', '.mjs', '.json', '.md', '.css', '.html', '.ps1', '.yml', '.yaml'])
const findings = []

const rules = [
  ['private key', /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/g],
  ['generic secret assignment', /\b(?:password|passwd|secret|api[_-]?key|access[_-]?token)\s*[:=]\s*["'][^"'[\]<>\s]{8,}["']/gi],
  ['GitHub token', /\bgh[pousr]_[A-Za-z0-9_]{30,}\b/g],
  ['AWS access key', /\bAKIA[0-9A-Z]{16}\b/g],
  ['JWT-like token', /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g],
  ['non-example email', /(?<![A-Z0-9._%+-])(?!229066835\+ashnabashir@users\.noreply\.github\.com\b)[A-Z0-9._%+-]+@(?![A-Z0-9.-]*\bexample(?:\.com|\.org|\.net|\.invalid)\b)[A-Z0-9.-]+\.[A-Z]{2,}\b/gi],
]

async function walk(directory) {
  const entries = await readdir(directory, { withFileTypes: true })
  for (const entry of entries) {
    if (ignored.has(entry.name)) continue
    const url = new URL(`${entry.name}${entry.isDirectory() ? '/' : ''}`, directory)
    if (entry.isDirectory()) await walk(url)
    else if (textExtensions.has(extname(entry.name)) && entry.name !== 'package-lock.json') await scan(url)
  }
}

async function scan(file) {
  const text = await readFile(file, 'utf8')
  const path = relative(rootPath, fileURLToPath(file))
  for (const [label, pattern] of rules) {
    pattern.lastIndex = 0
    for (const match of text.matchAll(pattern)) {
      const line = text.slice(0, match.index).split(/\r?\n/).length
      findings.push(`${path}:${line} ${label}`)
    }
  }
}

await walk(rootUrl)
if (findings.length) {
  console.error(`Sensitive-data scan found ${findings.length} potential issue(s):`)
  for (const finding of findings) console.error(`- ${finding}`)
  process.exitCode = 1
} else {
  console.log('Sensitive-data scan passed: no configured secret or non-example-email patterns found.')
}
