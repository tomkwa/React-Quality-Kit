# React engineering rules

Applies to this application's React and TypeScript source under `src/`. Follow the existing router, UI kit, package manager, API layer and tests. The quality tools have their own npm lockfile. Do not introduce a library just because this document mentions it.

## API and fake API

- `contract/openapi.json` is the only description of the API. After changing it run `npm run api:types`. Never edit `src/queries/api.gen.ts` or `src/routeTree.gen.ts` by hand.
- `npm run dev` uses the fake API in `mock/handlers/`, one file with its own test for each subject, named once in `mock/handlers.ts`. `mock/api.ts` keeps the agreement by itself: it checks every request and answer against the contract, numbers saves, compares versions and undoes a refused save. A handler is a function in `answers`, named like the contract, such as `'PUT /orders/{orderId}/note'`. It gets `params`, `query`, `body` and the `state` of its subject, and `all` with the state of the others when one operation changes two. A read returns the data without `version`, or `undefined` when there is no such record, a list whose rows have a `version` adds `versionOf('/orders/7')` to each of them. A write changes `state` and returns nothing, or returns the code of the rule that refused it, such as `'TOO_MANY'`. Keep fake data in `createState`: every browser test starts with its own copy. `API_URL=http://127.0.0.1:3000 npm run dev` uses a real one.
- Without a connection every request fails at once and the screen says so. `networkMode: 'always'` and `retry: false` in `src/main.tsx` do that. The TanStack defaults wait and repeat in silence.
- `answer(api.GET(...))` gives the data. Every answer that is not a success throws `ApiError`, so there is no `error` to check. `isRefusal(error)` is true below 500: the server has decided. Nothing was saved, except at 410: this save was done, but its record has been removed since. One more exception: 401, 403 or 429 to a repeat, or to the read that checks an attempt, says nothing about the first attempt. Any other error, also 500 or a lost connection, means that nobody knows.
- The part of the address after `?` is read as plain text, so `?order=1001` gives `'1001'`. Read it in `validateSearch` with a default for nonsense.
- A mockup is a throwaway draft with invented data in `tmp/`. It is connected to nothing, its code is never copied, and it is deleted once the feature is accepted.

## Samples

`src/features/OrderNote.tsx` changes an existing record, `src/features/Checkout.tsx` creates a new one and `src/features/Orders.tsx` is a long list with a filter. Their scenarios are in `e2e/`, with helpers for lost, late and refused answers in `e2e/network.ts` and for orders in `e2e/orders.ts`. They show the style and one way to number a save. In the first two, `stageOf` decides in one place what is known about the record, before any part of the screen is drawn. A save whose end nobody knows has two ways out: repeat it, or give it up. Giving up first reads the record, and the form opens only when it is known that nothing was saved. Take what fits your screen and do not bend the screen to fit them.

## Pages and shared parts

A page is made of shared parts. A shared part never knows a page. So a page can be deleted, and nothing that other pages also use has to change.

1. **A page** is its route in `src/routes/` and its screen in `src/features/`, with its texts. It is the only place that knows its address, its filter and its name.
2. **A shared part** is everything in `src/components`, `src/queries`, `src/integrations` and `src/domain`. What depends on the page comes in as a prop: `<BackToList to="/orders">`. An address of a page written in a shared part is an error.
3. **The menu builds itself.** A page puts itself there, in its route: `staticData: { menu: { place: 1, name: inLanguages({ pl: 'Zamówienia', en: 'Orders' }) } }`. Never add a link to `Shell`.
4. **A page never imports another page.** When two need the same thing, move it to a shared part. A page may link to another page.
5. **A section of a page** is a component of its own, with its own texts and its own state. The page only puts sections one under another. What a section needs comes as a prop, and sections do not know each other. So one can be deleted or replaced by a new one in a single place of the page. When a page outgrows one file, it becomes a folder: `src/features/Orders/index.tsx` and a file for each section beside it.
6. **A new look is a new component.** When one page needs something a shared part cannot do, write it in the page. Do not add a switch to the shared part for one page. Move it up when a second page needs it. When you do change a shared part, it has to work as before for everybody else: run the scenarios of every page that uses it, and leave alone a part that no page uses now, because nothing would show that you broke it.
7. **Deleting a page or a section**: delete its route, its screen with its texts and its scenarios, or only the files of the section. Then run `node quality/run.mjs check`. It names every link that led there from other pages. It also lists the shared parts nobody uses now. That list is not an error: keep what the next page will need. When you delete the last page, add the new one before you run the checks: with no page at all the types complain in `Shell` and `NoSuchPage`, and these are not what to change.

8. **The look lives in `src/components/ui/` and the colors in `src/index.css`.** Every button, field and select comes from there. A color has a name that says what it means: `text-good`, `text-warn`, `text-destructive`. When a control or a color is missing, add it there.

## Subjects

