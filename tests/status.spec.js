import { test, expect } from '@playwright/test';

test('production application omits the development link and status examples remain directly testable', async ({ page }) => {
  const posts = [];
  page.on('request', request => { if (request.method() !== 'GET') posts.push(request.url()); });
  await page.goto('/apply/');
  await page.getByLabel('Full name', { exact: true }).fill('Preview Visitor');
  await expect(page.getByRole('link', { name: 'Preview the status page' })).toHaveCount(0);
  await page.goto('/status/?preview=received');
  await expect(page).toHaveURL(/\/status\/\?preview=received$/);
  await expect(page.locator('.status-preview')).toContainText('Example states only. No live application is connected.');
  await expect(page.locator('#status-heading')).toHaveText('Application received.');
  await expect(page.locator('body')).not.toContainText('Preview Visitor');
  await page.reload();
  await expect(page.locator('#status-preview-select')).toHaveValue('received');
  await page.getByRole('link', { name: 'Swan Academy — home', exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
  expect(posts).toEqual([]);
});

test('every example displays the right decision and progress without offering real payment', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/status/');
  await expect(page.locator('#status-heading')).toHaveText('Access your application.');
  const select = page.getByLabel('Preview a status');
  const reason = page.getByLabel('Preview a rejection reason');
  const tracker = page.locator('.status-progress');
  const stages = ['Received', 'Review', 'Decision', 'Enrollment'];
  for (const [state, heading, details] of [
    ['received', 'Application received.', ['Current', 'Upcoming', 'Upcoming', 'If accepted']],
    ['under-review', 'Your application is under review.', ['Complete', 'Current', 'Upcoming', 'If accepted']],
    ['approved', "You're invited to Swan Academy Black.", ['Complete', 'Complete', 'Complete', 'Current']],
    ['not-accepted', 'An update on your application.', ['Complete', 'Complete', 'Complete']],
    ['enrolled', 'Welcome to Swan Academy Black.', ['Complete', 'Complete', 'Complete', 'Complete']],
    ['expired', 'This link has expired.', []],
    ['unavailable', "We couldn't load your application.", []],
    ['none', 'Access your application.', []],
  ]) {
    await select.selectOption(state);
    await expect(page.locator('h1')).toHaveText('Application status.');
    await expect(page.locator('#status-heading')).toHaveText(heading);
    await expect(page.locator('.status-bottom')).toHaveText('Need help? Contact us.');
    await expect(page.getByRole('link', { name: 'Contact us.' })).toHaveAttribute('href', '../contact/');
    await expect(tracker).toBeVisible({ visible: details.length > 0 });
    await expect(tracker.locator('.status-stage-label')).toHaveText(stages.slice(0, details.length));
    await expect(tracker.locator('.status-stage-detail')).toHaveText(details);
    const current = details.indexOf('Current');
    await expect(page.locator('[aria-current="step"]')).toHaveCount(current === -1 ? 0 : 1);
    if (current !== -1) await expect(tracker.locator('li').nth(current)).toHaveAttribute('aria-current', 'step');
    await expect(page.locator('.status-checkout')).toBeVisible({ visible: state === 'approved' });
    if (state === 'approved') {
      await expect(page.getByRole('button', { name: 'Complete enrollment' })).toBeDisabled();
      await expect(page.locator('.status-details dd')).toHaveText(['6 months', '$750 USD']);
      await expect(page.locator('#status-payment-note')).toContainText('No payment can be made');
    }
    if (state === 'none' || state === 'expired') {
      await expect(page.getByRole('button', { name: 'Request a new link' })).toBeDisabled();
    }
    if (state === 'unavailable') await expect(page.getByRole('button', { name: 'Try again' })).toBeDisabled();
    await expect(page.getByRole('link', { name: 'Apply for Black' })).toHaveCount(state === 'none' ? 1 : 0);
    await expect(page.locator('.status-decision-note')).toBeVisible({ visible: state === 'not-accepted' });
    await expect(reason).toBeVisible({ visible: state === 'not-accepted' });
    await expect(page.getByRole('button', { name: 'Get the free system' })).toHaveCount(state === 'not-accepted' ? 1 : 0);
  }
  await expect(page.locator('footer, iframe, main form')).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Preview the checkout page' })).toHaveCount(0);
  expect(await page.evaluate(() => [localStorage.length, sessionStorage.length])).toEqual([0, 0]);
  expect(errors).toEqual([]);
});

test('URL claims cannot load a real applicant or unlock checkout', async ({ page }) => {
  for (const query of [
    '?status=approved&email=someone@example.com',
    '?preview=__proto__&status=approved',
    '?preview=unknown&checkout=https://example.com/pay',
    '?preview=%3Cimg%20src=x%20onerror=alert(1)%3E',
  ]) {
    await page.goto(`/status/${query}`);
    await expect(page.locator('#status-heading')).toHaveText('Access your application.');
    await expect(page.locator('.status-checkout')).toBeHidden();
    await expect(page.locator('.status-card img')).toHaveCount(0);
    await expect(page.locator('body')).not.toContainText('someone@example.com');
  }
  await page.getByLabel('Preview a status').selectOption('approved');
  await expect(page).toHaveURL(/\/status\/\?preview=approved$/);
  await expect(page.getByRole('button', { name: 'Complete enrollment' })).toBeDisabled();
  await expect(page.locator('.status-preview')).toContainText('Example states');
});

test('status page remains readable and keyboard accessible at desktop and mobile widths', async ({ page }) => {
  await page.goto('/status/?preview=approved');
  await page.evaluate(() => document.fonts.ready);
  const select = page.getByLabel('Preview a status');
  await select.focus();
  await page.keyboard.press('ArrowDown');
  await expect(select).toBeFocused();
  await expect(select).toHaveCSS('font-size', '16px');
  await expect(select).toHaveCSS('outline-style', 'solid');
  for (const width of [320, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 844 });
    for (const state of ['approved', 'not-accepted', 'under-review', 'unavailable']) {
      await select.selectOption(state);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      const box = await page.locator('.status-card').boundingBox();
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(width);
    }
  }
  await expect(page.locator('.brand-monogram').first()).toHaveCSS('background-color', 'rgb(244, 239, 230)');
  await expect(page.locator('h1')).toHaveCSS('color', 'rgb(248, 245, 239)');
  await expect(page.locator('.status-description')).toHaveCSS('color', 'rgb(178, 171, 160)');
});

