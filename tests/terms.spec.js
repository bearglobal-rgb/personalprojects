import { test, expect } from '@playwright/test';

const ids = ['about', 'current-website', 'free-system', 'black', 'payments', 'responsible-use', 'content', 'links', 'updates'];

test('Terms of Service matches the legal layout, anchor IDs and navigation', async ({ page }) => {
  await page.goto('/terms/');
  await expect(page).toHaveTitle('Terms of Service · Swan Academy');
  await expect(page.locator('time')).toHaveText('December 12, 2026');
  await expect(page.locator('article section')).toHaveCount(ids.length);
  await expect(page.locator('#black li')).toHaveCount(5);
  await expect(page.locator('#updates a')).toHaveText(['Contact', 'Privacy Policy', 'Consent Preferences']);
  expect(await page.locator('#updates a').evaluateAll(nodes => nodes.map(a => a.pathname)))
    .toEqual(['/contact/', '/privacy/', '/consent-preferences/']);
  await expect(page.locator('.legal-nav a')).toHaveCount(ids.length);
  const toggle = page.locator('.legal-nav button');
  if (await toggle.isVisible()) {
    await expect(page.locator('.legal-nav').getByRole('link')).toHaveCount(0);
    await toggle.click();
  }
  for (const [index, id] of ids.entries()) {
    const label = page.locator('.legal-nav a').nth(index);
    await expect(label).toHaveAttribute('href', '#' + id);
    const heading = await page.locator('#' + id + ' h2').innerText();
    expect(heading.startsWith((index + 1) + '. ')).toBe(true);
    await expect(label).toHaveAccessibleName(heading.split('. ')[1]);
  }
  if (await toggle.isVisible()) await toggle.click();
  await page.evaluate(() => document.fonts.ready);
  for (const width of [320, 390, 639, 640, 768, 820, 1023, 1024, 1440, 1920]) {
    await page.setViewportSize({ width, height: 850 });
    const desktop = width >= 1024;
    const box = selector => page.locator(selector).boundingBox();
    const heading = await box('.legal-intro h1');
    const eyebrow = await box('.legal-intro .legal-eyebrow');
    const header = await box('.site-header');
    expect(eyebrow.y - header.height).toBe(desktop ? 56 : 32);
    expect(heading.y - eyebrow.y - eyebrow.height).toBe(16);
    const preview = await box('.legal-preview');
    const nav = await box('.legal-nav');
    const article = await box('article');
    const footer = await box('footer');
    expect(preview.x + preview.width / 2).toBeCloseTo(width / 2, 1);
    expect(footer.x).toBe(preview.x);
    expect(footer.width).toBe(preview.width);
    expect(nav.x).toBe(preview.x);
    expect(article.x + article.width).toBe(preview.x + preview.width);
    expect(article.width).toBeLessThanOrEqual(700);
    if (desktop) {
      expect(nav.width).toBe(220);
      expect(article.x - nav.x - nav.width).toBe(64);
      if (width >= 1440) expect(preview.width).toBe(984);
    } else {
      expect(nav.width).toBe(preview.width);
      await expect(page.locator('.legal-nav button')).toHaveAttribute('aria-expanded', 'false');
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
});

test('desktop section tracking follows scrolling, including the end and short windows', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1280, height: 520 });
  await page.goto('/terms/');
  await page.evaluate(() => document.fonts.ready);
  const nav = page.locator('.legal-nav');
  const active = nav.locator('[aria-current=location]');
  await expect(nav).toHaveCSS('position', 'sticky');
  await expect(page.locator('.legal-top')).toBeHidden();
  await expect(active).toHaveAttribute('href', '#about');
  await nav.locator('a[href="#payments"]').click();
  await expect(active).toHaveAttribute('href', '#payments');
  expect((await nav.boundingBox()).y).toBeGreaterThanOrEqual(128);
  // In a short window, heading 8 has already crossed the marker by
  // the time heading 7 is at 136px. Check both sides of that boundary.
  for (const [id, top, expected] of [
    ['content', 220, 'content'], ['content', 136, 'links'],
    ['current-website', 136, 'current-website'], ['black', 136, 'black'],
  ]) {
    await page.locator('#' + id + ' h2').evaluate((h, y) => scrollBy(0, h.getBoundingClientRect().top - y), top);
    await expect(active).toHaveAttribute('href', '#' + expected);
  }
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
  await expect(active).toHaveAttribute('href', '#updates');
  await expect(active).toBeInViewport();
  await page.setViewportSize({ width: 1440, height: 1080 });
  for (const id of ['links', 'updates']) {
    await nav.locator('a[href="#' + id + '"]').click();
    await expect(active).toHaveAttribute('href', '#' + id);
    expect((await page.locator('#' + id + ' h2').boundingBox()).y).toBeGreaterThanOrEqual(128);
  }
});

