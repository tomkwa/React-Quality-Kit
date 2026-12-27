# React engineering rules

Applies to this application's React and TypeScript source under `src/`. Follow the existing router, UI kit, package manager, API layer and tests. The quality tools have their own npm lockfile. Do not introduce a library just because this document mentions it.

## API and fake API

- `contract/openapi.json` is the only description of the API. After changing it run `npm run api:types`. Never edit `src/queries/api.gen.ts` or `src/routeTree.gen.ts` by hand.
- `npm run dev` uses the fake API in `mock/handlers.ts`. `mock/api.ts` keeps the agreement by itself: it checks every request and answer against the contract, numbers saves, compares versions and undoes a refused save. A handler is a `case` named like the contract, such as `'PUT /orders/{orderId}/note'`. It gets `params`, `query`, `body` and `state`. A read returns the data without `version`, or `undefined` when there is no such record, a list adds `versionOf('/orders/7')` to each document in it. A write changes `state` and returns nothing, or returns the code of the rule that refused it, such as `'TOO_MANY'`. Keep fake data in `createState`: every browser test starts with its own copy. `API_URL=http://127.0.0.1:3000 npm run dev` uses a real one.
- Without a connection every request fails at once and the screen says so. `networkMode: 'always'` and `retry: false` in `src/main.tsx` do that. The TanStack defaults wait and repeat in silence.
- `answer(api.GET(...))` gives the data. Every answer that is not a success throws `ApiError`, so there is no `error` to check. `isRefusal(error)` is true below 500: the server has decided. Nothing was saved, except at 410: this save was done, but its record has been removed since. One more exception: 401, 403 or 429 to a repeat, or to the read that checks an attempt, says nothing about the first attempt. Any other error, also 500 or a lost connection, means that nobody knows.
- The part of the address after `?` is read as plain text, so `?order=1001` gives `'1001'`. Read it in `validateSearch` with a default for nonsense.
- A mockup is a throwaway draft with invented data in `tmp/`. It is connected to nothing, its code is never copied, and it is deleted once the feature is built.

## Samples

`src/features/OrderNote.tsx` changes an existing record and `src/features/Checkout.tsx` creates a new one. Their scenarios are in `e2e/`, with helpers for lost, late and refused answers in `e2e/network.ts`. They show the style and one way to number a save. In both, `stageOf` decides in one place what is known about the record, before any part of the screen is drawn. A save whose end nobody knows has two ways out: repeat it, or give it up. Giving up first reads the record, and the form opens only when it is known that nothing was saved. Take what fits your screen and do not bend the screen to fit them.

A write requires the header `Idempotency-Key`: the number of one decision, the same when it is repeated. Every write under an address with an ID in it also requires `If-Match` with the version the person saw. Reads and writes return the whole record with `version`. `node quality/run.mjs contract` checks that the contract asks for them.

## Write, then try to break it

When the screen works, you are half way. Now be the person who wants to prove that it lies, loses text or saves twice. Go through the list in a running browser, with delayed, lost and refused answers (`page.route`). Correct the cause, not the symptom, and go through the list again after the last correction. Leave out only what the screen cannot meet, and report one line for each point: what you did, what you saw.

1. An answer of the save gets lost after the server has saved. Repeat it. How many saves, under how many numbers? What did the screen claim? Then every save keeps failing: can the person close the dialog, leave, save another record, and after coming back give up this attempt and correct the text?
2. Two clicks on every button that saves or opens a dialog, before the screen can change. Enter in a field.
3. A refusal, then a correction, then a save. Is there ever "saved" next to an error? Does "saved" stay when the next change begins, or come back with the next visit? Someone else changes the record after the refusal: does the person see that before they replace it?
4. Someone else saves the same record while you type: the same field, another field, another row of a list in the form, and a change that makes your value impossible.
5. Save something else about the same record on this screen, at the same moment and before the form. Both have to happen. A click that does nothing and says nothing is a failure too.
6. Type, then open another record. Type, then wait for a refresh in the background.
7. A slow save of A, go to B. What does B show when the answer comes? Close the dialog or leave during a save that is then refused: does the person hear about it, and is the text still there?
8. A slow list of shop A, change to shop B. A slow search for "k", then "ko".
9. A failed first load, and a failed refresh when the data is already there.
10. The address: nonsense in every parameter, a page that does not exist, a new search on page 3, Back.
11. Add two rows, delete the one between, sort them, with text typed in a neighbour.
12. Two rows saved at once, one refused. Is each message in its own row?
13. How many subscriptions are open after changing the shop three times and after leaving?
14. A comma in a price, an empty number, a text that is not a number, a value over the limit. On an iPad: tap a number and type over it.
15. Read your code once more: which value is kept although it could be computed, which copy can go stale, which key misses something that changes the answer?

## Rules the checks hold you to

- Routes compose features. Requests go out only from `src/queries/`, through `api`. Each folder imports only from the ones after it, never back and never in a circle: `src/routes`, `src/features`, `src/components`, `src/queries`, `src/integrations`, `src/domain`. `src/domain` knows no React, network or browser.
- Raw `useEffect`, `useLayoutEffect` and `useInsertionEffect` live only in `src/integrations/`, one hook for one outside source, with its cleanup. An event handler saves, an effect never does.
- No comments in `src/`. Say it in names, types and tests.
- Strict TypeScript: no `any`, no narrowing `as`, no `!`, no ignored promise. Parse outside values from `unknown`.
- Native elements, a label for every field, the keyboard works. Loading, empty, failed and waiting each look different.
- `memo`, `useMemo` and `useCallback` only for a measured cost.
- In Next App Router start from server components and keep secrets on the server. Check access on the server for every scoped operation.

## Before you hand it over

1. Read the closest feature first and reuse what it uses. Limit the change to the task.
2. Turn the points of the list that this screen can really meet into scenarios in `e2e/`, and rules without a screen into unit tests. A scenario checks the effect, not only the message.
3. Run `npm run api:check`, `node quality/run.mjs strict`, `npm test`, `npm run build` and `npm run test:browser`. In an application that only installed the kit, run `node quality/run.mjs check` and its own tests. For a change in `quality/` also run `node quality/test.mjs`. Do not change versions, thresholds, ignore lists or CI to get a feature through.
4. Report what changed, what you ran, the breaking list and what you did not check. Never send private code or credentials outside.

## Guides

- `docs/kontrole.md` — automatic checks, enforcement levels, architecture and CI.
- `docs/narzedzia.md` — React Doctor, React Scan, Testing Library, Playwright, axe and Vercel.
- `docs/graphify.md` — optional local code graph and impact analysis.
