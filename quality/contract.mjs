import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

const writes = ['post', 'put', 'patch', 'delete']

export function contractProblems(contract) {
  const resolve = (node) =>
    node?.$ref ? node.$ref.slice(2).split('/').reduce((place, name) => place?.[name.replaceAll('~1', '/').replaceAll('~0', '~')], contract) : node
  return Object.entries(contract.paths).flatMap(([path, operations]) =>
    writes.flatMap((method) => {
      const operation = operations[method]
      if (!operation) return []
      const name = `${method.toUpperCase()} ${path}`
      const reason = operation['x-writes-nothing']
      if (reason !== undefined) {
        return typeof reason === 'string' && reason.trim() ? [] : [`${name}: x-writes-nothing has to say why`]
      }
      const needed = ['Idempotency-Key', ...(path.includes('{') ? ['If-Match'] : [])]
      const headers = [...(operations.parameters ?? []), ...(operation.parameters ?? [])].map(resolve).filter((parameter) => parameter?.in === 'header')
      const isRequired = new Map(headers.map((parameter) => [parameter.name.toLowerCase(), parameter.required === true]))
      return needed
        .filter((header) => !isRequired.get(header.toLowerCase()))
        .map((header) => `${name}: required header ${header} is missing. If it writes nothing, say why in x-writes-nothing`)
    }),
  )
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const problems = contractProblems(JSON.parse(readFileSync('contract/openapi.json', 'utf8')))
  for (const problem of problems) console.error(problem)
  if (problems.length) process.exitCode = 1
}
