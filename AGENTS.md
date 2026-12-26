# React engineering rules

Applies to this application's React and TypeScript source under `src/`. Follow the existing router, UI kit, package manager, API layer and tests. The quality tools have their own npm lockfile. Do not introduce a library just because this document mentions it.

## API and fake API

- `contract/openapi.json` is the only description of the API. After changing it run `npm run api:types`. Never edit `src/queries/api.gen.ts` or `src/routeTree.gen.ts` by hand.
- `npm run dev` uses the fake API in `mock/handlers.ts`. `mock/api.ts` keeps the agreement by itself: it checks every request and answer against the contract, numbers saves, compares versions and undoes a refused save. A handler is a `case` named like the contract, such as `'PATCH /orders/{orderId}'`. It gets `params`, `query`, `body` and `state`. A read returns the data without `version`, a list adds `versionOf('/orders/7')` to each document in it. A write changes `state` and returns nothing, or returns the code of the rule that refused it, such as `'TOO_MANY'`. Keep fake data in `createState`: every browser test starts with its own copy. `API_URL=http://127.0.0.1:3000 npm run dev` uses a real one.
- Without a connection every request fails at once and the screen says so. `networkMode: 'always'` in `src/main.tsx` does that. The TanStack default waits in silence.
- `api` throws `ApiError` on every refusal, and `answer(api.GET(...))` gives the data. There is no `error` to check.
- A mockup is a throwaway draft with invented data in `tmp/`. It is connected to nothing, its code is never copied, and it is deleted once the feature is built.

## Every save goes through the shared form

`useSave` and the three shapes below own the save number, the version, the draft in the browser, the double click, the lost answer, the repeat, other people's changes and all the messages. Never write these again in a feature. Copy `src/features/OrderNote.tsx` for a change or an action on an existing document, and `src/features/Checkout.tsx` for creating one. `e2e/trials/main.tsx` shows the rest.

- `<SaveForm>` is the whole screen, with its own `<main>` and a bar at the bottom.
- `<SaveSection>` takes the same `form` and `texts` and is one part of a screen. Use as many as you need, also for one document. It minds only its own `fields`, so put there all that must not change unseen.
- `<SaveButton>` is one click and its undo, in a row or on a screen. `fields` has to give `done`. A row passes the document from the list as `loaded`, with its `version`, and then loads nothing itself. A saved row should stay in a filtered list until the filter changes, or the next row jumps under the finger.
```tsx
const form = useSave({
  ...order(row.orderId), action: 'sent', isAction: true, loaded: row,
  fields: ({ isSent }) => ({ done: isSent ? 'yes' : 'no' }),
  send: ({ done }, header) => api.PUT('/orders/{orderId}/sent', { params: { path: { orderId: row.orderId }, header }, body: { isSent: done === 'yes' } }),
})
return <SaveButton form={form} texts={{ title: 'Zamówienie 7', what: 'wysyłkę', submit: 'Oznacz jako wysłane', done: 'Wysłane', undo: 'Cofnij' }} />
```

1. **Contract.** A write requires the header `Idempotency-Key`. With a parameter in its path it also requires `If-Match`. Reads and writes return the whole document with `version`. A route that writes nothing says why in `x-writes-nothing`. `node quality/run.mjs contract` checks this.
2. **`src/queries/`.** Call `useSave({ document, action, load, fields, send })`. `document` is the address of the document and `action` names this form, together they name the draft. `fields` turns the document into texts to edit. `send` gets the texts and the header, and must build the request from them alone. A new document adds `creates: true`, takes its ID from the page address and shows `form.created` once it exists. Only `form.status === 'saved'` means that this form made it. An action that nothing is typed for adds `isAction: true`, and `fields` says what the click sends.
3. **`src/features/`.** Render one of the shapes with `form` and `texts`, and draw every input with `field(name, (control) => <Input {...control} />)`. `texts.what` is the saved thing in the accusative (`notatkę`), `texts.refusals` explains each rule code. `blocked` says why saving is not possible yet, `amount` is the money at stake. A field that is not text gets `set` as the second argument, `texts.show` says how a person reads its value, and `{ isGroup: true }` names a list of checkboxes. In `src/routes/__root.tsx` add one line that says where an unfinished save can be finished: an address, or the `SaveButton` itself.
4. **`e2e/`.** Call `accidents(...)` once with how to open, fill and save the screen, as in `e2e/order.spec.ts`. An action leaves out `fill`, a section adds `part` and a button `row`, both with the title. It runs every accident in Chromium and WebKit and checks the effect in the fake API. Test only your own rules yourself.

After signing in, call `openDrafts(personId)`. It deletes the drafts of the previous person. The template has no sign-in, so `src/main.tsx` passes an empty one.

## Before editing

1. Read the closest instructions, package scripts, TS configuration and relevant tests. Find an analogous feature. Reuse its stable interfaces.
2. Identify the owner of each changed value, the event that changes it, the identity of the edited record and its reset boundary. For shared code, inspect callers, imports and cache consumers. For a broad refactor, see `docs/graphify.md`. A stale graph or a missing edge is never proof a symbol is unused.
3. Pick a failing user scenario or a concrete acceptance test. Limit the diff to that behavior. Preserve unrelated work and public interfaces unless the task calls for a migration.

## Effects and state

