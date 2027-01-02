import { defineConfig, globalIgnores } from 'eslint/config'
import js from '@eslint/js'
import ts from 'typescript-eslint'
import globals from 'globals'
import react from '@eslint-react/eslint-plugin'
import hooks from 'eslint-plugin-react-hooks'
import query from '@tanstack/eslint-plugin-query'
import next from '@next/eslint-plugin-next'
import { existsSync, readFileSync } from 'node:fs'
import { relative } from 'node:path'

const manifest = JSON.parse(readFileSync('package.json', 'utf8'))
const isNext = Boolean(manifest.dependencies?.next || manifest.devDependencies?.next)
const apiClient = 'src/queries/api.ts'
const numberColor = /#(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})(?![\w-])|\b(?:rgb|hsl|hwb|lab|lch|oklab|oklch|color)a?\(/iu
const wordColor =
  /(?<![\w-])(?:aliceblue|antiquewhite|aqua|aquamarine|azure|beige|bisque|black|blanchedalmond|blue|blueviolet|brown|burlywood|cadetblue|chartreuse|chocolate|coral|cornflowerblue|cornsilk|crimson|cyan|(?:dark|light|medium|deep|pale|hot)[a-z]*(?:blue|cyan|gr[ae]y|green|pink|red|orange|orchid|salmon|violet|magenta|khaki|turquoise|purple|yellow|coral|aquamarine|goldenrod|goldenrodyellow)|dimgr[ae]y|dodgerblue|firebrick|floralwhite|forestgreen|fuchsia|gainsboro|ghostwhite|gold|goldenrod|gr[ae]y|green|greenyellow|honeydew|indianred|indigo|ivory|khaki|lavender|lavenderblush|lawngreen|lemonchiffon|lime|limegreen|linen|magenta|maroon|midnightblue|mintcream|mistyrose|moccasin|navajowhite|navy|oldlace|olive|olivedrab|orange|orangered|orchid|papayawhip|peachpuff|peru|pink|plum|powderblue|purple|rebeccapurple|red|rosybrown|royalblue|saddlebrown|salmon|sandybrown|seagreen|seashell|sienna|silver|skyblue|slateblue|slategr[ae]y|snow|springgreen|steelblue|tan|teal|thistle|tomato|turquoise|violet|wheat|white|whitesmoke|yellow|yellowgreen)(?![\w-])/iu
// Names from src/index.css and pictures say nothing about a color by themselves.
const hasRawColor = (value) => [value.replace(/(?:var|url)\([^)]*\)/gu, '')].some((rest) => numberColor.test(rest) || wordColor.test(rest))
const colored = '(?:text|bg|border|ring|ring-offset|inset-ring|outline|fill|stroke|from|via|to|shadow|inset-shadow|drop-shadow|text-shadow|accent|caret|decoration|divide|placeholder)(?:-[trblxyse])?'
const palette = '(?:red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|slate|gray|zinc|neutral|stone)-(?:50|[1-9]00|950)'
const placed = '[a-z-]*(?:color|background|border|outline|shadow|fill|stroke)'
const classColor = {
  test: (value) =>
    new RegExp(`(?:^|[\\s:!])${colored}-(?:${palette}|black|white)(?![\\w-])`, 'u').test(value) ||
    [...value.matchAll(new RegExp(`(?:^|[\\s:!])(?:${colored}-\\[|\\[(?=[a-z-]+:)${placed}[a-z-]*:)([^\\]]*)\\]`, 'gu'))].some(([, inside]) => hasRawColor(inside.replaceAll('_', ' '))),
}
const routerRoot = 'src/routes/__root.tsx'
const routeTree = 'src/routeTree.gen.ts'
// The address of every page as an expression: /orders/$orderId also matches /orders/7 and the bare /orders/ before a number.
// A page made only of changing parts, such as /$name, would match every text with a slash, so only its links are checked.
const pages = [...(existsSync(routeTree) ? readFileSync(routeTree, 'utf8') : '').matchAll(/fullPath: '(\/[^']+)'/gu)]
  .map(([, path]) => path.replace(/\/$/u, ''))
  .flatMap((path) => [path, path.replace(/\/\$[^/]*$/u, '')])
  .filter((path) => path.split('/').some((part) => part && !part.startsWith('$')))
  .map((path) => new RegExp(`^${path.replace(/[.*+?^{}()|[\]\\]/gu, '\\$&').replace(/\$\w*/gu, '[^/]+')}$`, 'u'))
