import {
  existsSync,
  readFileSync,
  mkdirSync,
  copyFileSync,
  constants,
  lstatSync,
  realpathSync,
} from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const [directory, ...flags] = process.argv.slice(2)
if (
  !directory ||
  directory.startsWith('--') ||
  flags.some((f) => !['--apply', '--ci', '--editor'].includes(f))
) {
  console.error('node setup.mjs ../app [--ci] [--editor] [--apply]')
  process.exit(2)
}
const source = dirname(fileURLToPath(import.meta.url))
const target = realpathSync(resolve(directory))
const ci = flags.includes('--ci')
const apply = flags.includes('--apply')
if (
  target === source ||
  !['src', 'tsconfig.json', 'package.json', ...(ci ? ['package-lock.json'] : [])].every((f) =>
    existsSync(join(target, f)),
  )
) {
  console.error(
    'Target must be a separate React app with src/, package.json and tsconfig.json. --ci requires package-lock.json.',
  )
  process.exit(2)
}
const items = [
  'quality/.gitignore',
  'quality/package.json',
  'quality/package-lock.json',
  'quality/eslint.config.mjs',
  'quality/oxlint.json',
  'quality/knip.json',
  'quality/knip.shared.json',
  'quality/tsconfig.json',
  'quality/tsconfig.vite.json',
  'quality/tsconfig.strict.json',
  'quality/dependency-cruiser.cjs',
  'quality/run.mjs',
  'quality/test.mjs',
  'quality/graph.mjs',
  'quality/contract.mjs',
  'quality/copies.mjs',
  'docs/architektura.md',
  'docs/graphify.md',
  'docs/narzedzia.md',
  'docs/kontrole.md',
  'docs/odbior.md',
  'AGENTS.md',
  ...(ci ? ['.github/workflows/react-quality.yml'] : []),
]
if (flags.includes('--editor')) {
  const hasConfig = ['js', 'cjs', 'mjs', 'ts', 'mts', 'cts'].some((ext) =>
    existsSync(join(target, 'eslint.config.' + ext)),
  )
  if (!hasConfig) items.push('eslint.config.mjs')
  else console.log('Existing ESLint config retained. Run node quality/run.mjs lint separately.')
}
const pending = []
let conflict = false
for (const item of items) {
  const from = join(source, item)
  let to = join(target, item)
  if (item === 'AGENTS.md' && existsSync(to) && !readFileSync(to).equals(readFileSync(from))) {
    console.log(
      'Existing AGENTS.md retained. Merge AGENTS.react.md into it manually before enabling this policy.',
    )
    to = join(target, 'AGENTS.react.md')
  }
  for (let path = to; path !== target; path = dirname(path)) {
    if (lstatSync(path, { throwIfNoEntry: false })?.isSymbolicLink()) throw Error('Refusing symlink ' + path)
  }
  if (existsSync(to)) {
    if (readFileSync(to).equals(readFileSync(from))) continue
    console.error('Conflict, unchanged:', relative(target, to))
    conflict = true
  } else pending.push({ from, to })
}
if (conflict) process.exit(1)
console.log(apply ? 'Copy to' : 'Preview for', target)
for (const { from, to } of pending) {
  console.log('+', relative(target, to))
  if (apply) {
    mkdirSync(dirname(to), { recursive: true })
    copyFileSync(from, to, constants.COPYFILE_EXCL)
  }
}
console.log(
  apply
    ? 'Next in app root: npm ci --prefix quality --include=dev --ignore-scripts'
    : 'No files changed. Add --apply to copy.',
)