- Keep rendering pure and deterministic. No I/O, mutations, state writes, analytics, random keys or timers during render, including inside memo factories. Never mutate props, state, query results or input parameters. Treat refs as imperative storage outside the rendered data flow.
- Raw `useEffect`, `useLayoutEffect` and `useInsertionEffect` belong exclusively in `src/integrations/`. Export a purpose-specific API. Do not re-export React effects, hide them in custom hooks elsewhere, use dynamic React imports, or replace them with microtasks, timers or store subscriptions.
- Call every React hook directly under its own name, as `useMemo(...)` or `React.useMemo(...)` with the namespace imported as `React`. No aliases, destructuring, re-exports, computed imports or passing a hook as a value. Name an integration hook after the external resource it synchronizes. Use complete dependencies, release the exact resource acquired, cancel obsolete work and tolerate setup → cleanup → setup. Layout effects require pre-paint measurements. Reserve insertion effects for CSS library infrastructure.
- Compute derived values in render or pure domain functions. Keep the smallest independent state close to its owner. Select by ID, derive the current object. Use event handlers for commands and mutations. Do not trigger a save by observing a boolean.
- Keep remote state in the existing query cache or framework, shareable filters and pagination in the URL, drafts in the form, transient UI locally. Document the lifetime of intentional snapshots. Preserve unsaved edits on background refresh. Reset at a deliberate identity change after handling dirty drafts.
- Use discriminated unions for mutually exclusive modes. Reuse mutation status. Prefer a reducer for transitions that must preserve invariants. Narrow global subscriptions with selectors. Avoid a single high-frequency context value for an entire screen.

## Code and dependency direction

- Routes compose features. Shared components, hooks, integrations, stores and queries must not import features or routes. Queries, integrations and stores must not import UI or shared UI hooks. Keep domain code independent of other app layers, React, Next, query clients, stores, browser APIs and I/O. No import cycles. See `quality/dependency-cruiser.cjs`.
- Write no comments in `src/`. That covers notes, JSDoc, TODOs, commented-out code and lint or TypeScript directives. Comments go stale when the code changes. Put intent in names, types and tests, and rationale in the pull request. The single exception is `/// <reference ... />` in a `.d.ts` file.
- Use stable record keys across insertion, deletion and sorting. Create temporary IDs once at item creation. Define component types at module scope. Avoid new abstraction layers without a concrete use case.
- Default to server components in Next App Router. Place client boundaries near interactive leaves. Keep secrets server-side. Check authorization and organization membership on the server for every scoped operation.
- Use strict TypeScript. Parse external values from `unknown`, narrow errors, handle nullability and missing indices. No explicit `any`, narrowing `as` assertions including `as never` and casts through `unknown`, non-null assertions or ignored promises. Await promises or handle rejection explicitly. Do not use `void` to hide failure.
- Use native interactive elements, accessible names, form labels and keyboard support. Handle focus on opening and closing dialogs. Cover empty, loading, error, retry and pending states. Do not inject raw HTML.

## Data and performance

- Include every response-changing input in the query key, including tenant, resource ID, filters, market and page when relevant. Never put secrets in keys. Do not display another tenant's previous data during transitions. Scope SSR clients per request and clear session-specific state on logout.
- Parallelize independent requests. Forward abort signals. Guard against stale responses and double submission. Target invalidation by the mutation's original scope. For optimistic writes, cancel conflicting reads and implement rollback, reconciliation and concurrent-edit handling.
- Measure before optimizing. Prefer simple expressions. Add manual `memo`, `useMemo` or `useCallback` only for a measured cost or a reference identity contract and state it in the pull request. Ensure behavior is correct without the cache.
- Review warnings for 6+ state hooks, 3+ boolean initializers, more than 8 JSX attributes, functions over 200 lines, files over 400 lines, complexity over 10 or depth over 3. Split by responsibility. Avoid mechanical wrappers to satisfy counts. Explain new dependencies and changes to client boundaries.

## Verification and delivery

1. Add or update tests of observable behavior. For fixes, reproduce the bug first when possible. For an editor cover sorting with active inputs, switching records and tenants, failed saves, late responses and repeated clicks as applicable. Include keyboard and focus checks for changed interactive UI.
2. Run `npm run check`, `npm test`, `npm run build` and `npm run test:browser` from the application root. In an application that only installed the kit, run `node quality/run.mjs check` and its own tests. For changes to policy or tooling also run `node quality/test.mjs` and `node quality/run.mjs strict`. Read `docs/kontrole.md` for setup. Do not change tool versions, thresholds, ignore lists, fixtures or CI to get a feature through checks.
3. Review the final diff. Fix new diagnostics. Explain unresolved warnings with evidence. For an existing failure, compare the same command against the baseline. Never claim an unrun test passed.
4. Report changed behavior, checks actually run, remaining risks and any migration steps. Avoid unrelated package or formatting churn. Never upload private code, traces, graphs or credentials to external services without authorization.

## Reference guides

- `docs/wzorce.md` — React patterns, counterexamples and regression scenarios.
- `docs/kontrole.md` — automatic checks, enforcement levels, architecture and CI.
- `docs/narzedzia.md` — React Doctor, React Scan, Testing Library, Playwright, axe and Vercel.
- `docs/graphify.md` — optional local code graph and impact analysis.
