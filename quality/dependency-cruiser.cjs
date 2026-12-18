// Adapt layers after checking the actual import graph. Matches resolved paths.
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
      { path: '^src/(features|app|pages)/' },
    ),
    rule('no-route-imports-from-features', { path: '^src/features/' }, { path: '^src/(app|pages)/' }),
    rule(
      'adapters-do-not-import-ui',
      { path: '^src/(queries|stores|integrations)/' },
      { path: '^src/(components|hooks)/' },
    ),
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
    tsConfig: { fileName: 'tsconfig.json' },
    tsPreCompilationDeps: true,
    doNotFollow: { path: '(^|/)node_modules/' },
    exclude: { path: '(^|/)(graphify-out|coverage|dist|\\.next)/' },
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['import', 'require', 'node', 'default'],
      mainFields: ['module', 'main', 'types', 'typings'],
    },
  },
}
