import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const directory = fileURLToPath(new URL('.', import.meta.url))
const viteApp = existsSync('tsconfig.app.json')
const checks = {
  lint: ['eslint', 'eslint', '--config', 'quality/eslint.config.mjs', 'src'],
  types: [
    'typescript',
    'tsc',
    '--project',
    viteApp ? 'quality/tsconfig.vite.json' : 'quality/tsconfig.json',
    '--pretty',
    'false',
  ],
  a11y: ['oxlint', 'oxlint', '--config', 'quality/oxlint.json', '--disable-nested-config', 'src'],
  arch: [
    'dependency-cruiser',
    'depcruise',
    '--config',
    'quality/dependency-cruiser.cjs',
    '--output-type',
    'err',
    'src',
  ],
  dead: [
    'knip',
    'knip',
    '--config',
    'quality/knip.json',
    '--no-progress',
    '--no-config-hints',
    '--include',
    'files,exports,types',
  ],
  deps: [
    'knip',
    'knip',
    '--config',
    'quality/knip.json',
    '--no-progress',
    '--no-config-hints',
    '--dependencies',
  ],
}
const command = process.argv[2] ?? 'check'
const hasContract = existsSync('contract/openapi.json')
const gates = ['lint', 'types', 'a11y', 'arch', 'dead', ...(hasContract ? ['contract'] : [])]
const selection =
  { check: gates, review: ['lint', 'a11y', 'deps'], strict: [...gates, 'deps'] }[command] ??
  (Object.hasOwn(checks, command) || (hasContract && command === 'contract') ? [command] : null)
if (!Array.isArray(selection)) {
  console.error('Use node quality/run.mjs check|strict|review|lint|types|a11y|arch|dead|deps|contract')
  process.exit(2)
}
for (const path of ['src', 'tsconfig.json', 'package.json', 'quality/node_modules']) {
  if (!existsSync(path)) {
    console.error('Missing ' + path + '. Run from app root after npm ci --prefix quality --include=dev.')
    process.exit(2)
  }
}
function commandOf(pkg, bin, ...args) {
  const home = resolve(directory, 'node_modules', pkg)
  return [resolve(home, JSON.parse(readFileSync(resolve(home, 'package.json'), 'utf8')).bin[bin]), ...args]
}
const failed = []
for (const name of selection) {
  const [script, ...args] = name === 'contract' ? [resolve(directory, 'contract.mjs')] : commandOf(...checks[name])
  if (command === 'strict' && ['lint', 'a11y'].includes(name)) args.push('--max-warnings', '0')
  console.log('\n▶ ' + name)
  const result = spawnSync(process.execPath, [script, ...args], { stdio: 'inherit' })
  if (result.error) console.error(result.error)
  if (result.status !== 0) failed.push(name)
}
console.log(failed.length ? '\nFAILED ' + failed.join(', ') : '\nOK ' + selection.join(', '))
if (failed.length) process.exitCode = 1