test('JavaScript-disabled status page does not claim an approval', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  try {
    const page = await context.newPage();
    await page.goto(`${baseURL}/status/?preview=approved`);
    await expect(page.locator('#status-heading')).toHaveText('Access your application.');
    await expect(page.locator('.status-preview-control:visible')).toHaveCount(0);
    await expect(page.locator('noscript p')).toBeVisible();
    await expect(page.locator('noscript p')).toContainText('No live application status');
    await expect(page.getByRole('button', { name: 'Complete enrollment' })).toHaveCount(0);
  } finally { await context.close(); }
});

test('all five rejection reasons can be previewed and shared without carrying other URL data', async ({ page }) => {
  await page.goto('/status/?preview=not-accepted&reason=unknown&email=private');
  const reason = page.getByLabel('Preview a rejection reason');
  await expect(reason).toHaveValue('availability');
  for (const [value, copy] of [
    ['availability', 'Your current daily availability does not meet the minimum time commitment required for this program.'],
    ['english', 'Your current English level does not yet meet the requirements for participation in Black.'],
    ['alignment', "Based on your responses, we don't believe Black is the right fit for your current goals and needs."],
    ['commitment', 'Your responses did not demonstrate the level of commitment required for this program.'],
    ['seats', 'Due to the limited number of places in this cohort, we were unable to offer you a place.'],
  ]) {
    await reason.selectOption(value);
    await expect(page.locator('#reason-message')).toHaveText(copy);
    expect(new URL(page.url()).search).toBe('?preview=not-accepted&reason=' + value);
  }
  await page.reload();
  await expect(reason).toHaveValue('seats');
  await page.getByLabel('Preview a status').selectOption('received');
  await expect(reason).toBeHidden();
  expect(new URL(page.url()).search).toBe('?preview=received');
});

test('the existing signup dialog stays in preview and restores focus on dismissal', async ({ page }) => {
  await page.goto('/status/?preview=not-accepted');
  const open = page.getByRole('button', { name: 'Get the free system' });
  await open.click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(page.locator('#signup-title')).toBeFocused();
  await expect(dialog.getByRole('button', { name: 'Send me the system' })).toBeDisabled();
  await expect(dialog.getByRole('status')).toContainText('Coming soon.');
  await dialog.getByLabel('Email address').fill('example@example.com');
  await page.keyboard.press('Escape');
  await expect(open).toBeFocused();
  await open.click();
  await expect(dialog.getByLabel('Email address')).toHaveValue('');
  await dialog.getByRole('link', { name: 'Privacy Policy' }).click();
  await expect(page).toHaveURL(/\/privacy\/$/);
  await page.goto('/status/');
  await page.getByRole('link', { name: 'Apply for Black' }).click();
  await expect(page).toHaveURL(/\/apply\/$/);
  await page.goto('/status/?preview=unavailable');
  await page.getByRole('link', { name: 'Contact us.' }).click();
  await expect(page).toHaveURL(/\/contact\/$/);
});
