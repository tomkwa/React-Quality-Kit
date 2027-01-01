const { existsSync, readFileSync } = require('node:fs')
const hasNamedColors = existsSync('src/index.css') && readFileSync('src/index.css', 'utf8').includes('--color-good:')
const rule = (name, from, to) => ({ name, severity: 'error', from, to })
module.exports = {
  forbidden: [
    rule('no-cycles', { path: '^src/' }, { circular: true }),
    rule(
      'domain-is-independent',
      { path: '^src/domain/' },
      {
        path: '^src/(?!domain/)|(^|/)node_modules/(react|react-dom|next|zustand|@tanstack/react-query)(/|$)',
      },
    ),
    rule(
      'no-upward-imports',
      { path: '^src/(components|hooks|queries|stores|integrations|domain)/' },
      { path: '^src/(features|app|pages|routes)/' },
    ),
    ...(existsSync('src/routes/__root.tsx')
      ? [rule('pages-know-no-pages', { path: '^src/features/([^/.]+)' }, { path: '^src/features/', pathNot: '^src/features/$1[./]' }),
          rule('routes-know-no-routes', { path: '^src/routes/', pathNot: '\\.test\\.[jt]sx?$' }, { path: '^src/routes/', pathNot: '/-' })]
      : []),
    rule('no-route-imports-from-features', { path: '^src/features/' }, { path: '^src/(app|pages|routes)/' }),
    rule(
      'adapters-do-not-import-ui',
      { path: '^src/(queries|stores|integrations)/' },
      { path: '^src/(components|hooks)/' },
    ),
    rule('integrations-know-no-queries', { path: '^src/integrations/' }, { path: '^src/(queries|stores)/' }),
    rule('network-only-through-api', { path: '^src/', pathNot: '^src/(queries/api|integrations/fetchInTime(\\.test)?)\\.ts$' }, { path: '^src/integrations/fetchInTime' }),
    rule('one-api-client', { path: '^src/', pathNot: '^src/queries/api\\.ts$' }, { path: '(^|/)openapi-fetch(/|$)' }),
    ...(hasNamedColors
      ? [
          rule('kit-library-only-in-the-kit', { path: '^src/', pathNot: '^src/components/ui/' }, { path: '(^|/)node_modules/(@base-ui|@radix-ui|class-variance-authority)(/|$)' }),
          rule('virtual-list-only-in-an-adapter', { path: '^src/', pathNot: '^src/integrations/' }, { path: '(^|/)node_modules/@tanstack/react-virtual(/|$)' }),
        ]
      : []),
    ...(existsSync('src/queries/api.ts')
      ? [rule('query-library-only-in-queries', { path: '^src/', pathNot: '^src/(queries/|main\\.|routes/__root\\.)' }, { path: '(^|/)node_modules/@tanstack/react-query(/|$)' })]
      : []),
    rule('server-types-only-in-queries', { path: '^src/', pathNot: '^src/queries/' }, { path: '^src/queries/[^/]+\\.gen\\.' }),
    rule('no-fake-api-in-the-app', { path: '^src/' }, { path: '^(mock|e2e)/' }),
    rule(
      'local-imports-resolve',
      { path: '^src/' },
      {
        couldNotResolve: true,
        path: '^(\\.|@/)',
        pathNot: '\\.(css|scss|sass|less|svg|png|jpg|webp|woff2?)($|\\?)',
      },
    ),
  ],
  options: {
    tsConfig: { fileName: existsSync('tsconfig.app.json') ? 'tsconfig.app.json' : 'tsconfig.json' },
    tsPreCompilationDeps: true,
    doNotFollow: { path: '(^|/)node_modules/' },
    exclude: { path: '(^|/)graphify-out/' },
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['import', 'require', 'node', 'default'],
      mainFields: ['module', 'main', 'types', 'typings'],
    },
  },
}
