import { access, readFile } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const failures = []
const required = [
  'README.md',
  'docs/ARCHITECTURE.md',
  'docs/INTERVIEW-TALKING-POINTS.md',
  'docs/OWNERSHIP-DECLARATION.md',
  'docs/SECURITY-SUBMISSION-CHECKLIST.md',
  'src/domain/rules.test.ts',
  '.gitignore',
]

for (const path of required) {
  try { await access(new URL(`../${path}`, import.meta.url)) }
  catch { failures.push(`required file is missing: ${path}`) }
}

const ignore = await readFile(new URL('../.gitignore', import.meta.url), 'utf8')
for (const expected of ['node_modules', 'dist', '.env', 'coverage']) {
  if (!ignore.includes(expected)) failures.push(`.gitignore does not mention ${expected}`)
}

try {
  const inside = execFileSync('git', ['rev-parse', '--is-inside-work-tree'], { cwd: root, encoding: 'utf8' }).trim()
  if (inside !== 'true') failures.push('directory is not a git work tree')
  const tracked = execFileSync('git', ['ls-files'], { cwd: root, encoding: 'utf8' }).split(/\r?\n/)
  for (const path of tracked) {
    if (/^(node_modules|dist|coverage)\//.test(path)) failures.push(`generated path is tracked: ${path}`)
    if (/^\.env(?:\.|$)/.test(path)) failures.push(`environment file is tracked: ${path}`)
  }
  const email = execFileSync('git', ['config', 'user.email'], { cwd: root, encoding: 'utf8' }).trim()
  if (!email.endsWith('@example.invalid')) failures.push('git user.email must end with @example.invalid')
  const remotes = execFileSync('git', ['remote', '-v'], { cwd: root, encoding: 'utf8' }).trim()
  if (remotes) failures.push('repository must not have a remote configured')
} catch (error) {
  failures.push(`git verification failed: ${error instanceof Error ? error.message : String(error)}`)
}

if (failures.length) {
  console.error('Repository verification failed:')
  for (const failure of failures) console.error(`- ${failure}`)
  process.exitCode = 1
} else {
  console.log('Repository verification passed: required files, ignores, author email, tracked paths, and remotes are safe.')
}
