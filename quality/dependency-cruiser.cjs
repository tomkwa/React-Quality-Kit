const { existsSync } = require('node:fs')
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
