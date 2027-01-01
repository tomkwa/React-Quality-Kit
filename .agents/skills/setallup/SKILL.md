---
name: setallup
description: One-time setup of a new application from this template. Installs every package (React, TanStack Router, Query and Virtual, the checks, the browsers), names the application, proves that it works and then removes itself. Use only when the person asks to set up the project or writes setallup.
---

# Set it all up, once

For a new application made from a copy of this template, not for work on the template itself. The script does all the work. You give it the name, watch it and report.

1. Take the name of the application from the request. Without one, ask for it. Ask nothing else.
2. From the root of the project run:

   ```sh
   node .agents/skills/setallup/setallup.mjs "Name of the application"
   ```

   Let it run for up to 10 minutes: set a long timeout or run it in the background. It installs exactly the versions from the lockfiles, because these were tested together. Do not update them on the way.
3. When it fails, nothing of the skill has been removed. Correct the cause on this computer and run the same command again. Do not skip a step, change a version or weaken a check. What needs a password or a system installation is for the person.
4. At the end the script removes this skill. Do not bring it back. Commit only when the person asks.
5. Report in the language of the person, briefly: what was installed (the script prints the versions), which checks passed (in the browser only a short one, `npm run test:browser` runs every scenario), what it changed in Git, and how to start: `npm run dev`. Say that the orders are an example with invented data, to be replaced by the first real screen, and that the rules for the next work are in `AGENTS.md`.