test('compact navigation collapses before jumping and supports keyboard and history', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/terms/#free-system');
  const nav = page.locator('.legal-nav');
  const toggle = nav.getByRole('button', { name: 'On this page' });
  const top = page.locator('.legal-top');
  const y = id => page.locator('#' + id + ' h2').evaluate(h => h.getBoundingClientRect().top);
  await expect.poll(() => y('free-system')).toBeCloseTo(144, 0);
  await expect(nav).toHaveCSS('position', 'static');
  await top.click();
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
  await toggle.press('Space');
  await expect(nav.getByRole('link')).toHaveCount(9);
  await toggle.press('Tab');
  await expect(nav.getByRole('link').first()).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(toggle).toBeFocused();
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await toggle.press('Enter');
  await nav.locator('a[href="#payments"]').press('Enter');
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect.poll(() => y('payments')).toBeCloseTo(144, 0);
  await page.goBack();
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
  await page.goForward();
  await expect.poll(() => y('payments')).toBeCloseTo(144, 0);
});

test('desktop labels follow the rendered indicator center across headings in both directions', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto('/terms/');
  await page.evaluate(() => document.fonts.ready);
  const results = await page.evaluate(async () => {
    const marker = document.querySelector('.legal-indicator');
    const rows = [...document.querySelectorAll('.legal-nav a')];
    const heights = rows.map(row => row.getBoundingClientRect().height);
    const digits = [...document.querySelectorAll('article h2')].map(heading => {
      const range = document.createRange();
      range.selectNodeContents(heading);
      range.setEnd(heading.firstChild, 1);
      return range;
    });
    const center = element => {
      const rect = element.getBoundingClientRect();
      return rect.y + rect.height / 2;
    };
    const max = document.documentElement.scrollHeight - innerHeight;
    const samples = [];
    async function sample(y) {
      scrollTo({ top: y, behavior: 'instant' });
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const passed = digits.filter(digit => center(digit) <= center(marker)).length;
      const active = rows.findIndex(row => row.hasAttribute('aria-current')) + 1;
      const resized = rows.some((row, i) => row.getBoundingClientRect().height !== heights[i]);
      samples.push({ active, expected: scrollY === max ? rows.length : Math.max(1, passed), resized });
      return center(digits[2]) - center(marker);
    }
    // Find number 3's crossing with the moving line, then reverse by one pixel.
    let low = 0, high = max;
    while (high - low > 1) {
      const y = Math.floor((low + high) / 2);
      if (await sample(y) > 0) low = y;
      else high = y;
    }
    for (const y of [low, high, low, high]) await sample(y);
    const boundary = samples.slice(-4).map(s => s.active);
    for (const y of [max, 0, max - 1, 0]) await sample(y);
    return { boundary, samples };
  });
  expect(results.boundary).toEqual([2, 3, 2, 3]);
  for (const sample of results.samples) {
    expect(sample.active).toBe(sample.expected);
    expect(sample.resized).toBe(false);
  }
});

