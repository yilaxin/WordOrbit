const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

(async () => {
  const browser = await chromium.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: true
  });
  try {
    const page = await browser.newPage({ viewport: { width: 1360, height: 1000 }, reducedMotion: 'reduce' });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(pathToFileURL(path.resolve(__dirname, '../src/VocabDesk/Website/index.html')).href + '?desktop=1');
    const today = await page.evaluate(async () => {
      const today = CometsCore.localDate();
      // Today is empty. Include the seventh and thirtieth days and records just outside each.
      const days = [1, 6, 7, 29, 30, ...Array(62).fill(20)];
      await CometsStore.commit({ puts: days.map((day, i) => CometsCore.clean({
        id: 'range-' + i, date: CometsCore.shiftDate(today, -day), time: '09:00',
        title: 'Synthetic memory ' + i, context: 'Synthetic scene',
        english: 'Synthetic hidden answer ' + i
      })) });
      return today;
    });
    await page.locator('[data-view=comets]').first().click();
    await page.waitForFunction(() => WordOrbitComets.snapshot().scene);
    assert.equal(await page.locator('#cometsRange').inputValue(), 'week');
    assert.equal(await page.evaluate(() => WordOrbitComets.snapshot().total), 2);
    assert.equal(await page.locator('.comets-empty').count(), 0);
    assert.equal(await page.evaluate(() => WordOrbitComets.snapshot().scene.scheduled), false);
    assert.equal(await page.evaluate(async () => {
      const { start, end } = WordOrbitComets.snapshot().dates;
      return (await CometsStore.range(start, end)).some(item => 'english' in item || 'context' in item);
    }), false);

    const view = page.locator('#cometsRange');
    await view.selectOption('month');
    await page.waitForFunction(() => WordOrbitComets.snapshot().total === 66);
    const count = page.locator('#cometsDayCount');
    assert.ok((await count.innerText()).includes(today));
    const start = await page.evaluate(day => CometsCore.shiftDate(day, -29), today);
    assert.ok((await count.innerText()).includes(start));
    await page.screenshot({path: '.build/comet26-month.png'});
    const scene = () => page.evaluate(() => WordOrbitComets.snapshot().scene);
    const initial = await scene();
    assert.equal(initial.count, 8);
    const existing = initial.objects.map(item => item.id);
    const play = page.locator('[data-cf-action=play]');
    await page.locator('.cf-space').scrollIntoViewIfNeeded();
    await play.click();
    await page.waitForFunction(() => WordOrbitComets.snapshot().scene.objects.some(item => item.age > 18 && item.opacity < 1), null, { timeout: 15000 });
    await page.waitForFunction(ids => WordOrbitComets.snapshot().scene.objects.some(item => !ids.includes(item.id)), existing, { timeout: 15000 });
    assert.ok((await scene()).count <= 8);
    await play.click();
    const paused = await scene();
    await page.waitForTimeout(300);
    assert.deepEqual((await scene()).objects.map(item => [item.id,item.age]), paused.objects.map(item => [item.id,item.age]));
    assert.equal((await scene()).scheduled, false);

    await page.locator('[data-cf-action=list]').click();
    assert.equal(await page.locator('[data-cf-select]').count(), 60);
    await page.locator('[data-cf-action=list-next]').click();
    assert.equal(await page.locator('[data-cf-select]').count(), 6);
    await page.locator('[data-cf-select="range-3"]').click();
    await page.locator('.cf-recall').waitFor();
    assert.equal((await scene()).selected, 'range-3');
    assert.equal(await page.locator('.cf-english').count(), 0);
    await page.locator('[data-cf-action=reveal]').click();
    assert.equal(await page.locator('.cf-english').innerText(), 'Synthetic hidden answer 3');
    await page.locator('[data-cf-action=close]').click();
    assert.equal((await scene()).playing, false, 'Closing a recall card preserves manual pause');
    assert.equal(await page.locator('.cf-english').count(), 0);

    await page.locator('[data-comets-action=previous]').click();
    await page.waitForFunction(() => WordOrbitComets.snapshot().total === 1);
    assert.equal(await page.locator('#cometsDate').inputValue(), await page.evaluate(day => CometsCore.shiftDate(day,-30), today));
    await view.selectOption('day');
    await page.waitForFunction(() => WordOrbitComets.snapshot().scene && WordOrbitComets.snapshot().range === 'day');
    assert.equal(await page.evaluate(() => WordOrbitComets.snapshot().total), 1);
    await page.locator('[data-comets-action=today]').click();
    await page.waitForFunction(() => document.querySelector('.comets-empty'));
    assert.equal(await page.evaluate(() => WordOrbitComets.snapshot().total), 0);
    assert.equal(await page.evaluate(() => CometsStore.count()), 67, 'Flight and browsing never remove records');
    assert.deepEqual(errors, []);
    console.log('Passed: rolling periods, staggered flight, fade, arrival, pause, date list pagination and on-demand recall');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exit(1); });
