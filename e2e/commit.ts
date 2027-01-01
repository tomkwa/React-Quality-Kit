import { execFileSync } from 'node:child_process'

const git = (...words: string[]) => execFileSync('git', words, { encoding: 'utf8' }).trim()

// An acceptance is worth something only for a commit that others can fetch.
export default function nameTheCommit() {
  if (git('status', '--porcelain')) throw Error('Acceptance is about a commit. Commit or remove the changes first.')
  console.log(`Commit ${git('rev-parse', 'HEAD')}`)
}
