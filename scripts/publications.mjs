import { readFileSync, renameSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';

const file = new URL('../src/data/papers.json', import.meta.url);
const api = 'http://127.0.0.1:23119/api/users/0/';
const clean = value => (value || '').replace(/\s+/g, ' ').trim();
const normalized = value => value.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const fingerprint = text => createHash('sha256').update(text).digest('hex');

async function list(path, request) {
  const rows = [];
  let total;
  do {
    const url = new URL(path, api);
    url.search = new URLSearchParams({limit: '100', start: String(rows.length), format: 'json'});
    const res = await request(url, {redirect: 'error', signal: AbortSignal.timeout(15000)});
    if (!res.ok) throw Error('Zotero HTTP ' + res.status);
    const page = await res.json();
    if (!Array.isArray(page)) throw Error('Invalid Zotero response');
    const count = res.headers.get('Total-Results');
    if (count !== null) {
      if (total !== undefined && total !== Number(count)) throw Error('Collection changed during sync');
      total = Number(count);
    }
    if (!page.length) break;
    rows.push(...page.map(row => row.data));
    if (total === undefined && page.length < 100) break;
  } while (total === undefined || rows.length < total);
  if (total !== undefined && total !== rows.length) throw Error('Incomplete Zotero response');
  return rows;
}

export async function loadCollection(request = fetch) {
  const collections = await list('collections', request);
  const matches = collections.filter(c => c.name === 'My Publications');
  if (matches.length !== 1 || !/^[A-Z0-9]{8}$/.test(matches[0].key))
    throw Error('Expected one regular Zotero collection named My Publications');
  return list('collections/' + matches[0].key + '/items', request);
}

function author({firstName, lastName, name}) {
  const given = clean(firstName), family = clean(lastName);
  const full = name ? clean(name) : /[一-龠ぁ-ヿ]/u.test(family) ? family + given : clean(given + ' ' + family);
  return ['西村匠生','TakumiNishimura','Nishimura,Takumi'].includes(full.replaceAll(' ', ''))
    ? (full.includes('西村') ? '西村匠生' : 'Takumi Nishimura') : full;
}

function paper(item) {
  const title = clean(item.title);
  const year = item.date?.match(/\b(?:19|20)\d\d\b/)?.[0];
  const authors = (item.creators || []).filter(c => c.creatorType === 'author').map(author);
  const source = clean(item.publicationTitle || item.proceedingsTitle || item.conferenceName);
  const doi = clean(item.DOI).replace(/^(?:https?:\/\/(?:dx\.)?doi\.org\/|doi:\s*)/i, '');
  if (!title || !year || !source || !authors.some(a => ['西村匠生','Takumi Nishimura'].includes(a)) ||
      authors.includes('') || (doi && !/^10\.\d{4,9}\/\S+$/.test(doi)))
    throw Error('Check title, authors, year, venue and DOI for ' + item.key);
  const venue = [source, item.volume && 'Vol.' + clean(item.volume), item.issue && 'No.' + clean(item.issue),
    /^\d+(?:\s*[-–]\s*\d+)?$/.test(clean(item.pages)) && 'pp.' + clean(item.pages),
    item.itemType === 'conferencePaper' && clean(item.place)].filter(Boolean).join(', ');
  return {year, authors, title, venue, doi};
}

export function merge(existing, items) {
  const papers = structuredClone(existing);
  const seen = new Set();
  const messages = [];
  for (const item of items) {
    if (!['journalArticle','conferencePaper'].includes(item.itemType) || item.deleted) continue;
    if (/Experience System of Physical Skills with a Collaborative Avatar Robot/i.test(item.title)) continue;
    const data = paper(item);
    const id = fingerprint(item.key);
    const candidates = papers.filter(p => p.id === id ||
      (data.doi && p.doi.toLowerCase() === data.doi.toLowerCase()) ||
      (p.year === data.year && normalized(p.title) === normalized(data.title)));
    if (candidates.length > 1 || seen.has(candidates[0]))
      throw Error('Duplicate publication: ' + data.title);
    const match = candidates[0];
    const digest = fingerprint(JSON.stringify(data));
    if (!match) {
      const entry = {...data, id, digest};
      papers.push(entry);
      seen.add(entry);
      messages.push('Added: ' + data.title);
      continue;
    }
    seen.add(match);
    if (match.doi && data.doi && match.doi.toLowerCase() !== data.doi.toLowerCase())
      throw Error('DOI conflict: ' + data.title);
    if (match.digest !== digest || match.id !== id) {
      // Retain curated casing and venue wording on first association.
      if (match.digest) {
        if (normalized(match.title) === normalized(data.title)) data.title = match.title;
        Object.assign(match, data, {doi: data.doi || match.doi});
      } else if (!match.doi) match.doi = data.doi;
      Object.assign(match, {id, digest});
      messages.push('Linked or updated: ' + match.title);
    }
  }
  if (!seen.size) throw Error('No eligible papers found');
  for (const p of papers) if (!seen.has(p)) messages.push('Only on site, retained: ' + p.title);
  return {papers: papers.sort((a,b) => b.year.localeCompare(a.year)), messages};
}

async function main() {
  const old = readFileSync(file,'utf8');
  const {papers, messages} = merge(JSON.parse(old), await loadCollection());
  const next = JSON.stringify(papers,null,2) + '\n';
  console.log(messages.join('\n'), papers.length + ' papers');
  if (next === old) return;
  if (process.argv.includes('--write')) {
    const tmp = new URL('papers.json.tmp',file);
    writeFileSync(tmp, next, {flag:'wx'});
    renameSync(tmp,file);
  } else {
    console.log('Run npm run publications:sync to apply these changes.');
    process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(e => {
    console.error(e.cause?.code === 'ECONNREFUSED' ? 'Start Zotero and enable its local API.' : e.message);
    process.exitCode = 2;
  });
}
