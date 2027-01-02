import { existsSync, mkdtempSync, writeFileSync, mkdirSync, rmSync, copyFileSync, readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { spawnSync } from 'node:child_process'
import { ESLint } from 'eslint'
import { contractProblems } from './contract.mjs'
import { copiesIn } from './copies.mjs'

const base = process.cwd()
const home = dirname(fileURLToPath(import.meta.url))
const temp = mkdtempSync(join(base, '.react-quality-test-'))
let pass = 0,
  fail = 0
function verify(label, valid, detail) {
  if (valid) {
    pass++
    console.log('PASS', label)
  } else {
    fail++
    console.error('FAIL', label, detail)
  }
}
function write(file, data) {
  mkdirSync(dirname(join(temp, file)), { recursive: true })
  writeFileSync(join(temp, file), data)
}
function run(pkg, bin, args) {
  const cwd = join(home, 'node_modules', pkg)
  const exe = JSON.parse(readFileSync(join(cwd, 'package.json'), 'utf8')).bin[bin]
  const result = spawnSync(process.execPath, [join(cwd, exe), ...args], {
    encoding: 'utf8',
    env: { ...process.env, NO_COLOR: '1', FORCE_COLOR: '0' },
  })
  return [result.status, result.stdout + result.stderr]
}

const boundary = 'project/effect-boundary'
const comments = 'project/no-comments'
const unsafeAssertion = '@typescript-eslint/no-unsafe-type-assertion'
const oneClient = 'project/one-client'
const adapters = 'no-restricted-globals'
const texts = 'project/texts-in-languages'
const syntax = 'no-restricted-syntax'
const below = 'project/pages-stay-below'
const look = 'project/look-in-the-kit'
const everybody = 'project/works-for-everybody'
const limit = 'project/named-limit'
const asserts = 'project/test-asserts'
const compilerOptions = {
  strict: true,
  jsx: 'react-jsx',
  module: 'ESNext',
  moduleResolution: 'Bundler',
  target: 'ES2022',
  allowJs: true,
  skipLibCheck: true,
  paths: { '@/*': ['./src/*'] },
}
function runner(name) {
  const result = spawnSync(process.execPath, [join(home, 'run.mjs'), name], { encoding: 'utf8' })
  return [result.status, result.stdout + result.stderr]
}
const cases = [
  ['named import', boundary, "import {useEffect} from 'react'; export const ref = useEffect"],
  ['alias', boundary, "import {useEffect as sync} from 'react'; export function useBad(){sync(()=>{},[])}"],
  [
    'layout',
    boundary,
    "import {useLayoutEffect} from 'react'; export function useBad(){useLayoutEffect(()=>{},[])}",
  ],
  [
    'insertion',
    boundary,
    "import {useInsertionEffect} from 'react'; export function useBad(){useInsertionEffect(()=>{},[])}",
  ],
  ['namespace', boundary, "import * as R from 'react'; export function useBad(){R.useEffect(()=>{},[])}"],
  ['computed', boundary, "import R from 'react'; export function useBad(){R['useEffect'](()=>{},[])}"],
  [
    'destructured',
    boundary,
    "import R from 'react'; const {useEffect: sync}=R; export function useBad(){sync(()=>{},[])}",
  ],
  ['re-export', boundary, "export {useEffect as sync} from 'react'"],
  ['star export', boundary, "export * from 'react'"],
  ['require', boundary, "const R=require('react'); R.useEffect(()=>{},[])", 'features/require.cjs'],
  ['dynamic import', boundary, "export const load=()=>import('react')"],
  ['template import', boundary, 'export const load=()=>import(`react`)'],
  ['computed import', boundary, "const name='react'; export const load=()=>import(name)"],
  [
    'namespace default',
    boundary,
    "import * as React from 'react'; export function useBad(){React.default.useEffect(()=>{},[])}",
    'integrations/default.ts',
  ],
  [
    'vendored path import',
    boundary,
    "import {useEffect as run} from '../../node_modules/react/index.js'; export function useBad(){run(()=>{},[])}",
    'features/vendored.js',
  ],
  [
    'module require',
    boundary,
    "const R=module.require('react'); R.useEffect(()=>{},[])",
    'features/module.cjs',
  ],
  [
    'require alias',
    boundary,
    "const load=require; const R=load('react'); R.useEffect(()=>{},[])",
    'features/load.cjs',
  ],
  ['hook re-export', boundary, "export {useMemo as cache} from 'react'"],
  ['hook as value', boundary, "import {useMemo} from 'react'; export const cache=useMemo"],
  ['ignored directory', comments, '// note\nexport const x=1', 'build/hidden.ts'],
  [
    'integration alias',
    boundary,
    "import {useEffect as sync} from 'react'; export function useBad(){sync(()=>{},[])}",
    'integrations/alias.ts',
  ],
  [
    'integration renamed namespace',
    boundary,
    "import * as R from 'react'; export function useBad(){R.useEffect(()=>{},[])}",
    'integrations/renamed.ts',
  ],
  [
    'integration effect as value',
    boundary,
    "import {useEffect} from 'react'; export const api={sync:useEffect}",
    'integrations/value.ts',
  ],
  [
    'integration member as value',
    boundary,
    "import * as React from 'react'; export const sync=React.useEffect",
    'integrations/member.ts',
  ],
  [
    'integration local export',
    boundary,
    "import {useEffect} from 'react'; export {useEffect as sync}",
    'integrations/local.ts',
  ],
  [
    'integration namespace spread',
    boundary,
    "import * as React from 'react'; export const copy={...React}",
    'integrations/spread.ts',
  ],
  [
    'renamed hook',
    boundary,
    "import {useMemo as cache} from 'react'; export function useCalc(n:number){return cache(()=>[n],[n])}",
  ],
  ['integration forwarding', boundary, "export {useEffect} from 'react'", 'integrations/export.ts'],
  [
    'integration dependencies',
    'react-hooks/exhaustive-deps',
    `import {useEffect} from 'react'
    export function useBad(t:string) {
      useEffect(()=>{document.title=t},[])
    }`,
    'integrations/deps.ts',
  ],
  [
    'cleanup interval',
    '@eslint-react/web-api/no-leaked-interval',
    `import {useEffect} from 'react'
    export function useBad() {
      useEffect(()=>{setInterval(()=>console.log('tick'),1000)},[])
    }`,
    'integrations/leak.ts',
  ],
  [
    'conditional hook',
    'react-hooks/rules-of-hooks',
    "import {useState} from 'react'; export function View({show}:{show:boolean}){if(show) useState(0);return null}",
  ],
  [
    'nested component',
    '@eslint-react/no-nested-component-definitions',
    'export function View(){ function Inner(){return <i/>} return <Inner/>}',
  ],
  [
    'missing key',
    '@eslint-react/no-missing-key',
    'export function View(){return [1,2].map(n=><li>{n}</li>)}',
  ],
  [
    'index key',
    '@eslint-react/no-array-index-key',
    'export function View(){return [1,2].map((n,i)=><li key={i}>{n}</li>)}',
  ],
  ['random key', 'project/stable-key', 'export function View(){return <i key={Math.random()}/> }'],
  [
    'needless memo',
    '@eslint-react/no-unnecessary-use-memo',
    "import {useMemo} from 'react'; export function useCalc(){const value=useMemo(()=>1,[]);return value}",
  ],
  [
    'whole store',
    'project/review',
    'declare function useProductStore():number; export function useX(){return useProductStore()}',
    null,
    1,
  ],
  [
    'boolean review',
    'project/review',
    "import {useState} from 'react'; export function useFlags(){useState(true);useState(true);useState(false)}",
    null,
    1,
  ],
  ['any', '@typescript-eslint/no-explicit-any', 'export type X=any'],
  ['double assertion', unsafeAssertion, 'export const x=1 as unknown as string'],
  ['never assertion', unsafeAssertion, 'export const x:string=1 as never'],
  [
    'response assertion',
    unsafeAssertion,
    'export async function load(r:Response){return (await r.json()) as {id:string}}',
  ],
  [
    'positional key',
    'no-restricted-syntax',
    'export function View({rows}:{rows:readonly string[]}){const idx=rows.length;return <i key={idx}/>}',
  ],
  ['non-null', '@typescript-eslint/no-non-null-assertion', 'export function force(x?:number){return x!}'],
  ['promise', '@typescript-eslint/no-floating-promises', 'export function lost(){Promise.resolve(2)}'],
  ['mutating params', 'no-param-reassign', 'export function bad(row:{id:number}){row.id=2}'],
  ['suppression', comments, '// eslint-disable-next-line\nexport const x=1'],
  ['type bypass', comments, "/// @ts-expect-error: reason\nexport const x:number='a'"],
  ['block comment', comments, '/* note */\nexport const x=1'],
  ['public tag', comments, '/** @public */\nexport const x=1'],
  ['JSX comment', comments, 'export function View(){return <b>{/* note */}</b>}'],
  ['declaration comment', comments, '// note\ndeclare const flag: string', 'types/note.d.ts'],
  [
    'query key',
    '@tanstack/query/exhaustive-deps',
    `import {useQuery} from '@tanstack/react-query'
    export function useRows(tenantId:string){return useQuery({queryKey:['rows'],queryFn:()=>fetch('/api/'+tenantId)})}`,
  ],
  ['strict types sample', '@typescript-eslint/no-unsafe-assignment', "export const x=JSON.parse('1')"],
  [
    'valid local state',
    null,
    `import {useState} from 'react'
    export function View(){const [n,setN]=useState(0);return <button onClick={()=>setN(x=>x+1)}>{n}</button>}`,
    'components/ui/counter.tsx',
  ],
  [
    'valid integration',
    null,
    `import {useEffect} from 'react'
    export function useTitle(t:string) {
      useEffect(()=>{const old=document.title;document.title=t;return ()=>{document.title=old}},[t])
    }`,
    'integrations/good.ts',
  ],
  ['list drawn outside an adapter', 'react-hooks/incompatible-library', `import {useVirtualizer} from '@tanstack/react-virtual'
    export function useRows(count,frame){return useVirtualizer({count,estimateSize:()=>56,getScrollElement:()=>frame}).getVirtualItems()}`, 'features/rows.js', 1],
  ['valid list adapter', null, `import {useVirtualizer} from '@tanstack/react-virtual'
    export function useRows(count,frame){return useVirtualizer({count,estimateSize:()=>56,getScrollElement:()=>frame}).getVirtualItems()}`, 'integrations/rows.js'],
  [
    'valid namespace integration',
    null,
    `import * as React from 'react'
    export function useTitle(t:string) {
      React.useEffect(()=>{document.title=t},[t])
    }`,
    'integrations/namespace.ts',
  ],
  [
    'valid namespace types',
    null,
    `import * as React from 'react'
    export function View({children}:{children:React.ReactNode}){return <React.Fragment>{children}</React.Fragment>}`,
  ],
  [
    'valid memo',
    null,
    `import {useMemo} from 'react'
    export function useDoubled(rows:readonly number[]){return useMemo(()=>rows.map(n=>n*2),[rows])}`,
  ],
  ['valid relative import', null, 'export const load=(lang:string)=>import(`./locales/${lang}.ts`)'],
  ['valid namespace type query', null, "import type * as React from 'react'; export type Api=typeof React"],
  [
    'valid preserved reference',
    null,
    `/// <reference types='react' preserve="true" />\ndeclare const mode: string`,
    'types/preserve.d.ts',
  ],
  ['valid local require', null, "const data=require('./data.cjs'); module.exports=data", 'features/data.cjs'],
  ['valid const assertion', null, "export const modes=['a','b'] as const"],
  [
    'valid declaration reference',
    null,
    '/// <reference lib="dom" />\ndeclare const flag: string',
    'types/env.d.ts',
  ],
  ['unrelated property', null, 'export const api={useEffect: 42}; export const id=api.useEffect'],
  ['valid stable key', null, "export function View(){return ['a','b'].map(id=><li key={id}>{id}</li>)}"],
  [
    'client page',
    'project/review',
    "'use client'; export default function Page(){return <main/>}",
    'app/page.tsx',
    1,
  ],
  [
    'Next async client',
    '@next/next/no-async-client-component',
    "'use client'; export default async function View(){return <main/>}",
    'app/View.tsx',
    1,
  ],
  [
    'state in render',
    'react-hooks/set-state-in-render',
    "import {useState} from 'react';export function Bad(){const [n,setN]=useState(0);setN(2);return <b>{n}</b>}",
  ],
  [
    'integration set state',
    'react-hooks/set-state-in-effect',
    `import {useEffect,useState} from 'react'
    export function useBad(n:number) {
      const [x,setX]=useState(0)
      useEffect(()=>{setX(n)},[n])
      return x
    }`,
    'integrations/set.ts',
  ],
  [
    'valid explicit selector',
    null,
    'declare function useProductStore(f:(s:{id:number})=>number): number;export function useX(){return useProductStore(s=>s.id)}',
  ],
  [
    'valid query',
    null,
    `import {useQuery} from '@tanstack/react-query'
    declare function load(path:string):Promise<Response>
    export function useRows(tenantId:string){return useQuery({queryKey:['rows',tenantId],queryFn:()=>load('/api/'+tenantId)})}`,
  ],
  ...['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'request'].map((method) => [
    `${method} outside queries`,
    oneClient,
    `declare const api:{${method}(path:string):unknown}; export const send=()=>api.${method}('/orders')`,
  ]),
  ['computed POST outside queries', oneClient, "declare const api:{POST(path:string):unknown}; export const send=()=>api['POST']('/orders')"],
  ['POST taken apart', oneClient, 'declare const api:{POST(path:string):unknown}; const {POST:send}=api; export const place=()=>send'],
  ['POST under another name', oneClient, "import {api as client} from '@/queries/api'; export const send=()=>client.POST('/orders')"],
  ['POST by a relative path', oneClient, "import {api as client} from '../queries/api'; export const send=()=>client.POST('/orders')"],
  ['POST by namespace', oneClient, "import * as all from '@/queries/api'; export const send=()=>all.api.POST('/orders')"],
  ['POST by a computed name', oneClient, "import {api} from '@/queries/api'; export const send=(name:'POST')=>api[name]('/orders')"],
  ['API client given away', oneClient, "import {api} from '@/queries/api'; export const pass=(use:(client:typeof api)=>unknown)=>use(api)"],
  ['API client renamed in queries', oneClient, "import {api} from './api'; export const client=api", 'queries/renamed.ts'],
  ['API client passed on', oneClient, "export {api as client} from './api'", 'queries/passed.ts'],
  ['POST given away by queries', oneClient, "import {api} from './api'; export const send=api.POST", 'queries/given.ts'],
  ['beacon', oneClient, "export const send=()=>navigator.sendBeacon('/api/orders')"],
  ['beacon in an adapter', oneClient, "export const send=()=>{const {sendBeacon}=navigator; return sendBeacon}", 'integrations/beacon.ts'],
  ['direct fetch', adapters, "export const load=()=>fetch('/api/orders')", 'queries/fetch.ts'],
  ['fetch in another adapter', adapters, "export const load=()=>fetch('/api/orders')", 'integrations/direct.ts'],
  ['XMLHttpRequest', adapters, 'export const request=()=>new XMLHttpRequest()'],
  ['XMLHttpRequest in an adapter', adapters, 'export const request=()=>new window.XMLHttpRequest()', 'integrations/request.ts'],
  ['XMLHttpRequest taken out of window', oneClient, 'const {XMLHttpRequest:Request}=window; export const request=()=>new Request()'],
  ['fetch taken out of window later', oneClient, 'let load:unknown; ({fetch:load}=window); export const run=()=>load'],
  ['window fetch', adapters, "export const load=()=>window.fetch('/api/orders')"],
  ...['localStorage', 'sessionStorage', 'indexedDB'].map((name) => [`${name} in a screen`, adapters, `export const memory=()=>${name}`]),
  ['globalThis storage', adapters, 'export const memory=()=>globalThis.localStorage'],
  ['valid own save', null, "import {useMutation} from '@tanstack/react-query'; export const useSend=()=>[useMutation(),'Idempotency-Key','If-Match']", 'queries/save.ts'],
  ['valid send in queries', null, "declare const api:{PUT(path:string,o:object):unknown}; export const send=(header:object)=>api.PUT('/orders',{params:{header}})", 'queries/send.ts'],
  ['valid read in queries', null, "declare const api:{GET(path:string):unknown}; export const load=()=>api.GET('/orders')", 'queries/load.ts'],
  ['valid API client', null, "import createClient from 'openapi-fetch'; export const api=createClient", 'queries/api.ts'],
  ['valid memory adapter', null, 'export const memory=()=>[localStorage,sessionStorage,indexedDB]', 'integrations/adapter.ts'],
  ['valid network adapter', null, "export const load=()=>fetch('/a')", 'integrations/fetchInTime.ts'],
  ['valid type of the API client', null, "import type {api} from '@/queries/api'; export type Client=typeof api"],
  ['valid POST of something else', null, "declare const actions:{POST:()=>unknown;DELETE:()=>unknown}; const {DELETE}=actions; export const run=()=>[actions.POST(),DELETE()]"],
  ['valid local name', null, 'export const run=(fetch:()=>number)=>fetch()'],
  ['text between tags', texts, 'export const Title=()=><h1>Orders</h1>'],
  ['text in a label', texts, 'export const List=()=><ul aria-label="Orders"/>'],
  ['text of a shared component', texts, "declare const Problem:(p:{text:string})=>null; export const Failed=()=><Problem text='failed'/>"],
  ['text chosen in an expression', texts, "export const State=({isSaved}:{isSaved:boolean})=><p>{isSaved?'saved':'failed'}</p>"],
  ['text chosen for a label', texts, "export const State=({isOn}:{isOn:boolean})=><hr title={isOn?'on now':'off now'}/>"],
  ['text after a condition', texts, "export const State=({isSaved}:{isSaved:boolean})=><p>{isSaved&&'saved'}</p>"],
  ['text glued to a number', texts, 'export const Count=({n}:{n:number})=><p>{`${n} orders`}</p>'],
  ['sentence kept in an object', texts, "export const reasons={403:'You are not allowed to do this.'}"],
  ['sentence in a rule', texts, "export const problem=()=>'Enter an amount.'", 'domain/problem.ts'],
  ['word of another alphabet', texts, "export const all='Wszystkie zamówienia'"],
  ['money without the language', syntax, "export const money=(n:number)=>new Intl.NumberFormat('pl').format(n)"],
  ['date without the language', syntax, 'export const day=(date:Date)=>date.toLocaleDateString()'],
  ['positional key next to the languages', syntax, 'export const Rows=({rows}:{rows:string[]})=>rows.map((row,index)=><p key={index}>{row}</p>)'],
  ['text on a button made of an input', texts, 'export const Send=()=><input type="submit" value="Save"/>'],
  ['date by a computed name', syntax, "export const day=(date:Date)=>date['toLocaleDateString']()"],
  ['valid value of an option', null, 'export const One=()=><option value="issued">{1}</option>'],
  ['valid texts in a test', null, "export const text='Zamówienia i faktury'", 'features/valid.test.js'],
  ['valid texts in every language', null, "export const texts={pl:{title:'Zamówienia i faktury'},en:{title:'Orders and invoices'}}", 'features/valid.texts.ts'],
  ['valid formats in the domain', null, "export const money=(n:number)=>new Intl.NumberFormat('pl').format(n)", 'domain/valid.ts'],
  ['number cut by hand', syntax, 'export const two=(n:number)=>n.toFixed(2)'],
  ['comma changed to a dot', syntax, "export const read=(text:string)=>Number(text.replace(',','.'))"],
  ['dot changed to a comma by a pattern', syntax, "export const show=(n:number)=>String(n).replace(/\\./g,',')"],
  ['rounding by hand', syntax, 'export const two=(n:number)=>Math.round(n*100)/100'],
  ['rounding by hand with a power', syntax, 'export const six=(n:number)=>Math.floor(n*1e6)/1e6', 'queries/six.ts'],
  ['day taken apart', syntax, "export const parts=(day:string)=>day.split('-').map(Number)"],
  ['day taken apart by a function', syntax, "export const parts=(day:string)=>day.split('.').map((part)=>Number(part))", 'components/parts.ts'],
  ['day of a moment in London', syntax, 'export const today=()=>new Date().toISOString().slice(0,10)'],
  ['valid numbers and days in the domain', null, "export const all=(n:number,day:string)=>[n.toFixed(2),Math.round(n*100)/100,String(n).replace(',','.'),day.split('-').map(Number)]", 'domain/handmade.ts'],
  ['valid other replacing, rounding and splitting', null, "export const all=(n:number,text:string)=>[text.replace(',',' '),text.replaceAll('.',''),Math.round(n/100),Math.round(n)/2,text.split('-').map((part)=>part.trim()),text.split(',').map(Number),new Date(n).toISOString()]"],
  ['valid technical words', null, "export const Row=({isOn,name}:{isOn:boolean;name:string})=><p id='Row' role='status' className={isOn?'Big bold':'small'} data-state={isOn?'on':'off'}>{name} · {isOn&&name==='Enter'&&'→'}</p>"],
  ['valid error for programmers', null, "export const fail=()=>{throw new Error('No handler for this route')}"],
  ['address of a page in a component', below, "declare const Link:(p:{to:string})=>null; export const Home=()=><Link to='/orders'/>", 'components/home.tsx'],
  ['address in an expression', below, "declare const Link:(p:{to:string})=>null; export const Home=()=><Link to={'/orders'}/>", 'components/expression.tsx'],
  ['filter of a page read by a component', below, "declare const useSearch:(o:{from:string})=>unknown; export const useFilter=()=>useSearch({from:'/orders/'})", 'integrations/useFilter.ts'],
  ['page opened by a query', below, "declare const navigate:(o:{to:string})=>unknown; export const go=()=>navigate({to:'/orders'})", 'queries/go.ts'],
  ['route taken by its name', below, "declare const getRouteApi:(id:string)=>unknown; export const route=getRouteApi('/orders/')", 'components/route.ts'],
  ['address kept in a variable', below, "export const home='/orders'", 'components/variable.ts'],
  ['address glued together', below, 'export const pathOf=(id:string)=>`/orders/${id}`', 'components/glued.ts'],
  ['address in a condition', below, "declare const Link:(p:{to:string})=>null; export const Home=({isOn}:{isOn:boolean})=><Link to={isOn?'/orders':'.'}/>", 'components/condition.tsx'],
  ['address compared', below, "export const isHere=(path:string)=>path.startsWith('/orders')", 'integrations/compared.ts'],
  ['address given to the browser', below, "export const go=()=>{window.location.assign('/orders')}", 'integrations/location.ts'],
  ['address in the domain', below, "export const pages=[{path:'/orders'}]", 'domain/pages.ts'],
  ['start page in a component', below, "declare const Link:(p:{to:string})=>null; export const Home=()=><Link to='/'/>", 'components/start.tsx'],
  ['start page opened by an adapter', below, "declare const navigate:(o:{to:string})=>unknown; export const go=()=>navigate({to:'/'})", 'integrations/start.ts'],
  ['start page as a default', below, "export const Home=({to='/'}:{to?:string})=>to", 'components/default.tsx'],
  ['start page when nothing else', below, "declare const Link:(p:{to:string})=>null; export const Home=({to}:{to?:string})=><Link to={to??'/'}/>", 'components/otherwise.tsx'],
  ['address of a page nobody has yet', below, "declare const Link:(p:{to:string})=>null; export const Home=()=><Link to='/reports'/>", 'components/future.tsx'],
  ['address with a filter', below, "export const late='/orders?invoice=stuck'", 'components/late.ts'],
  ['valid files', null, "export const files=(name:string)=>['/logo.svg?v=2',`/icons/${name}.svg`,'/icons/sprite.svg#search']", 'components/files.ts'],
  ['valid link to a file', null, 'export const Help=()=><a href="/help.pdf">{1}</a>', 'components/help.tsx'],
  ['valid file next to a page', null, "export const banner='/orders/banner.png'", 'components/banner.ts'],
  ['valid types and units', null, "export const isPdf=(type:string)=>type.endsWith('/pdf'); export const unit='/kg'", 'domain/units.ts'],
  ['valid start compared', null, "export const isStart=(path:string)=>path==='/'", 'integrations/isStart.ts'],
  ['valid key and address of the server', null, "export const query=(id:string)=>({queryKey:['/orders',id],url:'/orders'})", 'queries/key.ts'],
  ['valid stream', null, "export const listen=()=>new EventSource('/orders')", 'integrations/stream.ts'],
  ['valid other prefix', null, "export const base={baseUrl:'/v1',events:'/events'}", 'integrations/base.ts'],
  ['valid address in a type', null, "type Paths={'/orders':{get:number}}; export type Read=Paths['/orders']['get']", 'queries/type.ts'],
  ['valid address in a page', null, "declare const Link:(p:{to:string})=>null; export const Home=()=><Link to='/orders'/>"],
  ['valid address from outside', null, "declare const Link:(p:{to:string})=>null; export const Go=({to}:{to:string})=><Link to={to}/>", 'components/go.tsx'],
  ['valid API address', null, "declare const api:{GET(path:string):unknown}; export const load=()=>api.GET('/orders/list')", 'queries/list.ts'],
  ['address after a changing part', below, "export const stock='/north/stock'", 'components/stock.ts'],
  ['address before a number after a changing part', below, "export const pathOf=(id:string)=>'/north/box/'+id", 'components/stockItem.ts'],
  ['valid words with a slash next to pages of changing parts', null, "export const words=['/v1','/icons/arrow','/h']", 'components/words.ts'],
  ['name in every language outside a route', texts, "declare const inLanguages:(t:object)=>object; export const name=inLanguages({pl:'Nowe zamówienie',en:'New order'})", 'components/name.ts'],
  ['valid name of a page in its route', null, "declare const inLanguages:(t:object)=>object; export const name=inLanguages({pl:'Nowe zamówienie',en:'New order'})", 'routes/valid.ts'],
  ['button written by hand', look, 'export const Send=()=><button type="button">{1}</button>'],
  ['select written by hand', look, 'export const One=()=><select aria-label={`${1}`}><option>{1}</option></select>'],
  ['color from the palette', look, 'export const Good=()=><p className="font-medium text-green-800">{1}</p>'],
  ['color in an object', look, "export const looks={bad:'hover:bg-red-50'}"],
  ['color in a template', look, "export const Good=({isOn}:{isOn:boolean})=><p className={`p-2 ${isOn?'text-white':''}`}>{1}</p>"],
  ['color by its number', look, 'export const Good=()=><p className="text-[#16a34a]">{1}</p>'],
  ['color in a style', look, "export const Good=()=><p style={{color:'#16a34a'}}>{1}</p>"],
  ['color of one edge', look, 'export const Edge=()=><p className="border-t-gray-200">{1}</p>'],
  ['color of an inner ring', look, 'export const Edge=()=><p className="focus:inset-ring-red-500/50">{1}</p>'],
  ['white edge', look, 'export const Edge=()=><p className="border-b-white">{1}</p>'],
  ['color by its name in a style', look, "export const Edge=()=><p style={{color:'red'}}>{1}</p>"],
  ['color inside a border', look, "export const Edge=({n}:{n:number})=><p style={{border:`${n}px solid #ccc`}}>{1}</p>"],
  ['color of a drawing', look, 'export const Line=()=><svg><path d="M0 0" stroke="#16a34a"/></svg>'],
  ['dialog written by hand', look, 'export const Ask=()=><dialog open>{1}</dialog>'],
  ['color of a drawing in a condition', look, "export const Line=({isOn}:{isOn:boolean})=><svg><path d='M0 0' stroke={isOn?'#16a34a':'currentColor'}/></svg>"],
  ['color in a condition of a style', look, "export const Edge=({isOn}:{isOn:boolean})=><p style={{color:isOn?'red':'var(--good)'}}>{1}</p>"],
  ['color by its name inside a border', look, "export const Edge=()=><p style={{border:'1px solid red'}}>{1}</p>"],
  ['color by its name in a class', look, 'export const Edge=()=><p className="bg-[red] inset-shadow-black">{1}</p>'],
  ['mixed color in a class', look, 'export const Edge=()=><p className="bg-[color-mix(in_oklch,red,white)]">{1}</p>'],
  ['color as its own class', look, 'export const Edge=()=><p className="hover:[color:#16a34a]">{1}</p>'],
  ['color of a drawing kept in an object', look, 'export const icons={good:<svg><path d="M0 0" stroke="#16a34a"/></svg>}'],
  ['color of a style kept in an object', look, "export const marks={good:<p style={{color:'red'}}>{1}</p>}"],
  ['color of a wide screen', look, "export const Edge=()=><p style={{background:'color(display-p3 1 0 0)'}}>{1}</p>"],
  ['long name of a color', look, "export const Edge=()=><p style={{color:'mediumaquamarine'}}>{1}</p>"],
  ['valid font with a color in its name', null, "export const Edge=()=><p style={{fontFamily:'red, serif',gridArea:'gold'}}>{1}</p>"],
  ['valid size as its own class', null, 'export const Edge=()=><p className="[mask-type:luminance] [--gap:1rem] [border-color:var(--good)]">{1}</p>'],
  ['valid prop called color of an own component', null, "declare const Badge:(p:{color:string;fill:string})=>null; export const Good=()=><Badge color='good' fill='solid'/>"],
  ['valid mix of named colors', null, "export const Edge=()=><p style={{color:'color-mix(in oklch, var(--good) 50%, transparent)',background:'no-repeat center/cover url(/red.png)'}}>{1}</p>"],
  ['valid question about a color', null, "export const Edge=({kind}:{kind:string})=><p style={{height:kind==='red'?1:2}}>{1}</p>"],
  ['valid size in brackets', null, 'export const Edge=()=><p className="w-[200px] border-[3px] bg-[var(--good)]">{1}</p>'],
  ['valid drawing in the color of its text', null, 'export const Line=()=><svg><path d="M0 0" stroke="currentColor" fill="none"/></svg>'],
  ['valid place and size in a style', null, "export const Row=({y}:{y:number})=><p style={{height:y,transform:`translateY(${y}px)`,color:'var(--good)'}}>{1}</p>"],
  ['valid color that is data', null, "export const products=[{name:'t-1',color:'red'}]; export const hash='#orders'; export const size='red-100'; export const sku='box-red-100'"],
  ['valid colors with a meaning', null, 'export const Good=()=><p className="border-2 text-sm text-good bg-muted from-background to-muted">{1}</p>'],
  ['valid control in the kit', null, 'export const Select=()=><select aria-label={`${1}`}><option>{1}</option></select>', 'components/ui/select.tsx'],
  ['size used once', look, 'export const Box=()=><p className="p-[13px]">{1}</p>'],
  ['letters of a size used once', look, 'export const Box=()=><p className="md:text-[11px] rounded-[7px]">{1}</p>'],
  ['size typed in a style', look, 'export const Box=()=><p style={{padding:17}}>{1}</p>'],
  ['valid layout in brackets', null, 'export const Box=()=><p className="grid-cols-[1fr_12rem] h-[calc(100dvh-4rem)] w-[200px] -mx-2 p-3">{1}</p>'],
  ['button that does nothing', everybody, "declare const Button:(p:{type:'button';children:number})=>null; export const Go=()=><Button type='button'>{1}</Button>"],
  ['button in a form that only says it is a button', everybody, "declare const Button:(p:{type:'button';children:number})=>null; export const Go=()=><form><Button type={'button'}>{1}</Button></form>"],
  ['row that only a mouse opens', everybody, 'export const Row=({open}:{open:()=>void})=><tr onClick={open}><td>{1}</td></tr>'],
  ['valid button of a form', null, "declare const Button:(p:{children:number})=>null; export const Go=()=><form><Button>{1}</Button></form>"],
  ['valid button given its action', null, "type Act={onClick:()=>void}; declare const Button:(p:Act)=>null; export const Go=(props:Act)=><Button {...props}/>"],
  ['valid row with a button that does the same', null, "declare const Button:(p:{onClick:()=>void;children:number})=>null; export const Row=({open}:{open:()=>void})=><tr onClick={open}><td><Button onClick={open}>{1}</Button></td></tr>"],
  ['limit typed in a field', limit, "declare const Input:(p:{maxLength:number})=>null; export const Name=()=><Input maxLength={200}/>"],
  ['valid named limit', null, "declare const Input:(p:{maxLength:number})=>null; declare const longest:number; export const Name=()=><Input maxLength={longest}/>"],
  ['left from looking for a fault', 'no-console', "export const save=(n:number)=>{console.log(n)}"],
  ['error thrown away', 'no-empty-function', "export const load=(p:Promise<number>)=>p.catch(()=>{})"],
  ['question with one answer', '@typescript-eslint/no-unnecessary-condition', "const rows=[1]; export const count=()=>rows?rows.length:0"],
  ['scenario that checks nothing', asserts, "declare const test:(n:string,f:(p:{page:{goto:(u:string)=>Promise<void>}})=>Promise<void>)=>void; test('a',async({page})=>{await page.goto('/')})", '../e2e/nothing.spec.ts'],
  ['valid scenario', null, "declare const test:(n:string,f:()=>void)=>void; declare const expect:(n:number)=>{toBe:(n:number)=>void}; test('a',()=>{expect(1).toBe(1)})", '../e2e/valid.spec.ts'],
  ['valid scenario that looks with a helper', null, "declare const test:(n:string,f:()=>void)=>void; declare const expect:(n:number)=>{toBe:(n:number)=>void}; const seeOne=(n:number)=>expect(n).toBe(1); test('a',()=>{seeOne(1)})", '../e2e/helper.spec.ts'],
  ['valid scenario whose helper calls a helper', null, "declare const test:(n:string,f:()=>void)=>void; declare const expect:(n:number)=>{toBe:(n:number)=>void}; const one=(n:number)=>expect(n).toBe(1); const both=(n:number)=>{one(n);one(n)}; test('a',()=>{both(1)})", '../e2e/helpers.spec.ts'],
  ['scenario whose helper checks nothing', asserts, "declare const test:(n:string,f:()=>void)=>void; const double=(n:number)=>n*2; test('a',()=>{double(1)})", '../e2e/blind.spec.ts'],
  ['scenario that only mentions expect', asserts, "declare const test:(n:string,f:()=>void)=>void; declare const expect:(n:number)=>{toBe:(n:number)=>void}; test('a',()=>{/* expect(1).toBe(1) */})", '../e2e/mentioned.spec.ts'],
  ['scenario whose helper is never called', asserts, "declare const test:(n:string,f:()=>void)=>void; declare const expect:(n:number)=>{toBe:(n:number)=>void}; test('a',()=>{const see=()=>expect(1).toBe(1); 'see'.trim()})", '../e2e/uncalled.spec.ts'],
  ['valid scenario that hands its helper over', null, "declare const test:(n:string,f:()=>void)=>void; declare const expect:(n:number)=>{toBe:(n:number)=>void}; const see=(n:number)=>{expect(n).toBe(1)}; test('a',()=>{[1].forEach(see)})", '../e2e/handed.spec.ts'],
  ['plain JS', null, 'export const sum = (a,b) => a+b', 'features/sum.js'],
]
try {
  process.chdir(temp)
  write('tsconfig.json', JSON.stringify({ compilerOptions, include: ['src'] }))
  write('src/index.css', '--color-good: var(--good);')
  write('src/routes/__root.tsx', 'export const Route=1')
  write('src/routeTree.gen.ts', "declare const tree: {\n  '/': { fullPath: '/' }\n  '/orders/': { fullPath: '/orders' }\n  '/orders/$orderId': { fullPath: '/orders/$orderId' }\n  '/$name/': { fullPath: '/$name/' }\n  '/$shop/$place': { fullPath: '/$shop/$place' }\n  '/$shop/stock': { fullPath: '/$shop/stock' }\n  '/$shop/box/$itemId': { fullPath: '/$shop/box/$itemId' }\n}")
  write('src/domain/language.ts', "export const languages=['pl','en']")
  write('package.json', JSON.stringify({ name: 'fixture', private: true, dependencies: { next: '16.5.3' } }))
  write(
    'src/query-stub.d.ts',
    "declare module '@tanstack/react-query' {export function useQuery(opts:{queryKey:unknown[],queryFn:()=>Promise<Response>}):unknown; export function useMutation():unknown}",
  )
  write('src/api-stub.d.ts', "declare module '@/queries/api' {export const api:Record<'GET'|'POST',(path:string)=>unknown>}")
  write('src/client-stub.d.ts', "declare module 'openapi-fetch' {const create:()=>unknown; export default create}")
  const files = cases.map(([, , code, path], i) => {
    const file = 'src/' + (path ?? 'features/case' + i + '.tsx')
    write(file, code)
    return file
  })
  const lint = new ESLint({ cwd: temp, overrideConfigFile: join(home, 'eslint.config.mjs') })
  for (const [i, [label, id, , , severity = 2]] of cases.entries()) {
    const [result] = await lint.lintFiles([files[i]])
    const messages = result?.messages ?? []
    verify(
      label,
      result &&
        !result.fatalErrorCount &&
        (id ? messages.some((m) => m.ruleId === id && m.severity === severity) : messages.length === 0),
      messages,
    )
  }
  rmSync('src/routes', { recursive: true })
  // A new process, because this one has already read the configuration for an application with routes.
  const [, plain] = run('eslint', 'eslint', ['--config', join(home, 'eslint.config.mjs'), 'src/components/home.tsx'])
  verify('address in an application without these routes', !plain.includes('pages-stay-below') && !plain.includes('Oops'), plain)
  rmSync('src', { recursive: true })
  write('src/main.ts', "import './domain/x'; export const a=1")
  write('src/domain/x.ts', "import '@/components/y'; export const x=1")
  write('src/components/y.ts', "import '../domain/x'; export const y=1")
  write('src/features/orphan.tsx', 'export const orphan = <div onClick={()=>{}}>OK</div>')
  mkdirSync('quality')
  const configs = ['dependency-cruiser.cjs', 'oxlint.json', 'knip.json', 'knip.shared.json']
  const projects = ['tsconfig.json', 'tsconfig.vite.json', 'tsconfig.strict.json']
  for (const f of [...configs, ...projects]) copyFileSync(join(home, f), join('quality', f))
  const [arch, out] = run('dependency-cruiser', 'depcruise', [
    '--config',
    'quality/dependency-cruiser.cjs',
    'src',
  ])
  for (const name of ['no-cycles', 'domain-is-independent']) verify(name, arch > 0 && out.includes(name), out)
  const [a11y, oa] = run('oxlint', 'oxlint', ['--config', 'quality/oxlint.json', '--no-ignore', 'src'])
  verify(
    'clickable div',
    a11y === 1 && /click-events-have-key-events|no-static-element-interactions/.test(oa),
    oa,
  )
  const [dead, od] = run('knip', 'knip', ['--config', 'quality/knip.json', '--include', 'files'])
  verify('unused file', dead === 1 && od.includes('orphan.tsx'), od)
  write('src/components/spare.ts', 'export const spare=1')
  write('src/typecheck.ts', 'export const invalid:number = [1][5]')
  const languageTable = join(base, 'src/domain/language.ts')
  const hasLanguages = existsSync(languageTable)
  if (hasLanguages) {
    const { languages } = await import(pathToFileURL(languageTable))
    const texts = (last) => `import {inLanguages} from './language'; export const texts=inLanguages({${languages.map((language, i) => `${JSON.stringify(language)}:${i === languages.length - 1 ? last : "{title:'a',count:(n:number)=>`${n}`}"}`)}})`
    copyFileSync(languageTable, 'src/domain/language.ts')
    write('src/domain/missing.ts', texts("{title:'a'}"))
    write('src/domain/surplus.ts', texts("{title:'a',count:()=>'',more:'b'}"))
    write('src/domain/complete.ts', texts("{title:'b',count:(n)=>`${n}`}"))
  }
  const unchecked = { compilerOptions: { ...compilerOptions, noCheck: true }, include: ['src'] }
  write('tsconfig.json', JSON.stringify(unchecked))
  const [types, ot] = run('typescript', 'tsc', ['-p', 'quality/tsconfig.json'])
  verify(
    'unchecked indexed access despite noCheck',
    types !== 0 && ot.includes('typecheck.ts') && ot.includes('TS2322'),
    ot,
  )
  if (hasLanguages) {
    verify('text missing in one language', ot.includes('src/domain/missing.ts'), ot)
    verify('text surplus in one language', ot.includes('src/domain/surplus.ts'), ot)
    verify('valid texts of every language', !ot.includes('src/domain/complete.ts'), ot)
  }
  mkdirSync('quality/node_modules')
  Object.assign(unchecked.compilerOptions, { noPropertyAccessFromIndexSignature: true, composite: true })
  Object.assign(unchecked.compilerOptions, { declarationMap: true, emitDeclarationOnly: true })
  write('tsconfig.app.json', JSON.stringify(unchecked))
  write(
    'tsconfig.json',
    JSON.stringify({
      compilerOptions: { noPropertyAccessFromIndexSignature: false },
      files: [],
      references: [{ path: './tsconfig.app.json' }],
    }),
  )
  write('src/labels.ts', 'const labels:Record<string,string>={}; export const home=labels.home')
  const [viteTypes, ovt] = runner('types')
  verify(
    'Vite references types',
    viteTypes === 1 && ovt.includes('typecheck.ts') && ovt.includes('TS2322') && ovt.includes('TS4111'),
    ovt,
  )
  rmSync('src/features/orphan.tsx')
  const [, os1] = runner('dead')
  verify('unused shared part is listed, not refused', /Not an error[^]*spare\.ts/.test(os1) && !/spare\.ts[^]*Not an error/.test(os1), os1)
  const [viteArch, ova] = runner('arch')
  verify(
    'Vite references aliases',
    viteArch === 1 && ova.includes('domain-is-independent') && !ova.includes('local-imports-resolve'),
    ova,
  )
  rmSync('src', { recursive: true })
  write('src/main.ts', "import './routes/index'; import './components/ui/box'; import './queries/api.gen'")
  write('src/routes/index.ts', 'export const Route = 1')
  write('src/components/ui/box.ts', 'export const Box = 1')
  write('src/queries/api.gen.ts', '/* eslint-disable */\nexport const x: any = 1')
  write('src/components/up.ts', "import '../routes/index'")
  write('src/routes/__root.tsx', 'export const Root = 1')
  write('src/routes/other.ts', "import './index'; import './-part'")
  write('src/routes/-part.ts', 'export const part = 1')
  write('src/routes/index.test.ts', "import './index'")
  write('src/features/Orders.ts', "import './Help.texts'; import './Orders/Row'")
  write('src/features/Orders/Row.ts', 'export const Row = 1')
  write('src/features/Help.texts.ts', 'export const texts = 1')
  write('src/components/Loose.tsx', 'export const Loose = () => <Label>Name</Label>')
  write('src/components/ui/label.tsx', 'export const Label = (props: object) => <label {...props} />')
  write('src/components/Named.tsx', 'export const Named = () => <>{[<Label><Checkbox />Gift</Label>, <Label><Switch />Express</Label>, <Label><Radio value="a" />Metres</Label>]}</>')
  const [, routes] = run('dependency-cruiser', 'depcruise', ['--config', 'quality/dependency-cruiser.cjs', 'src'])
  verify('page imports a page', routes.includes('pages-know-no-pages: src/features/Orders.ts → src/features/Help.texts.ts'), routes)
  verify('valid section of the same page', !routes.includes('Orders/Row.ts'), routes)
  verify('route imports a route', routes.includes('routes-know-no-routes: src/routes/other.ts → src/routes/index.ts'), routes)
  verify('valid test of a route', !routes.includes('src/routes/index.test.ts'), routes)
  verify('valid private part of a route', !routes.includes('src/routes/-part.ts'), routes)
  verify('component imports a route', routes.includes('no-upward-imports'), routes)
  const [a11yLabels, labels] = run('oxlint', 'oxlint', ['--config', 'quality/oxlint.json', '--format', 'unix', '--no-ignore', 'src'])
  verify('label without a control', a11yLabels === 1 && /Loose\.tsx.*label-has-associated-control/.test(labels), labels)
  verify('valid label around a checkbox, a switch and a radio', a11yLabels === 1 && !/Named\.tsx.*label-has-associated-control/.test(labels), labels)
  verify('valid library label', a11yLabels === 1 && !/ui[\\/]label\.tsx/.test(labels), labels)
  write('mock/handlers.ts', 'export const answer = 1')
  write('src/components/fake.ts', "import '../../mock/handlers'")
  const [fake, of] = run('dependency-cruiser', 'depcruise', ['--config', 'quality/dependency-cruiser.cjs', 'src'])
  verify('fake API in the app', fake > 0 && of.includes('no-fake-api-in-the-app: src/components/fake.ts'), of)
  verify('valid import inside the app', !/no-fake-api-in-the-app: src\/(?!components\/fake)/.test(of), of)
  rmSync('src/components/fake.ts')
  write('src/integrations/fetchInTime.ts', 'export const fetchInTime = 1')
  write('src/queries/api.ts', "import 'openapi-fetch'; import '../integrations/fetchInTime'")
  write('src/components/network.ts', "import '../integrations/fetchInTime'")
  write('src/integrations/client.ts', "import 'openapi-fetch'")
  write('src/integrations/backwards.ts', "import '../queries/api'")
  write('src/stores/basket.ts', 'export const basket = 1')
  write('src/integrations/storage.ts', "import '../stores/basket'")
  const doors = { kit: '@base-ui/react/dialog', variants: 'class-variance-authority', virtual: '@tanstack/react-virtual', query: '@tanstack/react-query' }
  write('src/index.css', '--color-good: var(--good);')
  for (const [name, library] of Object.entries(doors)) write(`src/features/${name}.ts`, `import '${library}'`)
  write('src/components/ui/dialog.ts', "import '@base-ui/react/dialog'")
  write('src/queries/boxes.ts', "import '@tanstack/react-query'; import './api.gen'")
  write('src/features/server.ts', "import '../queries/api.gen'")
  const clients = { static: "import 'openapi-fetch'", dynamic: "export const load=()=>import('openapi-fetch')", required: "require('openapi-fetch')" }
  for (const [name, code] of Object.entries(clients)) write(`src/queries/${name}.js`, code)
  const [, network] = run('dependency-cruiser', 'depcruise', ['--config', 'quality/dependency-cruiser.cjs', 'src'])
  for (const [name, rule] of [['kit', 'kit-library-only-in-the-kit'], ['variants', 'kit-library-only-in-the-kit'], ['virtual', 'virtual-list-only-in-an-adapter'], ['query', 'query-library-only-in-queries'], ['server', 'server-types-only-in-queries']]) {
    verify(`past the door: ${name}`, network.includes(`${rule}: src/features/${name}.ts`), network)
    rmSync(`src/features/${name}.ts`)
  }
  write('src/index.css', '')
  write('src/features/kit.ts', "import '@base-ui/react/dialog'")
  const [, free] = run('dependency-cruiser', 'depcruise', ['--config', 'quality/dependency-cruiser.cjs', 'src'])
  verify('valid own look of an application that only installed the kit', !free.includes('kit-library-only-in-the-kit'), free)
  rmSync('src/features/kit.ts')
  verify('valid library behind its door', !/only-in-[a-z-]+: src\/(?:components\/ui\/dialog|queries\/boxes)/.test(network), network)
  rmSync('src/components/ui/dialog.ts')
  rmSync('src/queries/boxes.ts')
  verify('network taken past the API client', network.includes('network-only-through-api: src/components/network.ts'), network)
  verify('valid network under the API client', !network.includes('network-only-through-api: src/queries/api.ts'), network)
  for (const name of Object.keys(clients)) {
    verify(`second API client, ${name}`, network.includes(`one-api-client: src/queries/${name}.js`), network)
    rmSync(`src/queries/${name}.js`)
  }
  write('src/integrations/fetchInTime.ts', "import 'openapi-fetch'")
  const [, below] = run('dependency-cruiser', 'depcruise', ['--config', 'quality/dependency-cruiser.cjs', 'src'])
  verify('API client below the fetch', below.includes('one-api-client: src/integrations/fetchInTime.ts'), below)
  verify('API client in another adapter', network.includes('one-api-client: src/integrations/client.ts'), network)
  verify('adapter that sends requests', network.includes('integrations-know-no-queries: src/integrations/backwards.ts'), network)
  verify('valid adapter under the queries', !below.includes('integrations-know-no-queries: src/integrations/fetchInTime.ts'), below)
  verify('adapter that reads a store', network.includes('integrations-know-no-queries: src/integrations/storage.ts'), network)
  rmSync('src/integrations/client.ts')
  rmSync('src/integrations/backwards.ts')
  rmSync('src/integrations/storage.ts')
  rmSync('src/stores', { recursive: true })
  rmSync('src/components/network.ts')
  rmSync('src/queries/api.ts')
  rmSync('src/integrations/fetchInTime.ts')
  const [knip, exported] = run('knip', 'knip', ['--config', 'quality/knip.json', '--include', 'exports'])
  verify('valid route, library and generated exports', knip === 0, exported)
  verify('generated file is not linted', await lint.isPathIgnored(join(temp, 'src/queries/api.gen.ts')), '')
  verify('invented generated file', !(await lint.isPathIgnored(join(temp, 'src/features/bypass.gen.ts'))), '')
  const number = { $ref: '#/components/parameters/Number' }
  const version = { name: 'If-Match', in: 'header', required: true }
  const contract = (path, operation) => ({
    paths: { [path]: operation },
    components: { parameters: { Number: { name: 'Idempotency-Key', in: 'header', required: true } } },
  })
  write('copied/one.ts', "import {limit} from './limit'; const tidy=(text:string)=>text.trim().replace(/\\s+/g,' ').slice(0,limit); export const one=tidy")
  write('copied/two.ts', "import {limit as most} from './limit'; function clean(value:string){return value.trim().replace(/\\s+/g,' ').slice(0,most)} export const two=(value:string)=>clean(value)")
  write('copied/three.ts', "import {limit} from './limit'; export const tidy=(written:string)=>written.trim().replace(/\\s+/g,' ').slice(0,limit)")
  write('copied/other.ts', "import {limit} from './other'; export const tidy=(text:string)=>text.trim().replace(/\\s+/g,' ').slice(0,limit)")
  write('copied/inside.ts', "export const make=(limit:number)=>{const tidy=(text:string)=>text.trim().replace(/\\s+/g,' ').slice(0,limit); return tidy}")
  write('copied/money.ts', 'type Money={minor:number;currency:string}; export const sumMoney=(all:Money[])=>all.map(({currency,minor})=>[currency,minor]).map(([currency,minor])=>({minor,currency}))')
  write('copied/weight.ts', 'type Weight={grams:number;unit:string}; export const sumWeights=(all:Weight[])=>all.map(({unit,grams})=>[unit,grams]).map(([unit,grams])=>({grams,unit}))')
  const copies = copiesIn('copied')
  verify('same helper under other names', copies.length === 1 && copies[0].length === 3 && copies[0].every((place) => /one|two|three/.test(place)), copies)
  const twins = [
    ['helper that uses a function written below', 1, "const go=(a:number)=>{return [a,low(a)].map(String).join('-'); function low(b:number){return b-1}}; export const x=go", "const go=(c:number)=>{return [c,less(c)].map(String).join('-'); function less(d:number){return d-1}}; export const x=go"],
    ['valid helpers from two libraries under one name', 0, "import * as kit from 'one'; export const show=(a:number)=>kit.write(kit.read(a+1),'x')", "import * as kit from 'two'; export const show=(a:number)=>kit.write(kit.read(a+1),'x')"],
    ['same library under two names', 1, "import * as kit from 'one'; export const show=(a:number)=>kit.write(kit.read(a+1),'x')", "import * as all from 'one'; export const show=(a:number)=>all.write(all.read(a+1),'x')"],
    ['valid helpers from two libraries whose name is used again inside', 0, "import * as kit from 'one'; export const show=(a:number)=>[kit.read(a+1),[a].map((kit)=>kit+1),kit.write(a)]", "import * as kit from 'two'; export const show=(a:number)=>[kit.read(a+1),[a].map((kit)=>kit+1),kit.write(a)]"],
    ['same helper with its own names in a loop, a block and a catch', 1, "export const all=(a:number[])=>{let sum=0; for(const one of a){const two=one*2; sum+=two} try{return sum}catch(wrong){throw wrong}}", "export function every(b:number[]){let all=0; for(const each of b){const more=each*2; all+=more} try{return all}catch(fault){throw fault}}"],
    ['valid helpers that draw other elements', 0, "export const show=(li:number)=><li title='a'>{[li,li+1].map((one)=>one+1)}</li>", "export const show=(td:number)=><td title='a'>{[td,td+1].map((one)=>one+1)}</td>"],
    ['valid helpers with other methods', 0, "export const show=(add:number)=>({add(x:number){return [x+add,x-add].map((one)=>one+1)}})", "export const show=(sub:number)=>({sub(x:number){return [x+sub,x-sub].map((one)=>one+1)}})"],
    ['valid helpers that belong to their loop', 0, "export const run=(all:number[])=>{for(const one of all){const tell=(a:number)=>[a+one,a-one].map((b)=>b+1); tell(1)}}", "export const walk=(all:number[])=>{console.log(1); for(const one of all){const say=(a:number)=>[a+one,a-one].map((b)=>b+1); say(2)}}"],
    ['valid helper that waits beside one that does not', 0, "export const show=(a:number[])=>a.map((b)=>b+1).filter((b)=>b>2)", "export const show=async (a:number[])=>a.map((b)=>b+1).filter((b)=>b>2)"],
    ['valid helpers that join differently', 0, "export const show=(a:number[])=>a.map((b)=>b+1).filter((b)=>b>2).join('')", "export const show=(a:number[])=>a.map((b)=>b+1).filter((b)=>b>2).join(' ')"],
  ]
  twins.forEach(([label, count, one, other], index) => {
    write(`twins${index}/one.tsx`, one)
    write(`twins${index}/other.tsx`, other)
    const found = copiesIn(`twins${index}`)
    verify(label, found.length === count, found)
  })
  const promises = [
    ['save without a number', '/orders', { post: {} }, 'Idempotency-Key'],
    ['save with an optional number', '/orders', { post: { parameters: [{ name: 'Idempotency-Key', in: 'header' }] } }, 'Idempotency-Key'],
    ['number in the address', '/orders', { post: { parameters: [{ name: 'Idempotency-Key', in: 'query', required: true }] } }, 'Idempotency-Key'],
    ['change without a version', '/orders/{id}/note', { put: { parameters: [number] } }, 'If-Match'],
    ['number the operation makes optional', '/orders', { parameters: [number], post: { parameters: [{ name: 'idempotency-key', in: 'header', required: false }] } }, 'Idempotency-Key'],
    ['delete without headers', '/orders/{id}', { delete: {} }, 'DELETE /orders/{id}'],
    ['exception without a reason', '/quote', { post: { 'x-writes-nothing': ' ' } }, 'has to say why'],
    ['exception that only says yes', '/quote', { post: { 'x-writes-nothing': true } }, 'has to say why'],
    ['valid create', '/orders', { post: { parameters: [number] } }],
    ['valid change', '/orders/{id}', { parameters: [version], patch: { parameters: [number] } }],
    ['valid read', '/orders/{id}', { get: {} }],
    ['valid exception', '/quote', { post: { 'x-writes-nothing': 'Only calculates.' } }],
  ]
  for (const [label, path, operation, expected] of promises) {
    const problems = contractProblems(contract(path, operation))
    verify('contract: ' + label, expected ? problems.some((problem) => problem.includes(expected)) : problems.length === 0, problems)
  }
  write('contract/openapi.json', JSON.stringify(contract('/orders', { post: {} })))
  const [broken, ob] = runner('contract')
  verify('contract check stops the run', broken === 1 && ob.includes('POST /orders'), ob)
  write('contract/openapi.json', JSON.stringify(contract('/orders', { post: { parameters: [number] } })))
  const [sound, os] = runner('contract')
  verify('valid contract passes the run', sound === 0, os)
} finally {
  process.chdir(base)
  rmSync(temp, { recursive: true, force: true })
}
console.log({ pass, fail })
if (fail) process.exitCode = 1