A subject is one kind of document with its rules, such as orders. It has a place of its own in every layer, so that it can be added, deleted or given to somebody else without touching the others: `src/queries/orders.ts`, `src/domain/orders/`, `src/components/orders/`, `mock/handlers/orders.ts`, `e2e/orders.ts`. One subject never imports another. What several use, such as `src/domain/money.ts`, lies beside the folders. A page may use several.

- A save names its subject: `useSave({ kind: 'order', … })`. An order 7 and a return 7 are two documents.
- The names of the server end in `src/queries/`. When the server renames a field or a value and its meaning stays, translate it there, where the answer comes in and where a save goes out, and change no screen.
- A limit that the screen checks and the server too has a test that asks both, like in `mock/handlers/orders.test.ts`.

A write requires the header `Idempotency-Key`: the number of one decision, the same when it is repeated. Every write under an address with an ID in it also requires `If-Match` with the version the person saw. Reads and writes return the whole record with `version`. `node quality/run.mjs contract` checks that the contract asks for them.

## Fast like a desktop program

A click shows something at once, going back is instant, waiting for the server happens in the background. Reasons and numbers are in `docs/architektura.md`.

1. **Ask before the click.** Every place to go is a `Link`. Hover, keyboard focus and touch start the `loader` of its route. A route whose screen reads something known from the address has a loader that starts all those reads side by side, with the same query options as the screen: `prepareOrder(context.client, params.orderId)`. The loader returns no promise. A returned promise holds the click back until the server answers.
2. **Never clear the screen.** The menu stays. While a record is on its way, show what the list already knows about it (`useListedOrder`), and keep it when the read fails. While a new filter is on its way, keep the old rows, dimmed, with a text that says so (`keepPreviousData`). What is not known yet cannot be edited.
3. **Memory first, server behind it.** The defaults are in `src/main.tsx`. Kept data is shown at once also when it is old, so `staleTime` saves requests and does not make a screen faster. 30 seconds for lists. 5 seconds and `refetchOnWindowFocus: 'always'` for a record that somebody may change. 0 for a price or a limit the person decides by.
4. **After a save, one function per record** stops the reads under way, puts the answer into the record and into its row in every list, then invalidates the lists without waiting for them. Skip the lists only when they neither show, search nor sort by what has changed. See `show` in `src/queries/orders.ts`.
5. **A list** keeps its filter in the address, loads pages by the last row and not by a page number, and draws only visible rows (`RowList`). `validateSearch` returns every key, also when it is `undefined`: a key it leaves out comes back to the screen as raw text.
6. **Going back** returns to the same filter, place and row. A row's `Link` leaves the address of its list in the state of the new entry (`state={{ listBefore: '/orders' }}`) and the row finds its own address with the same `linkTo` as the link, so the way back is known also after a reload or after Back from another screen. With it `BackToList` goes one step back, without it, it is a plain link. Arrows move between rows, also right after a click in the menu. Enter opens, Esc goes back.
7. `isLoadedEarly: true` in the menu entry only for the one to three main pages.
8. Never say "saved" before the server does. Say it with `<Notice tone="saved">`: after every scenario a shared check looks for this tone next to an error. Never keep data on the disk of the computer. The chosen language is the only thing kept there.

## Languages

Every text for people exists in every language of the application, from the first screen on. The table of languages is `src/domain/language.ts`, the first one is the default.

1. **Texts live next to their screen**, in `Orders.texts.ts` beside `Orders.tsx`: `export const texts = inLanguages({ pl: {…}, en: {…} })`. A missing or a surplus text in any language is a type error. The screen takes them with `const t = useTexts(texts)` from `src/integrations/language.ts` and shows `{t.title}`. Labels such as `aria-label` and `placeholder` are texts too. The rule `project/texts-in-languages` stops most texts written anywhere else in `src/`, but not a single word kept in a variable, so look for those yourself.
2. **Write whole sentences.** What changes inside goes in as a parameter, because the order of words differs. The first language gives its type, `(orderId: string) => …`, the others only its name, `(orderId) => …`. Never glue a sentence from pieces, never translate word for word, and do not reuse one text in two places only because the Polish is the same.
3. **Keep the fact, not the sentence.** State, `src/domain` and the server give a code, such as `'tooMuch'` or the status 403. The sentence is chosen while drawing. That is why a message already on the screen changes its language too.
4. **Numbers, money and dates** are formatted in `src/domain/`, nowhere else. A screen asks for its language: `moneyIn(useLanguage())` from `src/domain/money.ts`. **Plurals** belong to the sentence, so the file with texts makes them, once for each language: `const pl = pluralIn('pl')`, then `pl(count, { one, few, many, other })`. See `OrderNote.texts.ts`. The currency belongs to the amount, not to the language. What a person types is read the same way in every language, and what could mean two things is refused.
5. **Changing the language is not a move to another screen.** No reload, no request, typed text and the place in a list stay. What people wrote, such as notes and names, is never translated.
6. The title of the browser tab is the name of the application from `index.html`, the same in every language.
7. A new language: add its two-letter code to `src/domain/language.ts`. The type check then lists every file in `src/` that misses it. Add a walk through the main screens in this language to `e2e/language.spec.ts`.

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
15. Hold back every answer of the server. Hover, then click: is the record there, after how many requests? Click without hovering: what does the screen show while it waits, and does the menu stay? Save, then go back: does the list show the change, the same filter and the same place?
16. Read your code once more: which value is kept although it could be computed, which copy can go stale, which key misses something that changes the answer?

