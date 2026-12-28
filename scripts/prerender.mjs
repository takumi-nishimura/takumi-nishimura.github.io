// Preserve the existing Pages artifact and Markdown URLs for older clients.
import { cpSync, readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const home = readFileSync('build/index.html', 'utf8');
const { index, bodies } = JSON.parse(home.match(/window\.__PRERENDER__=(.*?)<\/script>/s)[1]);
const files = new Map([['index.json', JSON.stringify(index, null, 2) + '\n']]);
for (const { slug } of index) {
  assert.match(slug, /^[a-z0-9-]+$/);
  assert(bodies[slug]?.trim());
  files.set(slug + '.md', bodies[slug]);
}
for (const [name, content] of files) {
  writeFileSync('build/posts/' + name, content);
  cpSync('build/posts/' + name, 'public/posts/' + name);
}
