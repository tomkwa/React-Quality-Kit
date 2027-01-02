# Acceptance

Nobody accepts their own work. When everything above is done and committed, give the commit to another agent, of another model if there is one. It gets the description of the feature with the decisions of the owner, the approved mockup, the commit and this file. It does not get your report, your list of tests or your opinion.

If you are the one who accepts:

1. Work in a clean checkout of that commit. Write only in `tmp/`, the recordings go to `reports/` by themselves. You judge, the author corrects.
2. Before you open the code or the tests, write down from the description what a person must be able to do and see. That list is what you check. Later the code may explain what you see, but it does not replace seeing it.
3. Walk through it as that person, in `tmp/accept/*.spec.ts`, with `test` and `expect` from `../../e2e/test.ts` and the helpers from `../../e2e/network.ts` and the file of the subject, such as `../../e2e/orders.ts`. One test is one story: the main way from the menu to the end, then the two or three failures that would cost the most here, then the neighbouring screens that the change could have broken. Every `test.step` is a caption on the recording, in the language of the owner and at most 50 characters long, so that it fits on an iPad: what I do and what should happen. The main way takes at most a minute. Invented data only.
4. `npm run accept` builds the commit and walks through the built application on a desktop and on an iPad held both ways, with a recording in `reports/accept/`. `CI=1 npm run test:browser` runs all scenarios against the built application. When a real server already has the feature, walk with `API_URL=http://127.0.0.1:3000 npm run accept` too.
5. Look at the recording or at pictures of each step. A green test does not see a text that is cut off, covered or misleading.
6. Look at each new screen once more and answer with a place on it: What could disappear without anybody missing it? Does every button and link do something? Where does every number come from? Is anything said twice? Is the most important action the easiest to see?
7. When a step fails, find out whether the application or your walk is wrong before you report it.
8. Report the commit, a table with what I did, what I saw and the result, then what I did not check. Write it in the language of the owner and end with one verdict: accepted or to correct. An unmet point of the description, lost or doubled data, or a screen that says something untrue is always to correct. Name the remarks that do not stop the work separately.

The author turns every defect into a scenario in `e2e/`, sees it fail, and corrects the cause. Any later change of the code needs an acceptance of the new commit. The report and one short recording of the main way go into the pull request. GitHub takes a recording only by dragging the file into the description in a browser, so without one give the owner its path. The owner decides about the merge.

An application that only installed the kit has no `npm run accept`. Build it, serve the build and keep the same order with its own browser tests.

