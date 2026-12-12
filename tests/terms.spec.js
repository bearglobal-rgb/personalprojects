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
    await page.locator('#' + id + ' h2').evaluate(h => scrollBy(0, h.getBoundingClientRect().top - 136));
    await expect(active).toHaveAttribute('href', '#' + id);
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
