import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'

// The same helper written in two files: the bodies are equal after renaming their own variables,
// and every outside name leads to the same import or to the same code. Similar is not enough.
const smallest = 12
const deepest = 2
const isCode = (file) => /\.tsx?$/.test(file) && !/\.(?:gen|test|texts|d)\.tsx?$/.test(file)
const isAround = Symbol('belongs to the function around the helper')

const read = (root) =>
  readdirSync(root, { recursive: true })
    .map((file) => file.replaceAll('\\', '/'))
    .filter(isCode)
    .map((file) => ({ file, tree: ts.createSourceFile(file, readFileSync(join(root, file), 'utf8'), ts.ScriptTarget.Latest, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS) }))

function importsOf({ file, tree }) {
  const imports = new Map()
  for (const statement of tree.statements) {
    if (!ts.isImportDeclaration(statement)) continue
    const { text } = statement.moduleSpecifier
    const from = (text.startsWith('.') ? join(dirname(file), text) : text.replace(/^@\//, '')).replace(/\.tsx?$/, '')
    const { name, namedBindings } = statement.importClause ?? {}
    if (name) imports.set(name.text, `${from}#default`)
    if (namedBindings && ts.isNamespaceImport(namedBindings)) imports.set(namedBindings.name.text, `${from}#*`)
    if (namedBindings && ts.isNamedImports(namedBindings)) for (const one of namedBindings.elements) imports.set(one.name.text, `${from}#${(one.propertyName ?? one.name).text}`)
  }
  return imports
}

const namesIn = (binding) => (ts.isIdentifier(binding) ? [binding.text] : binding.elements.flatMap((one) => (ts.isBindingElement(one) ? namesIn(one.name) : [])))

function meaningIn(statement, name) {
  if (ts.isFunctionDeclaration(statement) && statement.name?.text === name) return statement
  if (!ts.isVariableStatement(statement)) return undefined
  const declaration = statement.declarationList.declarations.find((one) => namesIn(one.name).includes(name))
  return declaration && ((ts.isIdentifier(declaration.name) && declaration.initializer) || isAround)
}

// What a name used in a helper stands for: its code, or only that it belongs to the function around.
function meaningOf(name, helper) {
  for (let scope = helper.parent; scope; scope = scope.parent) {
    if (!ts.isBlock(scope) && namesDeclaredIn(scope).includes(name)) return isAround
    for (const statement of ts.isBlock(scope) || ts.isSourceFile(scope) ? scope.statements : []) {
      const meaning = meaningIn(statement, name)
      if (meaning) return meaning
    }
  }
  return undefined
}

const isNameOfPart = (node) => {
  const { parent } = node
  if (ts.isPropertyAccessExpression(parent) || ts.isPropertyAssignment(parent)) return parent.name === node
  // <li> is an element of the browser, <Row> is a name.
  const isElement = (ts.isJsxOpeningElement(parent) || ts.isJsxClosingElement(parent) || ts.isJsxSelfClosingElement(parent)) && /^[a-z]/.test(node.text)
  if (isElement || ts.isMethodDeclaration(parent) || ts.isAccessor(parent)) return true
  return ts.isJsxAttribute(parent) || (ts.isBindingElement(parent) && parent.propertyName === node)
}
// A new line with the spaces around it is only layout of the code. Any other space is shown.
const writtenIn = (node) => (ts.isJsxText(node) ? node.text.replace(/^\s*\n\s*|\s*\n\s*$/g, '') : node.text)
const isText = (node) => ts.isLiteralExpression(node) || ts.isJsxText(node) || ts.isTemplateHead(node) || ts.isTemplateMiddleOrTemplateTail(node)
// In { price } the name is a variable and also the name of a field, and other fields make another helper.
const isFieldToo = (node) =>
  ts.isShorthandPropertyAssignment(node) || (ts.isBindingElement(node) && ts.isObjectBindingPattern(node.parent) && !node.propertyName && !node.dotDotDotToken && ts.isIdentifier(node.name))

// The names a piece of code declares for itself. They mean nothing outside it, and inside they hide the same names from around.
function namesDeclaredIn(node) {
  if (ts.isFunctionLike(node)) return [...(ts.isFunctionExpression(node) && node.name ? [node.name.text] : []), ...node.parameters.flatMap((one) => namesIn(one.name))]
  if (ts.isCatchClause(node)) return node.variableDeclaration ? namesIn(node.variableDeclaration.name) : []
  const inList = (list) => list.declarations.flatMap((one) => namesIn(one.name))
  if (ts.isForStatement(node) || ts.isForOfStatement(node) || ts.isForInStatement(node)) return node.initializer && ts.isVariableDeclarationList(node.initializer) ? inList(node.initializer) : []
  const statements = ts.isBlock(node) ? node.statements : ts.isCaseBlock(node) ? node.clauses.flatMap((clause) => [...clause.statements]) : []
  return statements.flatMap((one) => (ts.isVariableStatement(one) ? inList(one.declarationList) : ts.isFunctionDeclaration(one) && one.name ? [one.name.text] : []))
}

// (a) => a + 1 and function (a) { return a + 1 } are one helper.
const resultOf = (body) => (ts.isBlock(body) && body.statements.length === 1 && ts.isReturnStatement(body.statements[0]) && body.statements[0].expression) || body

function shapeOf(helper, imports, depth = deepest) {
  const scopes = []
  const words = []
  let count = 0
  let isBound = false
  function outside(name) {
    const meaning = meaningOf(name, helper)
    if (!meaning) return name
    if (meaning === helper) return 'itself'
    const inner = meaning === isAround || depth === 0 ? undefined : shapeOf(meaning, imports, depth - 1)
    if (!inner || inner.isBound) isBound = true
    return inner ? `(${inner.text})` : name
  }
  const ownName = (name) => scopes.findLast((scope) => scope.has(name))?.get(name)
  function within(node, look) {
    scopes.push(new Map(namesDeclaredIn(node).map((name) => [name, `$${count++}`])))
    look()
    scopes.pop()
  }
  function visit(node) {
    if (ts.isTypeNode(node) || ts.isTypeParameterDeclaration(node)) return
    if (isFieldToo(node)) words.push(`.${node.name.text}`)
    if (ts.isIdentifier(node)) words.push(isNameOfPart(node) ? node.text : (ownName(node.text) ?? imports.get(node.text) ?? outside(node.text)))
    else if (isText(node)) words.push(ts.isNumericLiteral(node) ? String(Number(node.text)) : JSON.stringify(writtenIn(node)))
    else {
      words.push(`<${node.kind}`)
      within(node, () => ts.forEachChild(node, visit))
      words.push('>')
    }
  }
  const isFunction = ts.isFunctionLike(helper)
  if (isFunction && helper.modifiers?.some(({ kind }) => kind === ts.SyntaxKind.AsyncKeyword)) words.push('async')
  if (isFunction && helper.asteriskToken) words.push('generator')
  if (isFunction) within(helper, () => [...helper.parameters, resultOf(helper.body)].forEach(visit))
  else visit(helper)
  return { text: words.join(' '), size: words.filter((word) => word !== '>').length, isBound }
}

function helpersIn(tree) {
  const found = []
  const isFunction = (node) => ts.isArrowFunction(node) || ts.isFunctionExpression(node)
  const isValue = (node) => ts.isCallExpression(node) || ts.isNewExpression(node) || ts.isArrayLiteralExpression(node) || ts.isObjectLiteralExpression(node)
  function visit(node) {
    if (ts.isFunctionDeclaration(node) && node.name && node.body) found.push({ name: node.name.text, helper: node })
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer) {
      const isOnTop = node.parent.parent.parent === tree
      if (isFunction(node.initializer) || (isOnTop && isValue(node.initializer))) found.push({ name: node.name.text, helper: node.initializer })
    }
    ts.forEachChild(node, visit)
  }
  visit(tree)
  return found
}

export function copiesIn(root) {
  const groups = new Map()
  for (const source of read(root)) {
    const imports = importsOf(source)
    for (const { name, helper } of helpersIn(source.tree)) {
      const { text, size, isBound } = shapeOf(helper, imports)
      if (isBound || size < smallest) continue
      const line = source.tree.getLineAndCharacterOfPosition(helper.getStart()).line + 1
      groups.set(text, [...(groups.get(text) ?? []), { file: source.file, place: `${root}/${source.file}:${line} ${name}` }])
    }
  }
  return [...groups.values()].filter((group) => new Set(group.map(({ file }) => file)).size > 1).map((group) => group.map(({ place }) => place))
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const copies = copiesIn(process.argv[2] ?? 'src')
  for (const places of copies) console.log(`The same helper is written ${places.length} times. Keep one in src/domain or src/components and import it:\n${places.map((place) => `  ${place}`).join('\n')}`)
  if (copies.length) process.exitCode = 1
}
