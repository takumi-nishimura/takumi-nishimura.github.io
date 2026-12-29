# nishi-folio

Static Astro site for https://takumi-nishimura.github.io/.

Use Node.js 26 and run `npm ci`, then `npm run dev`.
Edit the profile in `src/pages/index.astro` and exhibitions in `src/data/publications.md`.
Add an article as `src/posts/<slug>.md` with title, description, date and optional updated (quoted ISO dates). Store assets under `public/blog/<slug>/`.

Build with `npm run build`. Install Chromium using `npx playwright install --with-deps chromium` and run `npm run prerender` to export legacy Markdown endpoints and to check the built pages. Preview with `npm run preview`.
GitHub Actions builds and deploys build on push to main.

## Zotero publications

On the computer running Zotero, enable the local API under Settings → Advanced.
Use the regular personal-library collection named exactly `My Publications`.
The built-in publications feed and group libraries are not used. No API key is required.

1. Run `npm run publications:check` for a read-only comparison (0 unchanged, 1 changes available, 2 failure).
2. Run `npm run publications:sync` to update `src/data/papers.json` locally.
3. Review `git diff -- src/data/papers.json`, build and preview before publishing through a PR.

Only journal articles and conference papers are imported. The ICRA Expo demo stays in the manual section.
The first match by DOI or normalized title and year keeps the existing editorial formatting and fills missing DOIs.
Hashed item IDs and bibliography fingerprints allow subsequent edits to update matched records.
Check source changes before publishing, especially custom venue spelling and page ranges.
Unmatched website entries are reported and retained. Resolve duplicates, conflicts and missing required fields in Zotero.
The script never writes to Zotero, uploads files or publishes. Pages builds use the committed snapshot offline.
