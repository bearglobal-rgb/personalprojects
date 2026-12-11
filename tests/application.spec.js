import { test, expect } from '@playwright/test';

test('Black application opens from the homepage and supports direct navigation', async ({ page }) => {
  await page.goto('/');
  await page.locator('#top [data-black-application]').click();
  await expect(page).toHaveURL(/\/apply\/$/);
  await expect(page).toHaveTitle('Apply for Black · Swan Academy');
  await expect(page.getByRole('heading', { name: 'Apply for Black.', exact: true })).toBeVisible();
  await page.reload();
  await expect(page.locator('#black-application-form')).toBeVisible();
  await page.getByRole('link', { name: 'Swan Academy — home' }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.evaluate(() => document.fonts.ready);
  expect(await page.evaluate(() => location.hash)).toBe('');
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
  await expect(page.locator('#top h1')).toBeInViewport();
});

test('application preview has labeled fields, no payment links, and cannot submit answers', async ({ page }) => {
  const errors = [];
  const sent = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', request => {
    if (request.method() !== 'GET' || request.url().includes('preview-test%40') || request.url().includes('preview-test@')) sent.push(request.url());
  });
  await page.goto('/apply/');
  await page.getByLabel('Full name', { exact: true }).fill('Preview Test');
  await page.getByLabel('Email address', { exact: true }).fill('preview-test@example.com');
  await page.getByRole('radio', { name: 'I understand English reasonably well but struggle to hold a conversation.' }).check();
  await page.getByLabel('Why do you want to master English?').fill('Lead meetings in English with confidence.');
  await page.getByLabel('What are your biggest challenges with English right now?').fill('I hesitate when I need to answer quickly.');
  await page.getByRole('combobox').click();
  await page.getByRole('option', { name: '1 to under 2 hours' }).click();
  await page.getByLabel('Why do you want to join Swan Academy Black?').fill('I want direct feedback.');
  await page.getByLabel('I understand that the program fee is $750 USD').check();
  expect(await page.locator('form').evaluate(form => form.checkValidity())).toBe(true);
  expect(await page.locator('form').evaluate(form => new FormData(form).get('dailyTime'))).toBe('1-2-hours');
  await expect(page.getByRole('button', { name: 'Submit application' })).toBeDisabled();
  await expect(page.locator('#application-status')).toContainText('Nothing is submitted');
  await page.getByLabel('Email address', { exact: true }).press('Enter');
  await page.locator('form').dispatchEvent('submit');
  await expect(page).toHaveURL(/\/apply\/$/);
  await expect(page.locator('a[href*="checkout"], iframe')).toHaveCount(0);
  expect(await page.evaluate(() => [localStorage.length, sessionStorage.length])).toEqual([0, 0]);
  expect(sent).toEqual([]);
  expect(errors).toEqual([]);
});

