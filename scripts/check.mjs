import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';

const posts = readdirSync('src/posts').filter(f => f.endsWith('.md')).map(f => '/blog/'+f.slice(0,-3)+'/');
const pages = ['/', '/blog/', ...posts, '/404.html'];
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('https://example.test/**', async route => {
    const path = new URL(route.request().url()).pathname;
    const file = 'build'+path+(path.endsWith('/')?'index.html':'');
    if (!existsSync(file)) {
      errors.push(file);
      return route.abort();
    }
    return route.fulfill({path:file});
  });
  for (const colorScheme of ['light','dark']) {
    await page.emulateMedia({colorScheme});
    for (const width of [1280,390,320]) {
      await page.setViewportSize({width,height:844});
      for (const path of pages) {
        await page.goto('https://example.test'+path);
        assert.equal(await page.locator('h1').count(),1);
        assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),path+' overflow '+width);
        assert(await page.evaluate(() => [...document.images].every(i=>i.naturalWidth>0)));
        for (const url of await page.locator('a[href^="/"]').evaluateAll(as=>as.map(a=>a.href))) {
          const {pathname,hash} = new URL(url);
          const file = 'build'+pathname+(pathname.endsWith('/')?'index.html':'');
          assert(existsSync(file),url);
          if (hash) assert(readFileSync(file,'utf8').includes('id="'+hash.slice(1)+'"'),url);
        }
        assert.equal(await page.locator('link[rel="icon"][type="image/svg+xml"]').getAttribute('href'), '/favicon.svg');
        if (path==='/') {
          const papers = JSON.parse(readFileSync('src/data/papers.json', 'utf8'));
          assert.equal(await page.locator('#publication h3 + ul li').count(), papers.length);
          assert.doesNotMatch(await page.locator('#publication').innerText(), /, [1-3][A-Z][0-9]-[A-Z0-9-]+,/);
        }
        if (width<600) await page.locator('nav button').click();
        const colors = await page.evaluate(() => {
          const style = el => getComputedStyle(el);
          return {
            background: style(document.body).backgroundColor,
            header: style(document.querySelector('header')).backgroundColor,
            menu: style(document.querySelector('#links')).backgroundColor,
            gradient: document.querySelector('.photo') && style(document.querySelector('.photo')).backgroundImage.split('url(')[0],
            text: style(document.body).color
          };
        });
        const dark = colorScheme === 'dark';
        assert.equal(colors.background, dark ? 'rgb(23, 24, 25)' : 'rgb(255, 255, 255)');
        assert.equal(colors.text, dark ? 'rgb(238, 238, 238)' : 'rgb(20, 20, 20)');
        assert.equal(colors.header, colors.background);
        if (width < 600) assert.equal(colors.menu, colors.background);
        if (path === '/') assert(colors.gradient.includes(colors.background));
        await page.locator('nav a[href="/#publication"]').click();
        await page.waitForURL('https://example.test/#publication');
      }
      console.log(colorScheme,width, pages.length, 'pages OK');
    }
  }
  assert.deepEqual(errors,[]);
} finally {
  await browser.close();
}