const shared = ['components', 'hooks', 'integrations', 'queries', 'stores', 'domain'].map((layer) => `src/${layer}/**`)
// An application asks for one look by naming its colors. One that only installed the kit keeps its own.
const styles = 'src/index.css'
const hasNamedColors = existsSync(styles) && readFileSync(styles, 'utf8').includes('--color-good:')
const languageTable = 'src/domain/language.ts'
const files = ['src/**/*.{js,jsx,ts,tsx,mts,cts,mjs,cjs}']
const effects = new Set(['useEffect', 'useLayoutEffect', 'useInsertionEffect'])
const hook = /^use[A-Z]/u
const referenceDirective =
  /^\/\s*<reference\s+(?:(?:types|path|lib|preserve|resolution-mode)=(?:"[^"]*"|'[^']*')\s*)+\/>\s*$/u
const prop = (n) => (!n?.computed ? n?.property?.name : n.property?.value)
const key = (n) => n?.name ?? n?.value
const rule = (create, type = 'problem') => ({ meta: { type, schema: [] }, create })
const report = (context, node, message) => context.report({ node, message })
const projectPath = (ctx) => relative(ctx.cwd, ctx.filename).replaceAll('\\', '/')
const text = (n) =>
  n?.type === 'TemplateLiteral' && !n.expressions.length ? n.quasis[0].value.cooked : n?.value
const isReactSource = (path) => path === 'react' || /(?:^|\/)node_modules\/react(?:\/|$)/u.test(path)
const prefixed = (n) =>
  n?.type === 'TemplateLiteral' && /^[^/]*\/(?!.*node_modules)/u.test(n.quasis[0].value.cooked)
const called = (n) => n.parent.type === 'CallExpression' && n.parent.callee === n
const used = (n) => called(n) || n.parent.type === 'TSTypeQuery'
const qualifies = (n) =>
  (n.parent.type === 'MemberExpression' && n.parent.object === n) ||
  n.parent.type === 'TSQualifiedName' ||
  n.parent.type === 'TSTypeQuery' ||
  n.parent.type === 'JSXMemberExpression'

function reactNames(ctx) {
  const namespaces = new Set(['React'])
  const names = new Map()
  for (const n of ctx.sourceCode.ast.body) {
    if (n.type !== 'ImportDeclaration' || !isReactSource(n.source.value)) continue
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
  return { resolve, isReact }
}

const local = {
  rules: {
    'effect-boundary': rule((ctx) => {
      const allowed = projectPath(ctx).startsWith('src/integrations/')
      const { resolve, isReact } = reactNames(ctx)
      const reject = (n) =>
        report(
          ctx,
          n,
          'Raw effects belong in src/integrations/ only, called directly as useEffect(...) or React.useEffect(...). Export a domain-specific hook instead of forwarding React APIs.',
        )
      const rename = (n) =>
        report(
          ctx,
          n,
          'Call React hooks directly under their own names, with the namespace imported as React. Renamed or forwarded hooks escape the hook rules.',
        )
      const dynamic = (n) =>
        report(
          ctx,
          n,
          'Load modules by a static path or a template with a path prefix, and call require directly. Computed loading can smuggle React in.',
        )
      const load = (n, source) => {
        const path = text(source)
        if (typeof path !== 'string') return prefixed(source) || dynamic(n)
        if (isReactSource(path)) reject(n)
      }
      const references = (s) =>
        ctx.sourceCode.getDeclaredVariables(s).flatMap((v) => v.references.map((r) => r.identifier))
      return {
        ImportDeclaration(n) {
          if (!isReactSource(n.source.value)) return
          for (const s of n.specifiers) {
            const name = s.type === 'ImportSpecifier' ? key(s.imported) : 'default'
            if (name === 'default') {
              if (s.local.name !== 'React') rename(s)
              for (const id of references(s)) if (!qualifies(id)) reject(id)
            } else if (hook.test(name)) {
              if (s.local.name !== name) rename(s)
              for (const id of references(s)) if (!used(id)) rename(id)
            }
            if (effects.has(name) && !allowed) reject(s)
          }
        },
        TSImportEqualsDeclaration(n) {
          if (isReactSource(n.moduleReference.expression?.value)) reject(n)
        },
        ExportAllDeclaration(n) {
          if (isReactSource(n.source.value)) reject(n)
        },
        ExportNamedDeclaration(n) {
          if (!isReactSource(n.source?.value)) return
          for (const s of n.specifiers)
            if (
              hook.test(key(s.local)) ||
              key(s.local) === 'default' ||
              s.type === 'ExportNamespaceSpecifier'
            )
              reject(s)
        },
        ImportExpression(n) {
          load(n, n.source)
        },
        MemberExpression(n) {
          if (!isReact(n.object)) return
          const name = prop(n)
          if (name === 'default' || typeof name !== 'string') reject(n)
          else if (hook.test(name) && (n.computed || !called(n))) rename(n)
          else if (effects.has(name) && !allowed) reject(n)
        },
        CallExpression(n) {
          if (n.callee.name === 'require' || prop(n.callee) === 'require') load(n, n.arguments[0])
          if (!allowed && n.callee.type === 'Identifier' && effects.has(resolve(n.callee))) reject(n)
        },
        'Program:exit'() {
          const scope = ctx.sourceCode.scopeManager.globalScope
          for (const r of [...scope.through, ...(scope.set.get('require')?.references ?? [])])
            if (r.identifier.name === 'require' && !called(r.identifier)) dynamic(r.identifier)
        },
      }
    }),
    'no-comments': rule((ctx) => ({
      Program() {
        const declaration = /\.d\.[cm]?ts$/u.test(ctx.filename)
        for (const c of ctx.sourceCode.getAllComments()) {
          if (declaration && c.type === 'Line' && referenceDirective.test(c.value)) continue
          report(
            ctx,
            c,
            'No comments in source. Put intent in names, types and tests, and rationale in the pull request.',
          )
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
    'one-client': rule((ctx) => {
      const isQuery = projectPath(ctx).startsWith('src/queries/')
      const names = new Set(['api'])
      const isApi = (n) => (n?.type === 'Identifier' ? names.has(n.name) : prop(n) === 'api')
      const reach = (n) => report(ctx, n, 'Send requests from src/queries/ only. Call api.POST(...) directly, under its own name.')
      const check = (n, name) => {
        if (name === 'sendBeacon') report(ctx, n, 'Send requests from src/queries/. Nobody hears the answer to a beacon.')
      }
      const isRequest = (name) => typeof name !== 'string' || /^(?:GET|POST|PUT|PATCH|DELETE|request)$/u.test(name)
      const source = (n) => {
        const from = n.source?.value
        if (/^(?:\.\.?|@\/queries)\/(?:.*\/)?api(?:\.ts)?$/u.test(from)) client(n)
      }
      const client = (n) => {
        if (n.type === 'ExportAllDeclaration') reach(n)
        for (const s of n.specifiers ?? []) {
          if (key(s.type === 'ExportSpecifier' ? s.local : s.imported) !== 'api') continue
          if (s.type === 'ExportSpecifier') reach(s)
          else names.add(s.local.name)
          for (const { identifier } of ctx.sourceCode.getDeclaredVariables(s).flatMap((v) => v.references))
            if (identifier.parent.object !== identifier && identifier.parent.type !== 'TSTypeQuery') reach(identifier)
        }
      }
      return {
        ImportDeclaration: source,
        ExportNamedDeclaration: source,
        ExportAllDeclaration: source,
        MemberExpression(n) {
          check(n, prop(n))
          if (isApi(n.object) && isRequest(prop(n)) && !(isQuery && called(n))) reach(n)
        },
        'ObjectPattern > Property'(n) {
          check(n, key(n.key))
          const { init, right } = n.parent.parent
          if (isApi(init ?? right) && isRequest(key(n.key))) reach(n)
          if (/^(?:window|globalThis|self)$/u.test((init ?? right)?.name) && /^(?:fetch|XMLHttpRequest|localStorage|sessionStorage|indexedDB)$/u.test(key(n.key)))
            report(ctx, n, 'Use the network and the browser memory under their own names, so that the checks see them.')
        },
      }
    }),
    'texts-in-languages': rule((ctx) => {
      const message = 'A text for people lives in a *.texts.ts file, in every language at once. Show it with useTexts(texts). Only the name of a page in the menu stays in its route, inside inLanguages(...).'
      const technical = /^(?:className|class|style|id|key|type|role|name|href|src|to|from|rel|target|lang|autoComplete|inputMode|htmlFor|data-.+)$/u
      const spoken = /^(?:aria-(?:label|description|placeholder|roledescription|valuetext)|title|alt|placeholder|label|text)$/u
      const hasWord = (value) => typeof value === 'string' && /\p{L}{2}/u.test(value)
      const isSentence = (value) => typeof value === 'string' && (/[^\p{ASCII}]/u.test(value) && /\p{L}/u.test(value) || /^\p{Lu}[\p{L}’']*[ ,]+\p{L}.*$/su.test(value))
      const values = (n) => (n.type === 'TemplateLiteral' ? n.quasis.map((q) => q.value.cooked) : [n.value])
      const shownIn = (n) => {
        let child = n
        for (let at = n.parent; at; child = at, at = at.parent) {
          if (at.type === 'JSXAttribute') return at
          if (at.type === 'JSXExpressionContainer') return at.parent.type === 'JSXAttribute' ? at.parent : at
          const isPassed =
            (at.type === 'ConditionalExpression' && at.test !== child) ||
            (at.type === 'LogicalExpression' && !(at.operator === '&&' && at.left === child)) ||
            (at.type === 'BinaryExpression' && at.operator === '+') ||
            at.type === 'TemplateLiteral'
          if (!isPassed) return undefined
        }
        return undefined
      }
      const isButton = ({ attributes }) => attributes.some((a) => key(a.name) === 'type' && /^(?:button|submit|reset)$/u.test(a.value?.value))
      const isInLanguages = (n) => projectPath(ctx).startsWith('src/routes/') && ctx.sourceCode.getAncestors(n).some((at) => at.type === 'CallExpression' && at.callee.name === 'inLanguages')
      const isForProgrammers = (n) => n.parent.type === 'NewExpression' && /Error$/u.test(n.parent.callee.name ?? '')
      const check = (n) => {
        const found = values(n)
        const place = shownIn(n)
        const attribute = place?.type === 'JSXAttribute' ? key(place.name) : undefined
        if (attribute && technical.test(attribute)) return
        const isShown = place && (!attribute || spoken.test(attribute) || (attribute === 'value' && isButton(place.parent))) && found.some(hasWord)
        if (isShown || (found.some(isSentence) && !isForProgrammers(n) && !isInLanguages(n))) report(ctx, n, message)
      }
      return {
        JSXText(n) {
          if (hasWord(n.value)) report(ctx, n, message)
        },
        Literal: check,
        TemplateLiteral: check,
      }
    }),
    'pages-stay-below': rule((ctx) => {
      const reject = (n) =>
        report(ctx, n, 'A shared part knows no page, so that a page can be deleted without touching it. Take the address as a prop, or let the page register itself in staticData of its route.')
      const isQuery = projectPath(ctx).startsWith('src/queries/')
      const written = (n) => (n.type === 'TemplateLiteral' ? n.quasis.map((q) => q.value.cooked).join('x') : n.value)
      const pathIn = (n) => {
        const value = written(n)
        return typeof value === 'string' && /^\/(?!\/)/u.test(value) ? value.replace(/[?#].*$/su, '') : undefined
      }
      const isFileOrApi = (path) => /^\/api(?:\/|$)|\.\w+$/u.test(path)
      const isForServer = (n) =>
        /^TS(?:LiteralType|PropertySignature)$/u.test(n.parent.type) ||
        /^(?:Import|Export)/u.test(n.parent.type) ||
        ctx.sourceCode.getAncestors(n).some((at) => at.type === 'CallExpression' && at.callee.object?.name === 'api') ||
        (/^(?:Call|New)Expression$/u.test(n.parent.type) && /^(?:fetch|EventSource|WebSocket)$/u.test(n.parent.callee.name))
      const leads = (n) => {
        if (!n) return
        if (n.type === 'JSXExpressionContainer' || n.type === 'TSAsExpression' || n.type === 'TSSatisfiesExpression') leads(n.expression)
        else if (n.type === 'ConditionalExpression') [n.consequent, n.alternate].forEach(leads)
        else if (n.type === 'LogicalExpression') [n.left, n.right].forEach(leads)
        else if (n.type === 'AssignmentPattern') leads(n.right)
        else if (/^(?:Literal|TemplateLiteral)$/u.test(n.type)) {
          const path = pathIn(n)
          if (path && !isFileOrApi(path) && !isPage(path)) reject(n)
        }
      }
      const isPage = (path) => !isQuery && path !== '/' && pages.some((page) => page.test(path.replace(/(?<=.)\/$/u, '')))
      const check = (n) => {
        const path = pathIn(n)
        if (path && isPage(path) && !isFileOrApi(path) && !isForServer(n)) reject(n)
      }
      const isWay = (name) => /^(?:to|from|href)$/u.test(name)
      return {
        Literal: check,
        TemplateLiteral: check,
        JSXAttribute: (n) => isWay(key(n.name)) && leads(n.value),
        Property: (n) => isWay(key(n.key)) && leads(n.value),
        CallExpression: (n) => n.callee.name === 'getRouteApi' && leads(n.arguments[0]),
      }
    }),
    'look-in-the-kit': rule((ctx) => {
      const control = /^(?:button|input|select|textarea|label|dialog)$/u
      const drawn = /^(?:color|fill|stroke|stopColor|floodColor|lightingColor)$/u
      const size = /(?:^|[\s:!-])(?:[pm][trblxyse]?|gap(?:-[xy])?|space-[xy]|text|rounded(?:-[trbl]{1,2})?|tracking|leading)-\[(?![a-z]+:|var\()[^\]]*\d[^\]]*\]/u
      const isSizeKey = /^(?:padding|margin|gap|rowGap|columnGap|fontSize|lineHeight|letterSpacing|borderRadius)(?:Top|Right|Bottom|Left|Inline|Block)?$/u
      const reject = (n) =>
        report(ctx, n, 'A color has a name that says what it means, such as text-good or text-destructive. The names are in src/index.css, add one there when it is missing.')
      // Where the look is set: style on anything, and the color of an element of the browser. A prop of your own component may be called color.
      const isLook = (n) => {
        const place = ctx.sourceCode.getAncestors(n).findLast((at) => at.type === 'JSXAttribute')
        return place && (key(place.name) === 'style' || (drawn.test(key(place.name)) && /^[a-z]/u.test(place.parent.name.name ?? '')))
      }
      // style={{ fontFamily: 'Red Hat Display' }} names a font.
      const isStyleOfColor = (n) => {
        const around = ctx.sourceCode.getAncestors(n)
        const name = around.slice(around.findLastIndex((at) => at.type === 'JSXAttribute')).findLast((at) => at.type === 'Property')
        return !name || /^--|color|background|border|outline|shadow|fill|stroke|filter|mask|image|decoration|emphasis|rule/iu.test(key(name.key) ?? '')
      }
      const isQuestion = (n) => n.parent.type === 'BinaryExpression' && /^[!=<>]/u.test(n.parent.operator)
      const isNamedLikeColor = (n) => n.parent.type === 'Property' && n.parent.value === n && /^(?:color|fill|stroke|background|\w*Color)$/u.test(key(n.parent.key))
      const check = (n, value) => {
        const isOneOff = typeof value === 'string' && size.test(value)
        const isTypedSize = n.parent.type === 'Property' && n.parent.value === n && isSizeKey.test(key(n.parent.key)) && /[1-9]/u.test(value) && isLook(n)
        if (isOneOff || isTypedSize) report(ctx, n, 'Spaces, letters and corners come in the steps of the theme, such as p-3, text-sm or rounded-lg. A size used once makes every screen a little different.')
        if (typeof value !== 'string' || isQuestion(n)) return
        if (classColor.test(value) || (isLook(n) && isStyleOfColor(n) && hasRawColor(value)) || (isNamedLikeColor(n) && numberColor.test(value))) reject(n)
      }
      return {
        JSXOpeningElement(n) {
          if (control.test(n.name.name)) report(ctx, n, 'Take the control from src/components/ui/, so that it looks the same everywhere. Add it there when it is missing.')
        },
        Literal: (n) => check(n, n.value),
        TemplateElement: (n) => check(n, n.value.cooked),
      }
    }),
    'works-for-everybody': rule((ctx) => {
      const attributes = (n) => new Set(n.attributes.map((a) => (a.type === 'JSXSpreadAttribute' ? '...' : key(a.name))))
      const tag = (n) => n.name.name ?? ''
      const isControl = (n) => /^(?:a|button|Button|Link)$/u.test(tag(n))
      const holds = (n, test) => n?.type === 'JSXElement' ? test(n.openingElement) || n.children.some((child) => holds(child, test)) : n?.type === 'JSXFragment' ? n.children.some((child) => holds(child, test)) : n?.type === 'JSXExpressionContainer' && /<(?:a|button|Button|Link)\b/u.test(ctx.sourceCode.getText(n))
      return {
        JSXElement(n) {
          const { openingElement: open } = n
          const has = attributes(open)
          const above = ctx.sourceCode.getAncestors(n).filter((at) => at.type === 'JSXElement').map((at) => at.openingElement)
          const typed = open.attributes.find((a) => a.name?.name === 'type')?.value
          const type = text(typed?.type === 'JSXExpressionContainer' ? typed.expression : typed)
          const isSubmit = type === 'submit' || type === 'reset' || (!type && above.some((at) => tag(at) === 'form'))
          if (/^(?:button|Button|MenuItem)$/u.test(tag(open)) && !isSubmit && ![...has].some((name) => /^(?:\.\.\.|on[A-Z]\w*|render|form)$/u.test(name)) && !above.some((at) => attributes(at).has('render')))
            report(ctx, open, 'This button does nothing. Give it its action or leave it out until there is one.')
          if (/^(?:tr|td|li|div|span|article|section|ul|p)$|(?:Row|Cell|Card|Item)$/u.test(tag(open)) && tag(open) !== 'MenuItem' && has.has('onClick') && !has.has('onKeyDown') && !has.has('role') && !n.children.some((child) => holds(child, isControl)))
            report(ctx, open, 'Only a mouse can do this. Put a Link or a Button inside, which the keyboard also reaches.')
        },
      }
    }),
    'named-limit': rule((ctx) => ({
      JSXAttribute(n) {
        if (/^(?:maxLength|minLength)$/u.test(key(n.name)) && /\d/u.test(text(n.value?.type === 'JSXExpressionContainer' ? n.value.expression : n.value) ?? ''))
          report(ctx, n, 'A limit has a name in src/domain/, where the rule, the sentence and the test of the server take it from.')
      },
    })),
    'test-asserts': rule((ctx) => ({
      CallExpression(n) {
        const body = n.callee.name === 'test' && n.arguments.at(-1)
        if (!body || !/Function/u.test(body.type)) return
        // A helper may look for the scenario: one of this file that has an expect, or one from another file that says so in its name.
        const known = new Set()
        const isLooking = (name) => {
          if (known.has(name)) return false
          known.add(name)
          const meanings = ctx.sourceCode.scopeManager.scopes.flatMap(({ set }) => set.get(name)?.defs ?? [])
          return meanings.some(({ type, node }) => (type === 'ImportBinding' ? /^(?:expect|assert|check|verify|see)/u.test(name) : asks(node)))
        }
        // expect(a).not.toBe(b) and expect.poll(a).toBe(b) both start with expect.
        const startOf = (node) => (node.type === 'CallExpression' ? startOf(node.callee) : node.type === 'MemberExpression' ? startOf(node.object) : node.name)
        // A function only written down has not looked yet. It counts where its name is used.
        const isWrittenDown = (node) => node.type === 'FunctionDeclaration' || (node.type === 'VariableDeclarator' && /Function/u.test(node.init?.type))
        const partsOf = (node) => (ctx.sourceCode.visitorKeys[node.type] ?? []).flatMap((name) => node[name] ?? [])
        const asks = (node) =>
          (node.type === 'CallExpression' && startOf(node) === 'expect') ||
          (node.type === 'Identifier' && node.name !== 'expect' && isLooking(node.name)) ||
          partsOf(node).some((part) => !isWrittenDown(part) && asks(part))
        if (!asks(body)) report(ctx, n, 'This scenario checks nothing. Say with expect what the person sees or what the server has got.')
      },
    })),
    review: rule((ctx) => {
      const { resolve } = reactNames(ctx)
      const counts = new Map()
      return {
        CallExpression(n) {
          const name = resolve(n.callee)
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
const forbid = (...names) => ({
  'no-restricted-globals': [
    'error',
    {
      globals: names.map((name) => ({
        name,
        message:
          'Only src/integrations/ talks to the browser memory, and only fetchInTime.ts there to the network. Use api from src/queries/.',
      })),
      checkGlobalObject: true,
    },
  ],
})
const positionalKey = {
  selector: 'JSXAttribute[name.name="key"] > JSXExpressionContainer > Identifier[name=/^(index|idx)$/]',
  message: 'Prefer a stable record ID to a positional key.',
}
const formats = {
  selector: "MemberExpression[object.name='Intl'], MemberExpression[property.name=/^toLocale(?:Date|Time)?String$/], MemberExpression[property.value=/^toLocale(?:Date|Time)?String$/]",
  message: 'Money, numbers and dates are written differently in each language. Format them in src/domain/ for the language from useLanguage().',
}
const handmade = {
  selector: [
    'CallExpression[callee.property.name=/^(?:toFixed|toPrecision)$/]',
    // Swapping a comma and a dot, as texts or as a pattern.
    'CallExpression[callee.property.name=/^replace(?:All)?$/][arguments.0.value=/^[.,]$/][arguments.1.value=/^[.,]$/]',
    'CallExpression[callee.property.name=/^replace(?:All)?$/][arguments.0.regex.pattern=/^(?:,|\\\\\\.|\\[[.,]+\\])$/][arguments.1.value=/^[.,]$/]',
    // Math.round(x * 100) / 100
    "BinaryExpression[operator='/'][right.raw=/^1(?:_?0+)+$|^1e\\d+$/][left.callee.object.name='Math'][left.callee.property.name=/^(?:round|floor|ceil|trunc)$/]",
    // text.split('-').map(Number), also map((part) => Number(part))
    "CallExpression[callee.property.name='map'][callee.object.callee.property.name='split'][callee.object.arguments.0.value=/^[-.\\u002F]$/]:matches([arguments.0.name=/^(?:Number|parseInt)$/], [arguments.0.body.callee.name=/^(?:Number|parseInt)$/])",
    // The day of a moment in London, not where the person is.
    "CallExpression[callee.property.name=/^(?:slice|substring|split)$/][callee.object.callee.property.name='toISOString']",
  ].join(', '),
  message: 'Numbers and days written, read or rounded by hand go wrong in the other language, at midnight and at half a cent. Take money.ts, quantity.ts or day.ts from src/domain/, or add what is missing there.',
}
const reactPreset = react.configs['recommended-typescript']
export default defineConfig([
  globalIgnores([
    '**/node_modules/**',
    '**/graphify-out/**',
    'quality/**',
    'src/routeTree.gen.ts',
    'src/queries/api.gen.ts',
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
      '@eslint-react/no-unnecessary-use-memo': 'error',
      '@eslint-react/no-unnecessary-use-callback': 'error',
      '@eslint-react/dom/no-dangerously-set-innerhtml': 'error',
      '@eslint-react/dom/no-script-url': 'error',
      '@eslint-react/dom/no-void-elements-with-children': 'error',
      '@eslint-react/web-api/no-leaked-event-listener': 'error',
      '@eslint-react/web-api/no-leaked-interval': 'error',
      '@eslint-react/web-api/no-leaked-resize-observer': 'error',
      '@eslint-react/web-api/no-leaked-timeout': 'warn',
      'project/effect-boundary': 'error',
      'project/no-comments': 'error',
      'project/stable-key': 'error',
      'project/review': 'warn',
      'no-param-reassign': ['error', { props: true }],
      'no-return-assign': ['error', 'always'],
      'no-eval': 'error',
      'no-restricted-syntax': ['error', positionalKey],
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
      '@typescript-eslint/no-floating-promises': [
        'error',
        { ignoreVoid: false, allowForKnownSafeCalls: [{ from: 'package', package: 'node:test', name: ['test', 'describe'] }] },
      ],
      '@typescript-eslint/no-misused-promises': 'error',
      '@typescript-eslint/no-unnecessary-type-assertion': 'error',
      '@typescript-eslint/no-unsafe-type-assertion': 'error',
      '@typescript-eslint/switch-exhaustiveness-check': 'error',
      '@typescript-eslint/no-unnecessary-condition': 'error',
      '@typescript-eslint/consistent-type-imports': 'warn',
    },
  },
  { files: ['src/components/ui/**'], rules: { '@typescript-eslint/consistent-type-imports': 'off' } },
  {
    files,
    ignores: ['src/**/*.test.*'],
    rules: { 'no-console': 'error', 'no-empty-function': 'error', 'project/works-for-everybody': 'error', 'project/named-limit': 'error' },
  },
  { files: ['e2e/**/*.spec.ts'], languageOptions: { parser: ts.parser }, plugins: { project: local }, rules: { 'project/test-asserts': 'error' } },
  // It warns that React Compiler skips a hook around TanStack Virtual. An adapter is where such a hook belongs.
  { files: ['src/integrations/**'], rules: { 'react-hooks/incompatible-library': 'off' } },
  ...(existsSync(apiClient)
    ? [
        { files, rules: { 'project/one-client': 'error' } },
        { files, rules: forbid('fetch', 'XMLHttpRequest', 'localStorage', 'sessionStorage', 'indexedDB') },
        { files: ['src/integrations/**'], rules: forbid('fetch', 'XMLHttpRequest') },
        { files: ['src/integrations/fetchInTime.ts'], rules: forbid('XMLHttpRequest') },
      ]
    : []),
  ...(existsSync(routerRoot) ? [{ files: shared, ignores: ['src/**/*.texts.ts', 'src/**/*.test.*'], rules: { 'project/pages-stay-below': 'error' } }] : []),
  ...(hasNamedColors ? [{ files, ignores: ['src/components/ui/**', 'src/**/*.texts.ts', 'src/**/*.test.*'], rules: { 'project/look-in-the-kit': 'error' } }] : []),
  ...(existsSync(languageTable)
    ? [
        {
          files,
          ignores: ['src/**/*.texts.ts', 'src/**/*.test.*', languageTable],
          rules: { 'project/texts-in-languages': 'error' },
        },
        { files, ignores: ['src/domain/**', 'src/**/*.test.*'], rules: { 'no-restricted-syntax': ['error', positionalKey, formats, handmade] } },
      ]
    : []),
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
