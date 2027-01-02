import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const directory = fileURLToPath(new URL('.', import.meta.url))
const viteApp = existsSync('tsconfig.app.json')
const checks = {
  lint: ['eslint', 'eslint', '--config', 'quality/eslint.config.mjs', '--no-error-on-unmatched-pattern', 'src', 'e2e/**/*.spec.ts'],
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
  shared: [
    'knip',
    'knip',
    '--config',
    'quality/knip.shared.json',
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
const gates = ['lint', 'types', 'a11y', 'arch', 'dead', 'copies', ...(hasContract ? ['contract'] : [])]
const own = { contract: 'contract.mjs', copies: 'copies.mjs' }
const selection =
  { check: gates, review: ['lint', 'a11y', 'deps'], strict: [...gates, 'deps'] }[command] ??
  (Object.hasOwn(checks, command) || gates.includes(command) ? [command] : null)
if (!Array.isArray(selection)) {
  console.error('Use node quality/run.mjs check|strict|review|lint|types|a11y|arch|dead|copies|deps|contract')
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
// A page that was just added or deleted is not yet in the generated list of routes, and every check would read the old one.
function findGenerator() {
  const application = createRequire(resolve('package.json'))
  for (const find of [() => application, () => createRequire(application.resolve('@tanstack/router-plugin/vite'))]) {
    try {
      return find().resolve('@tanstack/router-generator')
    } catch {
      continue
    }
  }
  return undefined
}
if (existsSync('src/routes/__root.tsx') && existsSync('src/routeTree.gen.ts')) {
  const generator = findGenerator()
  if (generator) {
    const { Generator, getConfig } = await import(pathToFileURL(generator))
    await new Generator({ config: getConfig({ target: 'react' }, process.cwd()), root: process.cwd() }).run()
  } else console.log('The list of pages in src/routeTree.gen.ts was not refreshed, because @tanstack/router-generator was not found. Build the application first when you have added or deleted a page.')
}
const failed = []
for (const name of selection) {
  const [script, ...args] = own[name] ? [resolve(directory, own[name])] : commandOf(...checks[name])
  if (command === 'strict' && ['lint', 'a11y'].includes(name)) args.push('--max-warnings', '0')
  console.log('\n▶ ' + name)
  const result = spawnSync(process.execPath, [script, ...args], { stdio: 'inherit' })
  if (result.error) console.error(result.error)
  if (result.status !== 0) failed.push(name)
  if (name === 'dead') {
    const [all, ...rest] = commandOf(...checks.shared)
    const left = spawnSync(process.execPath, [all, ...rest], { encoding: 'utf8' })
    const isUnusedFound = left.status === 1
    if (left.status !== 0 && !isUnusedFound) {
      console.error(`${left.stdout}${left.stderr}`)
      failed.push('shared')
    }
    if (isUnusedFound) console.log(`Not an error. No page uses these shared parts now. Keep what a next page will need, delete what you have just added for nothing.\n${left.stdout}${left.stderr}`)
  }
}
console.log(failed.length ? '\nFAILED ' + failed.join(', ') : '\nOK ' + selection.join(', '))
if (failed.length) process.exitCode = 1