## Rules the checks hold you to

- Routes compose features. Requests go out only from `src/queries/`, through `api`. Each folder imports only from the ones after it, never back and never in a circle: `src/routes`, `src/features`, `src/components`, `src/queries`, `src/integrations`, `src/domain`. `src/domain` knows no React, network or browser.
- Raw `useEffect`, `useLayoutEffect` and `useInsertionEffect` live only in `src/integrations/`, one hook for one outside source, with its cleanup. An event handler saves, an effect never does.
- No comments in `src/`. Say it in names, types and tests.
- Strict TypeScript: no `any`, no narrowing `as`, no `!`, no ignored promise. Parse outside values from `unknown`.
- Native elements, a label for every field, the keyboard works. Loading, empty, failed and waiting each look different.
- `memo`, `useMemo` and `useCallback` only for a measured cost.
- In Next App Router start from server components and keep secrets on the server. Check access on the server for every scoped operation.

## Before you hand it over

1. Read the closest feature first and reuse what it uses. When two screens need the same thing, move it to a shared place instead of copying it, and check the first screen again. Limit the change to the task.
2. Turn the points of the list that this screen can really meet into scenarios in `e2e/`, and rules without a screen into unit tests. A scenario checks the effect, not only the message.
3. Run `npm run api:check`, `node quality/run.mjs strict`, `npm test`, `npm run build` and `npm run test:browser`. In an application that only installed the kit, run `node quality/run.mjs check` and its own tests. For a change in `quality/` also run `node quality/test.mjs`. Do not change versions, thresholds, ignore lists or CI to get a feature through.
4. Report what changed, what you ran, the breaking list and what you did not check. Never send private code or credentials outside.

## Acceptance

Nobody accepts their own work. When everything above is done and committed, give the commit to another agent, of another model if there is one. It gets the description of the feature with the decisions of the owner, the approved mockup, the commit and this section. It does not get your report, your list of tests or your opinion.

If you are the one who accepts:

1. Work in a clean checkout of that commit. Write only in `tmp/`, the recordings go to `reports/` by themselves. You judge, the author corrects.
2. Before you open the code or the tests, write down from the description what a person must be able to do and see. That list is what you check. Later the code may explain what you see, but it does not replace seeing it.
3. Walk through it as that person, in `tmp/accept/*.spec.ts`, with `test` and `expect` from `../../e2e/test.ts` and the helpers from `../../e2e/network.ts`. One test is one story: the main way from the menu to the end, then the two or three failures that would cost the most here, then the neighbouring screens that the change could have broken. Every `test.step` is a caption on the recording, in the language of the owner and at most 50 characters long, so that it fits on an iPad: what I do and what should happen. The main way takes at most a minute. Invented data only.
4. `npm run accept` builds the commit and walks through the built application on a desktop and on an iPad held both ways, with a recording in `reports/accept/`. `CI=1 npm run test:browser` runs all scenarios against the built application. When a real server already has the feature, walk with `API_URL=http://127.0.0.1:3000 npm run accept` too.
5. Look at the recording or at pictures of each step. A green test does not see a text that is cut off, covered or misleading.
6. When a step fails, find out whether the application or your walk is wrong before you report it.
7. Report the commit, a table with what I did, what I saw and the result, then what I did not check. Write it in the language of the owner and end with one verdict: accepted or to correct. An unmet point of the description, lost or doubled data, or a screen that says something untrue is always to correct. Name the remarks that do not stop the work separately.

The author turns every defect into a scenario in `e2e/`, sees it fail, and corrects the cause. Any later change of the code needs an acceptance of the new commit. The report and one short recording of the main way go into the pull request. GitHub takes a recording only by dragging the file into the description in a browser, so without one give the owner its path. The owner decides about the merge.

An application that only installed the kit has no `npm run accept`. Build it, serve the build and keep the same order with its own browser tests.

## Guides

- `docs/architektura.md` — how the application should feel: loading ahead, memory, lists, code in pieces.
- `docs/kontrole.md` — automatic checks, enforcement levels, architecture and CI.
- `docs/narzedzia.md` — React Doctor, React Scan, Testing Library, Playwright, axe and Vercel.
- `docs/graphify.md` — optional local code graph and impact analysis.