test('application keeps branded styling and usable fields across screen sizes', async ({ page }) => {
  await page.goto('/apply/');
  await page.evaluate(() => document.fonts.ready);
  for (const width of [320, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await expect(page.locator('.brand-monogram').first()).toHaveCSS('background-color', 'rgb(244, 239, 230)');
    await expect(page.locator('h1')).toHaveCSS('color', 'rgb(248, 245, 239)');
    for (const field of await page.locator('.application-field input, .availability-trigger, textarea').all()) {
      await expect(field).toHaveCSS('font-size', '16px');
      const bounds = await field.boundingBox();
      expect(bounds.x).toBeGreaterThanOrEqual(0);
      expect(bounds.x + bounds.width).toBeLessThanOrEqual(width);
      expect(bounds.height).toBeGreaterThanOrEqual(48);
    }
    const layout = await page.locator('.application-panel').evaluate(el => ({
      panel: el.getBoundingClientRect().top,
      intro: document.querySelector('.application-intro').getBoundingClientRect().bottom,
    }));
    if (width < 1024) expect(layout.panel).toBeGreaterThan(layout.intro);
  }
  await page.getByLabel('Full name', { exact: true }).focus();
  await page.keyboard.press('Tab');
  await expect(page.getByLabel('Email address', { exact: true })).toBeFocused();
  await expect(page.getByLabel('Email address', { exact: true })).toHaveCSS('outline-style', 'solid');
});

test('availability supports keyboard selection, dismissal, validation and viewport changes', async ({ page }) => {
  await page.goto('/apply/');
  const combo = page.getByRole('combobox');
  const options = page.getByRole('option');
  const select = page.locator('#daily-time');
  const radio = page.getByRole('radio');
  await expect(radio).toHaveCount(5);
  await expect(page.locator('input:checked')).toHaveCount(0);
  await expect(combo).toHaveText('Select your daily availability');
  await expect(combo).toHaveAttribute('aria-required', 'true');
  expect(await select.evaluate(el => el.reportValidity())).toBe(false);
  await expect(combo).toHaveAttribute('aria-invalid', 'true');
  await combo.focus();
  await combo.press('ArrowDown');
  await expect(options).toHaveText([
    'Less than 1 hour', '1 to under 2 hours', '2 to under 3 hours',
    '3 to under 4 hours', '4 hours or more',
  ]);
  await combo.press('End');
  await combo.press('Enter');
  await expect(select).toHaveValue('4-plus-hours');
  await expect(combo).toBeFocused();
  await combo.press('Home');
  await combo.press('Escape');
  await expect(select).toHaveValue('4-plus-hours');
  await combo.click();
  await expect(page.getByRole('option', { selected: true })).toHaveText('4 hours or more');
  await combo.press('2');
  await combo.press('Tab');
  await expect(select).toHaveValue('2-3-hours');
  await expect(page.getByLabel('Why do you want to join Swan Academy Black?')).toBeFocused();
  await combo.click();
  await page.locator('#join-black').click();
  await expect(combo).toHaveAttribute('aria-expanded', 'false');
  await radio.nth(0).check();
  await radio.nth(1).check();
  await expect(page.locator('input[type=radio]:checked')).toHaveCount(1);
  await page.getByLabel('Full name', { exact: true }).fill('Preview');
  await page.setViewportSize({ width: 390, height: 310 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await combo.click();
  const popup = page.getByRole('listbox');
  await expect(popup).toBeVisible();
  const bounds = await popup.boundingBox();
  expect(bounds.y).toBeGreaterThanOrEqual(0);
  expect(bounds.y + bounds.height).toBeLessThanOrEqual(310);
  await options.first().click();
  await expect(combo).toHaveText('Less than 1 hour');
  await expect(page.getByLabel('Full name', { exact: true })).toHaveValue('Preview');
  await expect(radio.nth(1)).toBeChecked();
  const checkbox = page.getByRole('checkbox');
  await checkbox.check();
  await expect(page.locator('.ack-control path')).toHaveCSS('stroke-dashoffset', '0px');
  await expect(page.locator('.ack-control path')).toHaveCSS('transition-duration', '0s');
  await expect(checkbox).toBeChecked();
});

test('a visible availability field keeps the following question stationary', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: testInfo.project.name === 'mobile' ? 320 : 1440, height: 520 });
  await page.goto('/apply/');
  await page.evaluate(() => document.fonts.ready);
  const combo = page.getByRole('combobox');
  await combo.evaluate(el => {
    el.focus({ preventScroll: true });
    const headerBottom = document.querySelector('.site-header').getBoundingClientRect().bottom;
    window.scrollBy({ top: el.getBoundingClientRect().top - headerBottom - 4, behavior: 'instant' });
  });
  const positions = () => page.locator('[for="join-black"], #join-black').evaluateAll(elements =>
    elements.map(element => element.getBoundingClientRect().top));
  const original = await positions();
  for (const key of ['ArrowDown', 'End', 'Enter', 'Home', 'Enter', 'ArrowDown', 'Escape']) {
    await combo.press(key);
    expect(await positions()).toEqual(original);
  }
  await expect(combo).toHaveText('Less than 1 hour');
});

test('the closing availability menu does not show the question or textarea through its options', async ({ page }) => {
  await page.goto('/apply/');
  await page.evaluate(() => document.fonts.ready);
  const combo = page.getByRole('combobox');
  const field = page.locator('.application-field').filter({ has: page.locator('#join-black') });
  await combo.evaluate(el => el.scrollIntoView({ block: 'start', behavior: 'instant' }));
  const uncovered = await field.screenshot();
  await combo.click();
  const menu = page.getByRole('listbox');
  const popup = await menu.boundingBox();
  const question = await field.boundingBox();
  expect(popup.y).toBeLessThan(question.y);
  expect(popup.y + popup.height).toBeGreaterThan(question.y + question.height);
  await menu.evaluate(async el => {
    await Promise.all(el.getAnimations({ subtree: true }).map(animation => animation.finished));
    el.addEventListener('click', () => {
      // Hold an intermediate paint, including the delayed visibility change.
      for (const animation of el.getAnimations({ subtree: true })) {
        animation.pause();
        animation.currentTime = animation.effect.getComputedTiming().endTime / 2;
      }
    }, { once: true });
  });
  await page.getByRole('option').nth(2).click();
  const midClose = await field.screenshot();
  const withoutFieldInk = await field.screenshot({
    style: '.application-field:has(#join-black) > * { opacity: 0 !important; }',
  });
  expect(midClose.equals(uncovered)).toBe(false);
  expect(midClose.equals(withoutFieldInk)).toBe(true);
  await page.locator('.availability-list').evaluate(el => {
    for (const animation of el.getAnimations({ subtree: true })) animation.finish();
  });
  expect((await field.screenshot()).equals(uncovered)).toBe(true);
});

test('preview remains non-submittable with JavaScript disabled', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  try {
    const page = await context.newPage();
    const posts = [];
    page.on('request', request => { if (request.method() !== 'GET') posts.push(request.url()); });
    await page.goto(`${baseURL}/apply/`);
    await page.getByLabel('Full name', { exact: true }).fill('Preview Test');
    await page.getByLabel('Email address', { exact: true }).fill('preview-test@example.com');
    await page.getByLabel('Email address', { exact: true }).press('Enter');
    await expect(page.getByRole('button', { name: 'Submit application' })).toBeDisabled();
    await expect(page).toHaveURL(/\/apply\/$/);
    expect(posts).toEqual([]);
  } finally { await context.close(); }
});
