// Optional local inspection. No CLI installation or remote model calls here.
import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'

const [command, ...args] = process.argv.slice(2)
if (
  !existsSync('src') ||
  !['build', 'def', 'importers', 'callers', 'path', 'explain', 'query'].includes(command)
) {
  console.error(
    'From app root use node quality/graph.mjs build|def|callers|importers|path|explain|query [arguments]',
  )
  process.exit(2)
}
const commands =
  command === 'build'
    ? [
        ['extract', '.', '--code-only'],
        ['cluster-only', '.'],
      ]
    : [[command, ...args]]
for (const argv of commands) {
  const result = spawnSync('graphify', argv, {
    cwd: 'src',
    stdio: 'inherit',
    env: {
      ...process.env,
      GRAPHIFY_BACKEND: 'none',
      GRAPHIFY_QUERY_LOG_DISABLE: '1',
      GRAPHIFY_NO_AUTO_REFRESH: '1',
    },
  })
  if (result.error) console.error('Graphify unavailable. See docs/graphify.md.', result.error.message)
  if (result.status !== 0) process.exit(result.status ?? 1)
}
