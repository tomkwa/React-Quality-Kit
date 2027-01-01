import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, realpathSync, rmdirSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:net'
import { dirname, join } from 'node:path'

const root = join(import.meta.dirname, '../../..')
const name = process.argv.slice(2).join(' ').replace(/\s+/g, ' ').trim()
const packageName = name.toLowerCase().replaceAll('ł', 'l').normalize('NFD').replace(/\p{M}/gu, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
const skills = ['.agents/skills/setallup', '.claude/skills/setallup']
const template = /[/:]tomkwa\/React-Quality-Kit(\.git)?\/?$/i

const at = (path) => join(root, path)
const readJson = (path) => JSON.parse(readFileSync(at(path), 'utf8'))
const change = (path, edit) => writeFileSync(at(path), edit(readFileSync(at(path), 'utf8')))
const changeJson = (path, edit) =>
  change(path, (text) => {
    const data = JSON.parse(text)
    edit(data)
    return `${JSON.stringify(data, null, 2)}\n`
  })

function run(title, command, env = {}) {
  console.log(`\n== ${title}\n$ ${command.join(' ')}`)
  execFileSync(command[0], command.slice(1), { cwd: root, stdio: ['ignore', 'inherit', 'inherit'], env: { ...process.env, ...env } })
}

function git(...words) {
  try {
    return execFileSync('git', words, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
  } catch {
    return undefined
  }
}

const noPush = 'no-push-to-the-template'
const addresses = (remote, ...kind) => (git('remote', 'get-url', '--all', ...kind, remote) ?? '').split('\n')
const leadsToTemplate = (remote, ...kind) => addresses(remote, ...kind).some((address) => template.test(address))

// A push from the new application must not reach the template it was copied from. A repository around it belongs to somebody else.
function separateFromTemplate() {
  if (!git('--version')) return 'not installed, so there is no repository yet'
  const top = git('rev-parse', '--show-toplevel')
  if (!top) {
    run('Git repository', ['git', 'init', '--quiet', '--initial-branch=main'])
    return 'a new repository, nothing committed'
  }
  if (realpathSync(top) !== realpathSync(root)) return `part of the repository ${top}, which was left as it was`
  const remotes = git('remote').split('\n').filter(Boolean)
  for (const remote of remotes) {
    if (leadsToTemplate(remote, '--push')) run(`Git: no push to the template through ${remote}`, ['git', 'config', '--replace-all', `remote.${remote}.pushurl`, noPush, '[Tt]omkwa/[Rr]eact-[Qq]uality-[Kk]it'])
  }
  if (leadsToTemplate('origin') && !remotes.includes('harness')) run('Git: the template is no longer origin', ['git', 'remote', 'rename', 'origin', 'harness'])
  const copies = git('remote').split('\n').filter((remote) => remote && (leadsToTemplate(remote) || addresses(remote, '--push').includes(noPush)))
  if (copies.length === 0) return 'left as it was'
  return `no push to the template any more (remote ${copies.join(', ')}). ${git('remote', 'get-url', 'origin') ? 'Push to a repository of your own' : 'Add your own repository as "origin"'}`
}

function nameTheApplication() {
  const html = name.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
  changeJson('package.json', (data) => (data.name = packageName))
  changeJson('package-lock.json', (data) => (data.name = data.packages[''].name = packageName))
  change('index.html', (text) => text.replace(/<title>.*?<\/title>/s, () => `<title>${html}</title>`))
  change('README.md', (text) => text.replace(/^# .*/, () => `# ${name}`))
}

const freePort = () =>
  new Promise((resolve, reject) => {
    const server = createServer().on('error', reject)
    server.listen(0, () => {
      const { port } = server.address()
      server.close(() => resolve(String(port)))
    })
  })

function removeItself() {
  change('README.md', (text) => text.replace(/<!-- setallup -->.*?<!-- \/setallup -->\n*/s, ''))
  for (const skill of skills) {
    rmSync(at(skill), { recursive: true, force: true })
    for (let parent = dirname(skill); parent !== '.'; parent = dirname(parent)) {
      if (existsSync(at(parent)) && readdirSync(at(parent)).length === 0) rmdirSync(at(parent))
    }
  }
}

function stop(reason) {
  console.error(`\nsetallup stopped: ${reason}\nThe skill is still here. Correct the cause and run the same command again.`)
  process.exit(1)
}

if (!packageName) stop('give the name of the application, with at least one letter or digit: node .agents/skills/setallup/setallup.mjs "My application"')
if (Number(process.versions.node.split('.')[0]) < 24) stop(`Node 24 or newer is needed, this is ${process.version}`)

try {
  const repository = separateFromTemplate()
  run('Packages of the application', ['npm', 'ci', '--include=dev', '--no-audit', '--no-fund'])
  run('Packages of the checks', ['npm', 'ci', '--prefix', 'quality', '--include=dev', '--ignore-scripts', '--no-audit', '--no-fund'])
  run('Browsers for the tests', ['npx', 'playwright', 'install', 'chromium', 'webkit'])
  nameTheApplication()
  run('Types, rules, layers', ['npm', 'run', 'check'])
  run('Logic and fake API', ['npm', 'test'])
  run('Built application in a browser, desktop and iPad', ['npx', 'playwright', 'test', '--grep', 'LIST-01|NOTE-01'], { CI: '1', PORT: await freePort() })
  removeItself()
  const { dependencies, devDependencies } = readJson('package.json')
  const main = Object.entries({ ...dependencies, ...devDependencies }).filter(([id]) => /^(@tanstack\/.*|react|vite|tailwindcss|typescript|@playwright\/test)$/.test(id))
  console.log(`\n== Ready: ${name} (${packageName})`)
  for (const [id, version] of main) console.log(`${id} ${version}`)
  console.log(`Git: ${repository}\nThe setallup skill has removed itself.\nStart: npm run dev`)
} catch (error) {
  const isLinux = process.platform === 'linux'
  stop(`${error.message}${isLinux ? '\nIf a browser did not start, it may need system libraries: sudo npx playwright install-deps chromium webkit' : ''}`)
}
