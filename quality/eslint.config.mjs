// Standalone ESLint 10 flat config. Run from the application's root.
// npm ci --prefix quality && node quality/run.mjs lint
import { defineConfig, globalIgnores } from 'eslint/config'
import js from '@eslint/js'
import ts from 'typescript-eslint'
import globals from 'globals'
import react from '@eslint-react/eslint-plugin'
import hooks from 'eslint-plugin-react-hooks'
import query from '@tanstack/eslint-plugin-query'
import next from '@next/eslint-plugin-next'
import { readFileSync } from 'node:fs'
import { relative } from 'node:path'

const manifest = JSON.parse(readFileSync('package.json', 'utf8'))
const isNext = Boolean(manifest.dependencies?.next || manifest.devDependencies?.next)
const files = ['src/**/*.{js,jsx,ts,tsx,mts,cts,mjs,cjs}']
const effects = new Set(['useEffect', 'useLayoutEffect', 'useInsertionEffect'])
const memo = new Set(['useMemo', 'useCallback', 'memo'])
const prop = (n) => (!n?.computed ? n?.property?.name : n.property?.value)
const key = (n) => n?.name ?? n?.value
const rule = (create, type = 'problem') => ({ meta: { type, schema: [] }, create })
const report = (context, node, message) => context.report({ node, message })
const projectPath = (ctx) => relative(ctx.cwd, ctx.filename).replaceAll('\\', '/')

// Named aliases, namespaces, direct destructuring and common forwarding patterns.
// Do not use a blanket ban on properties named "useEffect" on unrelated objects.
function reactNames(ctx) {
  const namespaces = new Set(['React'])
  const names = new Map()
  for (const n of ctx.sourceCode.ast.body) {
    if (n.type !== 'ImportDeclaration' || n.source.value !== 'react') continue
    for (const s of n.specifiers) {
      if (s.type === 'ImportSpecifier' && key(s.imported) !== 'default') {
        names.set(s.local.name, key(s.imported))
      } else namespaces.add(s.local.name)
    }
  }
  const isReact = (n) => n?.type === 'Identifier' && namespaces.has(n.name)
  const resolve = (n) =>
    n?.type === 'Identifier'
      ? (names.get(n.name) ?? n.name)
      : n?.type === 'MemberExpression' && isReact(n.object)
        ? prop(n)
        : undefined
  return { names, namespaces, resolve, isReact }
}
function note(ctx, node, tag) {
  const line = node.loc.start.line
  return ctx.sourceCode
    .getAllComments()
    .some(
      (c) =>
        c.loc.end.line === line - 1 &&
        c.value.trim().startsWith(tag + ' ') &&
        c.value.trim().slice(tag.length).trim().length >= 12,
    )
}

