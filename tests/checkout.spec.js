import { test, expect } from '@playwright/test';

test('approved example links to checkout preview without enabling payment', async ({ page }) => {
  await page.goto('/status/?preview=approved');
  await expect(page.getByRole('button', { name: 'Complete enrollment' })).toBeDisabled();
  await page.getByRole('link', { name: 'Preview the checkout page' }).click();
  await expect(page).toHaveURL(/\/checkout\/$/);
  await expect(page.getByRole('heading', { name: 'Complete your enrollment', exact: true })).toBeVisible();
  await expect(page.getByRole('complementary', { name: 'Checkout preview' })).toContainText('Payment functionality is not yet available. No payment details are collected.');
  await expect(page.getByRole('button', { name: 'Complete payment' })).toBeDisabled();
  await expect(page.locator('input, select, textarea, form, iframe')).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Complete payment' })).toBeDisabled();
  await page.getByRole('link', { name: 'Back to application status' }).click();
  await expect(page).toHaveURL(/\/status\/\?preview=approved$/);
  await expect(page.locator('#status-heading')).toHaveText("You're invited to Swan Academy Black.");
  await page.getByRole('link', { name: 'Preview the checkout page' }).click();
  await page.getByRole('link', { name: 'Swan Academy — home', exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
});

test('checkout ignores URL payment claims and does not send or store payment data', async ({ page }) => {
  const requests = [];
  const errors = [];
  page.on('request', request => requests.push({ url: request.url(), method: request.method() }));
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/checkout/?status=approved&paid=true&price=1&email=someone@example.com&_ptxn=txn_example');
  await expect(page.getByRole('button', { name: 'Complete payment' })).toBeDisabled();
  await expect(page.locator('.checkout-total')).toContainText('$999 USD');
  await expect(page.locator('body')).not.toContainText('someone@example.com');
  await expect(page.locator('.checkout-pay-button')).toHaveAccessibleDescription('Payment functionality is not yet available. No payment details are collected.');
  await expect(page.locator('form, iframe, input, textarea, select, [contenteditable]')).toHaveCount(0);
  await expect(page.locator('body')).not.toContainText(/Paddle|Beta cohort/i);
  await expect(page.locator('body')).not.toContainText('txn_example');
  expect(await page.evaluate(() => [localStorage.length, sessionStorage.length])).toEqual([0, 0]);
  expect(requests.every(request => request.method === 'GET' && new URL(request.url).origin === new URL(page.url()).origin)).toBe(true);
  expect(errors).toEqual([]);
});

test('checkout fits narrow screens and preserves accessible navigation without JavaScript', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  try {
    const page = await context.newPage();
    await page.goto(`${baseURL}/checkout/`);
    for (const width of [320, 390, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      for (const selector of ['.checkout-summary', '.checkout-payment']) {
        const box = await page.locator(selector).boundingBox();
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(width);
      }
      const summary = await page.locator('.checkout-summary').boundingBox();
      const payment = await page.locator('.checkout-payment').boundingBox();
      if (width < 1024) expect(payment.y).toBeGreaterThan(summary.y + summary.height);
      else expect(payment.y).toBe(summary.y);
    }
    await expect(page.getByRole('button', { name: 'Complete payment' })).toBeDisabled();
    await page.keyboard.press('Tab');
    await expect(page.getByRole('link', { name: 'Skip to checkout' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/#checkout-page$/);
    await expect(page.locator('h1')).toHaveCSS('color', 'rgb(248, 245, 239)');
  } finally { await context.close(); }
});

test('checkout shows a single six-month total and static payment placeholders', async ({ page }) => {
  await page.goto('/checkout/');
  await expect(page.locator('.checkout-inclusions li span:last-child')).toHaveText([
    'The complete system and library', '1-on-1 calls', 'Personal feedback',
    'Weekly live walkthroughs', 'The Black Club',
  ]);
  await expect(page.locator('.checkout-order dd')).toHaveText(['6 months', 'One-time payment', '$999 USD']);
  expect((await page.locator('main').innerText()).match(/\$[\d,]+ USD/g)).toEqual(['$999 USD']);
  await expect(page.locator('.checkout-summary-note')).toHaveText('Includes applicable taxes. No recurring charges.');
  await expect(page.locator('.checkout-field-placeholder')).toHaveText(['you@example.com', 'Country or region']);
  await expect(page.locator('.checkout-card-row span')).toHaveText(['MM / YY', 'Security code']);
  await expect(page.locator('.checkout-pay-button')).toHaveCSS('background-color', 'rgb(244, 239, 230)');
  await expect(page.locator('.checkout-fields :focus, footer, main .brand-monogram')).toHaveCount(0);
});

test('checkout links are keyboard accessible and use the existing routes', async ({ page }) => {
  for (const [name, route] of [
    ['Terms of Service', 'terms'], ['Privacy Policy', 'privacy'], ['Contact us.', 'contact'],
  ]) {
    await page.goto('/checkout/');
    const link = page.getByRole('link', { name, exact: true });
    await expect(link).toHaveCSS('color', 'rgb(154, 146, 134)');
    await expect(link).toHaveCSS('text-decoration-line', 'underline');
    await link.focus();
    await expect(link).toHaveCSS('outline-style', 'solid');
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(new RegExp('/' + route + '/$'));
  }
});
