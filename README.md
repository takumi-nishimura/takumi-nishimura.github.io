# nishi-folio

Static Astro site for https://takumi-nishimura.github.io/.

Use Node.js 26 and run `npm ci`, then `npm run dev`.
Edit the profile in `src/pages/index.astro` and bibliography in `src/data/publications.md`.
Add an article as `src/posts/<slug>.md` with title, description, date and optional updated (quoted ISO dates). Store assets under `public/blog/<slug>/`.

Build with `npm run build`. Install Chromium using `npx playwright install --with-deps chromium` and run `npm run prerender` to export legacy Markdown endpoints and to check the built pages. Preview with `npm run preview`.
GitHub Actions builds and deploys build on push to main.
