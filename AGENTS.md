# eLibrary update workflow

For completed eLibrary updates requested by the repository owner, run `npm test` (set `CHROMIUM_PATH` if using system Chromium). After the checks pass, commit only the intended project files and push the completed update to `eisaShamsi/eLibrary` on `main`, unless the owner requests otherwise. Keep personal library data, backups, credentials, and unrelated changes out of the repository.

Fetch before pushing, preserve remote work, never force-push, and verify the remote commit. Report any failed checks or blocked push.

For web app updates, publish only the tested contents of `dist/` (including `.nojekyll`) to the root of the existing `gh-pages` branch after pushing main. Preserve branch history and check https://eisashamsi.github.io/eLibrary/ after deployment.