const local = {
  rules: {
    'effect-boundary': rule((ctx) => {
      const allowed = projectPath(ctx).startsWith('src/integrations/')
      const { names, namespaces, resolve, isReact } = reactNames(ctx)
      const reject = (n) =>
        report(
          ctx,
          n,
          'Raw effects belong in src/integrations/ only. Export a domain-specific hook instead of forwarding React APIs.',
        )
      return {
        ImportDeclaration(n) {
          if (allowed || n.source.value !== 'react') return
          for (const s of n.specifiers) if (effects.has(key(s.imported))) reject(s)
        },
        ExportAllDeclaration(n) {
          if (n.source.value === 'react') reject(n)
        },
        ExportNamedDeclaration(n) {
          for (const s of n.specifiers) {
            if (
              n.source?.value === 'react' &&
              (effects.has(key(s.local)) ||
                key(s.local) === 'default' ||
                s.type === 'ExportNamespaceSpecifier')
            )
              reject(s)
            if (!n.source && (effects.has(resolve(s.local)) || isReact(s.local))) reject(s)
          }
        },
        ExportDefaultDeclaration(n) {
          if (effects.has(resolve(n.declaration)) || isReact(n.declaration)) reject(n)
        },
        ImportExpression(n) {
          if (n.source.value === 'react') reject(n)
        },
        VariableDeclarator(n) {
          if (isReact(n.init)) {
            if (n.id.type === 'Identifier') namespaces.add(n.id.name)
            if (n.id.type === 'ObjectPattern')
              for (const p of n.id.properties) {
                if (p.type === 'RestElement') {
                  namespaces.add(p.argument.name)
                  continue
                }
                if (effects.has(key(p.key))) {
                  if (!allowed) reject(p)
                  if (p.value.type === 'Identifier') names.set(p.value.name, key(p.key))
                }
              }
          }
          // Keep integration calls explicit so forwarding an effect isn't a loophole.
          if (effects.has(resolve(n.init))) reject(n)
        },
        MemberExpression(n) {
          if (!isReact(n.object)) return
          if (n.computed && typeof prop(n) !== 'string') reject(n)
          else if (!allowed && effects.has(prop(n))) reject(n)
        },
        CallExpression(n) {
          if (n.callee.name === 'require' && n.arguments[0]?.value === 'react') reject(n)
          const name = resolve(n.callee)
          if (!effects.has(name)) return
          if (!allowed) reject(n)
          else if (!note(ctx, n, '@sync'))
            report(
              ctx,
              n,
              'Immediately above this call write // @sync <external resource and cleanup strategy> (12+ characters).',
            )
        },
      }
    }),
    'no-suppression': rule((ctx) => ({
      Program() {
        for (const c of ctx.sourceCode.getAllComments()) {
          if (
            /(?:^|\n)\s*\*?\s*(?:(?:eslint|oxlint)(?:\b|-)|@ts-(?:ignore|nocheck|expect-error)\b)/u.test(
              c.value,
            )
          ) {
            report(ctx, c, 'Do not silence lint or TypeScript. Fix the issue or review the central policy.')
          }
        }
      },
    })),
    'stable-key': rule((ctx) => ({
      JSXAttribute(n) {
        if (n.name.name !== 'key' || n.value?.type !== 'JSXExpressionContainer') return
        const expression = ctx.sourceCode.getText(n.value.expression)
        if (
          /\b(?:Math\.random|crypto\.randomUUID|Date\.now|performance\.now|nanoid|uuidv4)\s*\(/u.test(
            expression,
          )
        ) {
          report(ctx, n, 'Use an existing, stable record identifier as key.')
        }
      },
    })),
    review: rule((ctx) => {
      const { resolve } = reactNames(ctx)
      const counts = new Map()
      return {
        CallExpression(n) {
          const name = resolve(n.callee)
          if (memo.has(name) && !note(ctx, n, '@perf'))
            report(
              ctx,
              n,
              'Review manual memoization. Document the measurement or identity contract with // @perf ...',
            )
          if (/^use[A-Z]\w*Store$/u.test(name ?? '') && !n.arguments.length)
            report(ctx, n, 'Review subscription to a whole store. Prefer a narrow selector.')
          if (name !== 'useState') return
          const fn = ctx.sourceCode
            .getAncestors(n)
            .reverse()
            .find((a) =>
              ['FunctionDeclaration', 'ArrowFunctionExpression', 'FunctionExpression'].includes(a.type),
            )
          if (!fn) return
          const stat = counts.get(fn) ?? { total: 0, bool: 0 }
          stat.total++
          if (typeof n.arguments[0]?.value === 'boolean') stat.bool++
          counts.set(fn, stat)
          if (stat.total === 6) report(ctx, n, 'More than five state hooks. Check ownership and duplication.')
          if (stat.bool === 3 && typeof n.arguments[0]?.value === 'boolean')
            report(
              ctx,
              n,
              'Three boolean states. Could a discriminated union exclude impossible combinations?',
            )
        },
        JSXOpeningElement(n) {
          if (/^[A-Z]/u.test(n.name?.name ?? '') && n.attributes.length > 8)
            report(ctx, n, 'More than eight JSX attributes. Review component API.')
        },
        "Program > ExpressionStatement[directive='use client']"(n) {
          if (isNext && /\/(?:layout|page)\.[jt]sx?$/u.test(projectPath(ctx)))
            report(ctx, n, 'Check whether a smaller interactive child can own this client boundary.')
        },
      }
    }, 'suggestion'),
  },
}
const reactPreset = react.configs['recommended-typescript']
export default defineConfig([
  globalIgnores([
    '**/node_modules/**',
    '**/dist/**',
    '**/build/**',
    '**/.next/**',
    '**/coverage/**',
    '**/graphify-out/**',
    'quality/**',
  ]),
  { linterOptions: { noInlineConfig: true, reportUnusedDisableDirectives: 'error' } },
  {
    files,
    extends: [js.configs.recommended],
    languageOptions: {
      globals: { ...globals.browser, ...globals.nodeBuiltin },
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    plugins: { ...reactPreset.plugins, 'react-hooks': hooks, '@tanstack/query': query, project: local },
    settings: reactPreset.settings,
    rules: {
      ...hooks.configs.flat.recommended.rules,
      ...query.configs['flat/recommended'][0].rules,
      'react-hooks/exhaustive-deps': 'error',
      '@tanstack/query/no-rest-destructuring': 'error',
      '@eslint-react/no-array-index-key': 'error',
      '@eslint-react/no-missing-key': 'error',
      '@eslint-react/no-duplicate-key': 'error',
      '@eslint-react/no-nested-component-definitions': 'error',
      '@eslint-react/no-nested-lazy-component-declarations': 'error',
      '@eslint-react/no-direct-mutation-state': 'error',
      '@eslint-react/no-unstable-context-value': 'warn',
      '@eslint-react/no-unstable-default-props': 'warn',
      '@eslint-react/no-unnecessary-use-memo': 'warn',
      '@eslint-react/no-unnecessary-use-callback': 'warn',
      '@eslint-react/dom/no-dangerously-set-innerhtml': 'error',
      '@eslint-react/dom/no-script-url': 'error',
      '@eslint-react/dom/no-void-elements-with-children': 'error',
      '@eslint-react/web-api/no-leaked-event-listener': 'error',
      '@eslint-react/web-api/no-leaked-interval': 'error',
      '@eslint-react/web-api/no-leaked-resize-observer': 'error',
      '@eslint-react/web-api/no-leaked-timeout': 'warn',
      'project/effect-boundary': 'error',
      'project/no-suppression': 'error',
      'project/stable-key': 'error',
      'project/review': 'warn',
      'no-param-reassign': ['error', { props: true }],
      'no-return-assign': ['error', 'always'],
      'no-eval': 'error',
      'no-restricted-syntax': [
        'error',
        {
          selector:
            'JSXAttribute[name.name="key"] > JSXExpressionContainer > Identifier[name=/^(index|idx)$/]',
          message: 'Prefer a stable record ID to a positional key.',
        },
      ],
      complexity: ['warn', 10],
      'max-depth': ['warn', 3],
      'max-lines': ['warn', { max: 400, skipBlankLines: true, skipComments: true }],
      'max-lines-per-function': ['warn', { max: 200, skipBlankLines: true, skipComments: true }],
    },
  },
  {
    files: ['src/**/*.{ts,tsx,mts,cts}'],
    extends: [ts.configs.recommendedTypeChecked],
    languageOptions: { parserOptions: { projectService: true, tsconfigRootDir: process.cwd() } },
    rules: {
      '@eslint-react/no-implicit-key': 'error',
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-non-null-assertion': 'error',
      '@typescript-eslint/no-floating-promises': ['error', { ignoreVoid: false }],
      '@typescript-eslint/no-misused-promises': 'error',
      '@typescript-eslint/no-unnecessary-type-assertion': 'error',
      '@typescript-eslint/switch-exhaustiveness-check': 'error',
      '@typescript-eslint/consistent-type-imports': 'warn',
      'no-restricted-syntax': [
        'error',
        {
          selector: 'TSAsExpression > TSAsExpression.expression[typeAnnotation.type="TSUnknownKeyword"]',
          message: 'Avoid double assertions via unknown. Validate or narrow the value.',
        },
      ],
    },
  },
  ...(isNext
    ? [
        {
          files,
          plugins: { '@next/next': next },
          rules: { ...next.configs.recommended.rules, ...next.configs['core-web-vitals'].rules },
        },
      ]
    : []),
])