test('desktop jumps glide directly to the selected item without highlighting intervening links', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1080 });
  await page.goto('/terms/');
  await page.evaluate(() => document.fonts.ready);
  const nav = page.locator('.legal-nav');
  const indicator = nav.locator('.legal-indicator');
  await expect(indicator).toHaveCount(1);
  await expect(indicator).toHaveCSS('width', '1px');
  await expect(indicator).toHaveCSS('transition-duration', '0s');
  await nav.evaluate(el => {
    window.changes = [];
    const observer = new MutationObserver(records => {
      for (const record of records) {
        if (!record.oldValue) window.changes.push(record.target.hash);
      }
    });
    observer.observe(el, { attributeFilter: ['aria-current'], attributeOldValue: true, subtree: true });
  });
  const jumps = ['content', 'payments', 'black', 'payments'];
  for (const id of jumps) {
    const link = nav.locator('a[href="#' + id + '"]');
    await link.click();
    await expect.poll(async () => Math.round((await page.locator('#' + id + ' h2').boundingBox()).y)).toBe(604);
    await expect(link).toHaveAttribute('aria-current', 'location');
    await expect.poll(async () => {
      const line = await indicator.boundingBox();
      const item = await link.boundingBox();
      // Native fragment offsets round to a device pixel. The interpolated
      // geometry keeps the resulting subpixel position and height.
      return Math.max(Math.abs(line.y - item.y), Math.abs(line.height - item.height));
    }).toBeLessThan(0.25);
  }
  expect(await page.evaluate(() => window.changes)).toEqual(jumps.map(id => '#' + id));
  await page.mouse.move(950, 600);
  await page.mouse.wheel(0, -30);
  await expect(nav.locator('[aria-current]')).toHaveAttribute('href', '#black');
  await expect(page).toHaveURL(/#payments$/);
  await page.mouse.wheel(0, 300);
  await expect(nav.locator('[aria-current]')).toHaveAttribute('href', '#payments');
});

test('the marker keeps interpolating through label changes on individual scroll frames', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/terms/');
  await page.evaluate(() => document.fonts.ready);
  const samples = await page.evaluate(async () => {
    const nav = document.querySelector('.legal-nav');
    const marker = nav.querySelector('.legal-indicator');
    const heading = document.querySelector('#black-heading');
    const next = document.querySelector('#payments-heading');
    const a = nav.querySelector('[href="#black"]');
    const b = nav.querySelector('[href="#payments"]');
    const mid = (innerHeight + parseFloat(getComputedStyle(document.body, '::before').height)) / 2;
    const start = Math.round(heading.getBoundingClientRect().top + scrollY - mid);
    const frames = [];
    for (const offset of [20, 21, 22, 23, 24, 25, 140, 300, 470, 300, 140, 25, 24, 23, 22, 21, 20]) {
      // Sample after the page's scroll handler schedules its frame.
      await new Promise(resolve => {
        window.addEventListener('scroll', () => requestAnimationFrame(resolve), { once: true });
        scrollTo({ top: start + offset, behavior: 'instant' });
      });
      const from = a.getBoundingClientRect();
      const to = b.getBoundingClientRect();
      const bar = marker.getBoundingClientRect();
      const y = heading.getBoundingClientRect().top;
      const t = (mid - y) / (next.getBoundingClientRect().top - y);
      frames.push({
        label: nav.querySelector('[aria-current]').hash,
        top: bar.top,
        expected: from.top + t * (to.top - from.top),
        height: bar.height,
        expectedHeight: from.height + t * (to.height - from.height),
      });
    }
    return frames;
  });
  for (const sample of samples) {
    expect(['#free-system', '#black']).toContain(sample.label);
    expect(sample.top).toBeCloseTo(sample.expected, 1);
    expect(sample.height).toBeCloseTo(sample.expectedHeight, 1);
  }
  expect(new Set(samples.map(s => s.label))).toEqual(new Set(['#free-system', '#black']));
  expect(new Set(samples.slice(0, 6).map(s => s.top)).size).toBe(6);
  expect(samples.at(-1)).toEqual(samples[0]);
});
