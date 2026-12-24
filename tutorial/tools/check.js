// Opens every page on a laptop and on a phone. Every starter has to fail, every solution has to pass, and nothing
// may end up in the console. Run it with `node tools/check.js`. It needs Playwright (see README.md).

let chromium;
try { ({ chromium } = require('playwright')); } catch {
  console.log('This check needs Playwright: npm i playwright && npx playwright install chromium');
  process.exit(1);
}
const { pathToFileURL } = require('url');
const site = pathToFileURL(require('path').join(__dirname, '..', 'index.html')).href;
const SIZES = {
  laptop: { viewport: { width: 1280, height: 760 } },
  phone: { viewport: { width: 380, height: 780 }, hasTouch: true, isMobile: true },
};

async function openPage(browser, size, id, problem) {
  const context = await browser.newContext({ ...SIZES[size], reducedMotion: 'reduce' }); // calm: no waiting for animations
  await context.route(/^https?:/, (route) => route.abort()); // the fonts
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  page.on('pageerror', (e) => problem(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('ERR_FAILED')) problem(m.text()); });
  await page.goto(`${site}#${id}`);
  await page.waitForTimeout(700);
  if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)) problem('the page is wider than the screen');
  return page;
}

// Puts code in the editor, or keeps what is there, presses Run and waits for the verdict.
async function verdict(page, code) {
  await page.evaluate((text) => {
    const area = document.querySelector('#code');
    if (text) { area.value = text; area.dispatchEvent(new Event('input')); }
    document.querySelector('.work').dataset.mood = 'waiting';
    document.querySelector('#run').click();
  }, code);
  const mood = await page.waitForFunction(() => ['wrong', 'play'].find((m) => m === document.querySelector('.work').dataset.mood));
  return { mood: await mood.jsonValue(), says: await page.textContent('#result') };
}

async function checkChapter(page, chapter, problem) {
  if ((await verdict(page)).mood === 'play') problem('the starter code passes');
  const { mood, says } = await verdict(page, chapter.solution);
  if (mood !== 'play') problem(`the solution fails: ${says}`);
  // Look at every drawing in the lesson.
  for (const figure of await page.$$('article figure')) { await figure.scrollIntoViewIfNeeded(); await page.waitForTimeout(120); }
}

(async () => {
  const browser = await chromium.launch();
  const first = await openPage(browser, 'laptop', 'start', () => {});
  const chapters = await first.evaluate(() => CHAPTERS.map(({ id, solution }) => ({ id, solution })));
  const pages = [{ id: 'start' }, ...chapters, { id: 'finish' }];
  const jobs = Object.keys(SIZES).flatMap((size) => pages.map((chapter) => ({ size, chapter })));
  const work = async () => {
    for (let job = jobs.shift(); job; job = jobs.shift()) {
      const { size, chapter } = job, problems = new Set();
      const problem = (what) => problems.add(what);
      try {
        const page = await openPage(browser, size, chapter.id, problem);
        if (chapter.solution) await checkChapter(page, chapter, problem);
        await page.context().close();
      } catch (e) { problem(e.message.split('\n')[0]); }
      console.log(`${problems.size ? 'FAIL' : 'ok  '} ${size.padEnd(6)} ${chapter.id}`);
      for (const what of problems) console.log(`       ${what}`);
      if (problems.size) process.exitCode = 1;
    }
  };
  await Promise.all([work(), work(), work()]);
  await browser.close();
  console.log(process.exitCode ? 'Something is wrong.' : 'All good.');
})();
