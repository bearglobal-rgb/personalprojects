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
  for (const id of ['content', 'current-website', 'black']) {
    await page.locator('#' + id + ' h2').evaluate(h => {
      h.scrollIntoView({ block: 'start' });
      scrollBy(0, 50);
    });
    await expect(active).toHaveAttribute('href', '#' + id);
    const line = await nav.locator('.legal-indicator').boundingBox();
    expect(Math.abs(line.y - (await active.boundingBox()).y)).toBeLessThan(1);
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

test('desktop anchors align the numbered heading, marker and row in both directions', async ({ page }) => {
  await page.goto('/terms/');
  await page.evaluate(() => document.fonts.ready);
  for (const [width, height] of [[1440, 900], [1280, 520], [1920, 1080], [2560, 1440]]) {
    await page.setViewportSize({ width, height });
    const samples = await page.evaluate(async () => {
      const frame = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      await frame();
      const nav = document.querySelector('.legal-nav');
      const bar = nav.querySelector('.legal-indicator');
      const rows = [...nav.querySelectorAll('a')];
      const headings = [...document.querySelectorAll('article h2')];
      const center = element => {
        const r = element.getBoundingClientRect();
        return r.top + r.height / 2;
      };
      const points = [];
      const indices = rows.map((_, i) => i);
      for (const i of [...indices, ...indices.reverse()]) {
        const heading = headings[i];
        heading.parentElement.scrollIntoView({ behavior: 'instant', block: 'start' });
        await frame();
        const number = document.createRange();
        number.setStart(heading.firstChild, 0);
        number.setEnd(heading.firstChild, 1);
        const gap = center(number) - center(rows[i]);
        points.push({
          i, scroll: scrollY, active: rows.indexOf(nav.querySelector('[aria-current]')),
          offset: center(bar) - center(rows[i]), gap,
          remaining: document.documentElement.scrollHeight - innerHeight - scrollY,
          heightChange: bar.getBoundingClientRect().height - rows[i].getBoundingClientRect().height,
        });
      }
      return points;
    });
    for (const [k, point] of samples.entries()) {
      expect(point.active).toBe(point.i);
      expect(Math.abs(point.offset)).toBeLessThan(1);
      expect(point.heightChange).toBeCloseTo(0, 3);
      expect(point).toEqual(samples[samples.length - k - 1]);
      // At the top the heading already precedes its row. At the other
      // extreme, only a heading beyond all remaining travel can miss.
      if (point.i === 0) expect(point.scroll).toBe(0);
      else if (point.gap > point.remaining + 1) {
        expect(point.i).toBeGreaterThanOrEqual(7);
      } else expect(Math.abs(point.gap)).toBeLessThan(1.5);
    }
    for (let i = 1; i < ids.length; i++) expect(samples[i].scroll).toBeGreaterThan(samples[i-1].scroll);
  }
});

test('desktop clicks and history use the scroll curve and release immediately to manual input', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1080 });
  await page.goto('/terms/');
  await page.evaluate(() => document.fonts.ready);
  const nav = page.locator('.legal-nav');
  const bar = nav.locator('.legal-indicator');
  await expect(bar).toHaveCount(1);
  await expect(bar).toHaveCSS('width', '1px');
  await expect(bar).toHaveCSS('transition-duration', '0s');
  const landed = async id => {
    const link = nav.locator('a[href="#' + id + '"]');
    await expect(link).toHaveAttribute('aria-current', 'location');
    await expect.poll(async () => {
      const line = await bar.boundingBox();
      const item = await link.boundingBox();
      return Math.max(Math.abs(line.y - item.y), Math.abs(line.height - item.height));
    }).toBeLessThan(0.25);
  };
  for (const id of ['content', 'payments', 'black', 'payments']) {
    await nav.locator('a[href="#' + id + '"]').click();
    await landed(id);
  }
  await page.goBack();
  await landed('black');
  await page.goForward();
  await landed('payments');
  await page.mouse.move(950, 600);
  await page.mouse.wheel(0, -30);
  await expect(nav.locator('[aria-current]')).toHaveAttribute('href', '#black');
  await expect(page).toHaveURL(/#payments$/);
  await page.mouse.wheel(0, 60);
  await expect(nav.locator('[aria-current]')).toHaveAttribute('href', '#payments');
});

test('marker motion is monotonic, reversible and continuous across a wrapped row', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/terms/');
  await page.evaluate(() => document.fonts.ready);
  const samples = await page.evaluate(async () => {
    const nav = document.querySelector('.legal-nav');
    const marker = nav.querySelector('.legal-indicator');
    const jump = async id => {
      document.getElementById(id).scrollIntoView({ behavior: 'instant' });
      await new Promise(resolve => requestAnimationFrame(resolve));
      return scrollY;
    };
    const start = await jump('black');
    const end = await jump('payments');
    const after = await jump('responsible-use');
    const positions = [start, start + 1, start + 2, start + 3, start + 4, (start + end) >> 1,
      end - 2, end - 1, end, end + 1, end + 2, (end + after) >> 1, after];
    const frames = [];
    for (const y of [...positions, ...positions.slice(0, -1).reverse()]) {
      await new Promise(resolve => {
        window.addEventListener('scroll', () => requestAnimationFrame(resolve), { once: true });
        scrollTo({ top: y, behavior: 'instant' });
      });
      const bar = marker.getBoundingClientRect();
      frames.push({ center: bar.top + bar.height / 2, height: bar.height,
        label: nav.querySelector('[aria-current]').hash });
    }
    return frames;
  });
  const forward = samples.slice(0, 13);
  expect(samples).toEqual([...samples].reverse());
  for (let i = 1; i < forward.length; i++) {
    expect(forward[i].center).toBeGreaterThan(forward[i-1].center);
    expect(forward[i].label).toBe(i < 8 ? '#black' : i < 12 ? '#payments' : '#responsible-use');
  }
  expect(forward[8].height).toBeGreaterThan(forward[0].height);
  expect(forward[8].height).toBeCloseTo(forward[7].height, 1);
  expect(forward[8].height).toBeCloseTo(forward[9].height, 1);
  const incoming = forward[8].center - forward[7].center;
  const outgoing = forward[9].center - forward[8].center;
  expect(incoming).toBeCloseTo(outgoing, 2);
});
