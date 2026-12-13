import { test, expect, devices } from '@playwright/test';
import { readFileSync } from 'node:fs';

const original = readFileSync(new URL('../reference/original.html', import.meta.url), 'utf8');
const offerCopyChanges = JSON.parse(readFileSync(new URL('../reference/free-system-copy-changes.json', import.meta.url), 'utf8'));

test.beforeEach(async ({ page }) => {
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => document.fonts.ready);
});

test('preserves the original content apart from approved copy and section-label revisions', async ({ page }) => {
  const result = await page.evaluate((html) => {
    const original = new DOMParser().parseFromString(html, 'text/html');
    original.querySelector('#founder p').textContent = 'The founder';
    original.querySelector('#inside').remove();
    original.querySelector('#top + div').remove();
    original.querySelector('#top').after(original.querySelector('#founder'));
    original.querySelector('details').closest('section').remove();
    original.querySelector('#offers').remove();
    original.querySelector('#founder + section').remove();
    const rebuilt = document.querySelector('main').cloneNode(true);
    rebuilt.querySelector('#faq').remove();
    rebuilt.querySelector('#offers').remove();
    rebuilt.querySelector('#failure').remove();
    rebuilt.querySelector('#inside').remove();
    rebuilt.querySelector('.system-intro').remove();
    original.querySelector('#method ol + p').remove();
    original.querySelector('#method li:nth-child(4) .step-card .ml-auto').remove();
    for (const root of [original, rebuilt]) {
      root.querySelector('#founder article').parentElement.remove();
      root.querySelectorAll('#method .step-card > p').forEach(copy => copy.remove());
    }
    const normalize = (text) => text.replace(/\s+/g, ' ').trim();
    return { expected: normalize(original.body.textContent), actual: normalize(rebuilt.textContent) };
  }, offerCopyChanges.reduce((html, [before, after]) => html.replaceAll(before, after), original));
  expect(result.actual).toBe(result.expected);
  expect(await page.locator('main > div > section').evaluateAll(sections => sections.map(section => section.id))).toEqual([
    'top', 'failure', 'founder', 'method', 'inside', 'offers', 'faq', 'final-cta',
  ]);
});

test('compares the two approaches by topic in the failure section', async ({ page }) => {
  const section = page.locator('#failure');
  await expect(section.getByRole('heading', { level: 2 })).toHaveAccessibleName('You were taught English. Not how to use it.');
  const cards = section.locator('article');
  await expect(cards.locator('h3')).toHaveText(['Traditional approach', 'Swan Academy']);
  for (const card of await cards.all()) {
    await expect(card.locator('li strong')).toHaveText(['Instruction', 'Environment', 'Curriculum', 'Practice']);
  }
  await expect(cards.last().locator('li p').nth(2)).toHaveText('Learn through content you genuinely enjoy or value.');
  await expect(page.locator('#protocol-03 article p')).toHaveText(
    'Fill commutes, cooking, cleaning, and other everyday activities with English-language YouTube content you enjoy or value.'
  );
  const topics = await cards.evaluateAll(elements => elements.map(card =>
    [...card.querySelectorAll('li strong')].map(title => title.getBoundingClientRect().top)
  ));
  if (page.viewportSize().width >= 768) {
    expect(topics[0]).toEqual(topics[1]);
  } else {
    expect(topics[1][0]).toBeGreaterThan(topics[0][3]);
  }
});

test('presents the two paths and their approved benefits', async ({ page }) => {
  const offers = page.locator('#offers');
  await expect(offers.locator('h2')).toHaveText('Two paths. One goal.');
  await expect(offers.locator('h2 + p')).toHaveText('Learn on your own with the free 10-Step System, or work directly with Jota alongside a group of dedicated learners.');
  const cards = offers.locator('article');
  await expect(cards.locator('h3')).toHaveText(['The 10-Step System', 'Swan Academy Black']);
  await expect(cards.locator('h3 + p')).toHaveText([
    'My English mastery system, organized into ten practical steps. Get it free by email and follow it at your own pace.',
    'Master English with direct guidance, personal feedback, and a private club of 20 dedicated learners.',
  ]);
  await expect(cards.first().locator('li strong')).toHaveText(['The complete system', 'Step-by-step instructions', 'Yours to keep']);
  await expect(cards.last().locator('li strong')).toHaveText(['The complete system and library', '1-on-1 calls', 'Personal feedback', 'Weekly live walkthroughs', 'The Black Club']);
  await expect(cards.locator('li p')).toHaveText([
    'Ten steps across five phases.',
    'Know what to practice, how to practice, and when to move on.',
    'Revisit the system whenever you need it.',
    'All your steps, guides, and resources in one place.',
    'Discuss your progress, challenges, and questions privately with Jota.',
    'Receive individual corrections and understand how to improve your English.',
    'Work through the exercises with Jota and ask questions.',
    'Practice with dedicated peers through voice calls, video, and chat.',
  ]);
  await expect(cards.locator('h3').locator('..').locator('p:first-child')).toHaveText(['Free · Self-guided', 'Private cohort · 20 seats']);
  await expect(offers.locator('[data-black-application]')).toHaveAccessibleDescription(/founding cohort/i);
});

test('corner treatments match the original and the layout fits the viewport', async ({ page }) => {
  const result = await page.evaluate((html) => {
    const source = new DOMParser().parseFromString(html, 'text/html');
    source.querySelector('#top').after(source.querySelector('#founder'));
    source.querySelector('#inside').remove();
    source.querySelector('#founder').remove();
    const signature = (el) => ({ tag: el.tagName, radius: Array.from(el.classList).find(c => c.startsWith('rounded-')) });
    const elements = Array.from(document.querySelectorAll('main [class*="rounded-"]'));
    const incorrectRadii = elements.filter((el) => {
      const style = getComputedStyle(el);
      const radius = signature(el).radius;
      return ['borderTopLeftRadius', 'borderTopRightRadius', 'borderBottomRightRadius', 'borderBottomLeftRadius'].some(key => {
        const value = parseFloat(style[key]);
        if (radius === 'rounded-full') return value < Math.min(el.offsetWidth, el.offsetHeight) / 2 || value === 0;
        return value !== ({ 'rounded-2xl': 16, 'rounded-xl': 12 })[radius];
      });
    });
    return {
      expected: Array.from(source.querySelectorAll('[class*="rounded-"]')).map(signature),
      actual: elements.filter(el => !el.closest('#inside, #founder')).map(signature),
      incorrectRadii: incorrectRadii.map(signature),
      expectedIcons: Array.from(source.querySelectorAll('rect[rx]')).map(el => el.getAttribute('rx')),
      actualIcons: Array.from(document.querySelectorAll('main rect[rx]:not(#inside *)')).map(el => el.getAttribute('rx')),
      overflow: document.documentElement.scrollWidth > window.innerWidth,
    };
  }, original);
  expect(result.actual).toEqual(result.expected);
  expect(result.incorrectRadii).toEqual([]);
  expect(result.actualIcons).toEqual(result.expectedIcons);
  expect(result.overflow).toBe(false);
});

test('hero fills the opening viewport and the next section starts below the fold', async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const sizes = testInfo.project.name === 'mobile'
    ? [[320, 568], [390, 844], [414, 896], [768, 1024], [1023, 768]]
    : [[1366, 768], [1440, 900], [1920, 991], [1920, 1080], [2560, 1440]];
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    const layout = await page.locator('#top').evaluate(hero => ({
      heroBottom: hero.getBoundingClientRect().bottom,
      contentInset: hero.querySelector('.hero-content > p').getBoundingClientRect().top - hero.getBoundingClientRect().top,
      dividerWidth: getComputedStyle(hero).borderBottomWidth,
      dividerStyle: getComputedStyle(hero).borderBottomStyle,
      nextTag: hero.nextElementSibling.tagName,
      labelTop: hero.nextElementSibling.querySelector('p').getBoundingClientRect().top,
    }));
    expect(layout.heroBottom).toBeGreaterThanOrEqual(height - 1);
    expect(layout.contentInset).toBe(width >= 1024 ? 152 : width >= 640 ? 112 : 48);
    expect(layout.dividerWidth).toBe('1px');
    expect(layout.dividerStyle).toBe('solid');
    expect(layout.nextTag).toBe('SECTION');
    expect(layout.labelTop).toBeGreaterThanOrEqual(height);
    await expect(page.locator('main').getByText('Portuguese', { exact: true })).toHaveCount(0);
    if (testInfo.project.name === 'desktop') {
      await expect(page.locator('#top h1')).toBeInViewport({ ratio: 1 });
      await expect(page.locator('#top [data-free-system]')).toBeInViewport({ ratio: 1 });
      await expect(page.locator('#top a')).toBeInViewport({ ratio: 1 });
    }
  }
  const nextLabel = page.locator('#top + section p').first();
  await nextLabel.scrollIntoViewIfNeeded();
  await expect(nextLabel).toBeInViewport();
});

test('permanent step labels sit below the copy on mobile and stay in the desktop header', async ({ page }, testInfo) => {
  const mobile = testInfo.project.name === 'mobile';
  for (const width of mobile ? [320, 375, 390, 414, 430, 639] : [1280, 1920]) {
    await page.setViewportSize({ width, height: 896 });
    const labels = await page.locator('.step-permanence').evaluateAll(elements => elements.map(label => {
      const card = label.closest('article');
      const bounds = el => {
        const r = el.getBoundingClientRect();
        return { top: r.top, right: r.right, bottom: r.bottom };
      };
      return { id: card.parentElement.id, label: bounds(label), card: bounds(card), copy: bounds(card.querySelector('p')), header: bounds(label.parentElement) };
    }));
    expect(labels.map(item => item.id)).toEqual(['protocol-02', 'protocol-03', 'protocol-06', 'protocol-09']);
    for (const item of labels) {
      if (mobile) {
        expect(item.label.top - item.copy.bottom).toBeGreaterThanOrEqual(24);
        expect(item.card.right - item.label.right).toBeCloseTo(25, 0);
        expect(item.card.bottom - item.label.bottom).toBeCloseTo(25, 0);
      } else {
        expect(item.label.top).toBeGreaterThanOrEqual(item.header.top);
        expect(item.label.bottom).toBeLessThanOrEqual(item.header.bottom);
        expect(item.label.bottom).toBeLessThan(item.copy.top);
      }
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('the Origin timeline line follows scrolling in both directions', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const selector = '[data-timeline="origin"]';
  const scrollToProgress = async (fraction) => {
    await page.locator(selector).evaluate((el, fraction) => {
      const r = el.getBoundingClientRect();
      window.scrollTo({ top: window.scrollY + r.top + r.height * fraction - window.innerHeight / 2, behavior: 'instant' });
    }, fraction);
    await expect.poll(async () => Number(await page.locator(selector).getAttribute('data-progress'))).toBeGreaterThan(fraction - .05);
    await expect.poll(async () => Number(await page.locator(selector).getAttribute('data-progress'))).toBeLessThan(fraction + .05);
    return Number(await page.locator(selector).getAttribute('data-progress'));
  };
  const first = await scrollToProgress(.15);
  const second = await scrollToProgress(.75);
  expect(second).toBeGreaterThan(first);
  const reverse = await scrollToProgress(.3);
  expect(reverse).toBeLessThan(second);
});

test('Founder line tracks both directions immediately on desktop and mobile', async ({ page, browser, baseURL }, testInfo) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const context = await browser.newContext({ ...(testInfo.project.name === 'mobile' ? devices['iPhone 11'] : { viewport: { width: 1920, height: 1080 } }), reducedMotion: 'no-preference' });
  try {
    const pages = [page];
    if (testInfo.project.name === 'mobile') {
      const iphone = await context.newPage();
      await iphone.goto(baseURL);
      await iphone.evaluate(() => document.fonts.ready);
      pages.push(iphone);
    }
    const fallback = await context.newPage();
    await fallback.addInitScript(() => {
      const supports = CSS.supports.bind(CSS);
      CSS.supports = (...args) => args.some(value => String(value).includes('overflow: clip')) ? false : supports(...args);
    });
    await fallback.goto(baseURL);
    await fallback.evaluate(() => document.fonts.ready);
    await expect(fallback.locator('.origin-timeline')).toHaveAttribute('data-sticky-progress', 'false');
    pages.push(fallback);
    for (const timelinePage of pages) {
      await timelinePage.bringToFront();
      // Check native sticky geometry and the older-browser direct fallback.
      const track = () => timelinePage.evaluate(async () => {
        const rail = document.querySelector('.origin-rail');
        const fill = rail.querySelector('[data-progress]');
        const scroller = document.documentElement.classList.contains('contained-scroll') ? document.querySelector('.page-viewport') : window;
        const frames = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        const box = rail.getBoundingClientRect();
        const top = (scroller === window ? scrollY : scroller.scrollTop) + box.top + box.height * .35 - innerHeight / 2;
        scroller.scrollTo({ top, behavior: 'instant' });
        await frames();
        const errors = [];
        const immediateErrors = [];
        const sticky = getComputedStyle(fill).position === 'sticky';
        for (const delta of [4, 12, 30, 50, 180, 250, -4, -12, -30, -50, -180, -250]) {
          scroller.scrollBy({ top: delta, behavior: 'instant' });
          // Read before any animation frame: sticky must never need to catch up.
          const immediate = rail.getBoundingClientRect();
          immediateErrors.push(Math.abs(Math.max(immediate.top, Math.min(immediate.bottom, innerHeight / 2)) - fill.getBoundingClientRect().bottom));
          await frames();
          const r = rail.getBoundingClientRect();
          errors.push(Math.abs(Math.max(r.top, Math.min(r.bottom, innerHeight / 2)) - fill.getBoundingClientRect().bottom));
        }
        for (const fraction of [1.1, 1, .98, .9, .7, .1, 0, -.1, .2]) {
          const r = rail.getBoundingClientRect();
          scroller.scrollTo({ top: (scroller === window ? scrollY : scroller.scrollTop) + r.top + r.height * fraction - innerHeight / 2, behavior: 'instant' });
          const immediate = rail.getBoundingClientRect();
          immediateErrors.push(Math.abs(Math.max(immediate.top, Math.min(immediate.bottom, innerHeight / 2)) - fill.getBoundingClientRect().bottom));
          await frames();
          const after = rail.getBoundingClientRect();
          errors.push(Math.abs(Math.max(after.top, Math.min(after.bottom, innerHeight / 2)) - fill.getBoundingClientRect().bottom));
        }
        const end = fill.getBoundingClientRect().bottom;
        await new Promise(resolve => setTimeout(resolve, 250));
        return { errors, immediateErrors, sticky, driftAfterStop: Math.abs(fill.getBoundingClientRect().bottom - end) };
      });
      for (const preference of ['no-preference', 'reduce']) {
        await timelinePage.emulateMedia({ reducedMotion: preference });
        const result = await track();
        expect(Math.max(...result.errors)).toBeLessThan(1.5);
        if (result.sticky) expect(Math.max(...result.immediateErrors)).toBeLessThan(1.5);
        expect(result.driftAfterStop).toBeLessThan(.5);
      }
    }
  } finally { await context.close(); }
});

test('desktop Founder tip remains anchored when wheeling upward from the rail end without animation frames', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'Desktop wheel regression');
  await page.evaluate(() => {
    const rail = document.querySelector('.origin-rail').getBoundingClientRect();
    window.scrollTo({ top: scrollY + rail.bottom - innerHeight / 2 + 30, behavior: 'instant' });
  });
  await page.clock.install();
  await page.clock.pauseAt(new Date());
  await page.mouse.move(600, 400);
  for (const delta of [-60, -120, -400, 120, 400, -80, -12]) {
    const before = await page.evaluate(() => scrollY);
    await page.mouse.wheel(0, delta);
    await expect.poll(async () => (await page.evaluate(() => scrollY) - before) * Math.sign(delta)).toBeGreaterThan(Math.abs(delta) * .8);
    const error = await page.locator('.origin-rail').evaluate(rail => {
      const r = rail.getBoundingClientRect();
      return Math.abs(Math.max(r.top, Math.min(r.bottom, innerHeight / 2)) - rail.querySelector('[data-progress]').getBoundingClientRect().bottom);
    });
    expect(error).toBeLessThan(1.5);
  }
});

test('mobile Founder tip stays anchored through touch restarts with animation frames paused', async ({ browser, baseURL }, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile', 'Mobile compositor regression');
  const context = await browser.newContext(devices['iPhone 11']);
  try {
    const page = await context.newPage();
    await page.goto(baseURL, { waitUntil: 'domcontentloaded' });
    await page.evaluate(() => document.fonts.ready);
    await expect(page.locator('.origin-timeline')).toHaveAttribute('data-sticky-progress', 'true');
    await page.evaluate(() => {
      const scroller = document.querySelector('.page-viewport');
      const rail = document.querySelector('.origin-rail').getBoundingClientRect();
      scroller.scrollTo({ top: scroller.scrollTop + rail.top + rail.height * .45 - innerHeight / 2, behavior: 'instant' });
    });
    await page.clock.install();
    await page.clock.pauseAt(new Date());
    const session = await context.newCDPSession(page);
    const viewport = page.viewportSize();
    const x = Math.round(viewport.width * .7);
    const startY = Math.round(viewport.height * .6);
    const scrollTop = () => page.locator('.page-viewport').evaluate(el => el.scrollTop);
    const tipError = () => page.locator('.origin-rail').evaluate(rail => {
      const r = rail.getBoundingClientRect();
      return Math.abs(Math.max(r.top, Math.min(r.bottom, innerHeight / 2)) - rail.querySelector('[data-progress]').getBoundingClientRect().bottom);
    });
    for (const direction of [-1, 1, -1, 1]) {
      const before = await scrollTop();
      await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: startY }] });
      expect(await tipError()).toBeLessThan(1.5);
      for (const distance of [12, 40, 80, 120]) {
        await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: startY + distance * direction }] });
        expect(await tipError()).toBeLessThan(1.5);
      }
      await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await expect.poll(async () => Math.abs(await scrollTop() - before)).toBeGreaterThan(20);
      expect(await tipError()).toBeLessThan(1.5);
    }
  } finally { await context.close(); }
});

test('System numbers and cards light up in both scroll directions without a line', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(page.locator('.system-timeline > div[aria-hidden="true"]')).toHaveCount(0);
  await expect(page.locator('.system-timeline > ol > li > button')).toHaveCount(10);
  for (const [step, phase] of [['01', '01'], ['06', '06'], ['10', '09'], ['03', '01']]) {
    const item = page.locator(`#protocol-${step}`);
    await item.locator('article').evaluate(el => {
      const r = el.getBoundingClientRect();
      window.scrollTo({ top: scrollY + r.top + r.height / 2 - innerHeight / 2, behavior: 'instant' });
    });
    await expect(item).toHaveAttribute('data-active', 'true');
    await expect(item.locator(':scope > button')).toHaveAttribute('aria-current', 'step');
    await expect(item.locator('article')).toHaveCSS('opacity', '1');
    await expect(page.locator('.system-timeline li[data-active="true"]')).toHaveCount(1);
    await expect(page.locator('.phase-link[aria-current="step"]')).toHaveAttribute('href', `#protocol-${phase}`);
    await expect(page.locator('.system-timeline li[data-active="false"] article').first()).toHaveCSS('opacity', '0.45');
  }
});

test('only the two-column opening step gets extra reading distance', async ({ page }) => {
  for (const [width, height] of [[1280, 600], [1032, 1376], [1024, 768], [1023, 1376], [390, 844]]) {
    await page.setViewportSize({ width, height });
    const twoColumns = width >= 1024;
    for (const [first, fraction, expected] of [
      [1, .51, twoColumns ? 1 : 2], [1, .99, twoColumns ? 1 : 2], [1, 1.01, 2],
      [2, .51, 3], [1, .99, twoColumns ? 1 : 2], [1, .49, 1],
    ]) {
      await page.locator('.step-card').evaluateAll((cards, { first, fraction }) => {
        const centers = cards.slice(first - 1, first + 1).map(card => {
          const rect = card.getBoundingClientRect();
          return rect.top + rect.height / 2;
        });
        const offset = centers[0] + (centers[1] - centers[0]) * fraction - innerHeight / 2;
        window.scrollBy({ top: offset, behavior: 'instant' });
      }, { first, fraction });
      await expect(page.locator('.system-timeline li[data-active="true"] > button')).toHaveText(String(expected).padStart(2, '0'));
    }
  }
});

test('desktop System stays pinned through the final highlight in both directions', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'Desktop sticky column');
  for (const [width, height] of [[1440, 900], [1024, 720], [1920, 1080]]) {
    await page.setViewportSize({ width, height });
    const positions = await page.evaluate(async () => {
      const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
      await frame();
      const intro = document.querySelector('.system-intro');
      const centers = [...document.querySelectorAll('.step-card')].slice(-2).map(card => {
        const box = card.getBoundingClientRect();
        return scrollY + box.top + box.height / 2 - innerHeight / 2;
      });
      const change = (centers[0] + centers[1]) / 2;
      const samples = [];
      for (const y of [change - 2, change + 2, centers[1] - 2, centers[1] + 32, centers[1] - 2, change - 2]) {
        scrollTo({ top: y, behavior: 'instant' });
        await frame();
        await frame();
        samples.push([document.querySelector('.system-timeline li[data-active="true"]').id, intro.getBoundingClientRect().top]);
      }
      return samples;
    });
    expect(positions.map(([id]) => id)).toEqual(['09', '10', '10', '10', '10', '09'].map(step => 'protocol-' + step));
    for (const [i, [, top]] of positions.entries()) {
      expect(Math.abs(top - (i === 3 ? 96 : 128))).toBeLessThan(1);
    }
  }
});

test('inactive System step numbers remain readable', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.locator('#protocol-05 > button').click();
  const readings = await page.locator('.system-timeline li[data-active="false"]').evaluateAll(items => {
    const context = document.createElement('canvas').getContext('2d');
    const rgba = color => {
      context.clearRect(0, 0, 1, 1);
      context.fillStyle = color;
      context.fillRect(0, 0, 1, 1);
      const p = [...context.getImageData(0, 0, 1, 1).data];
      p[3] /= 255;
      return p;
    };
    const over = (a, b) => {
      const alpha = a[3] + b[3] * (1 - a[3]);
      return alpha ? [...a.slice(0, 3).map((v, i) => (v * a[3] + b[i] * b[3] * (1 - a[3])) / alpha), alpha] : [0, 0, 0, 0];
    };
    const luminance = p => p.slice(0, 3).map(v => {
      v /= 255;
      return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4;
    }).reduce((sum, v, i) => sum + v * [.2126, .7152, .0722][i], 0);
    return items.flatMap(item => [...item.querySelectorAll(':scope > button')].map(el => {
      const pixel = text => {
        let color = text ? rgba(getComputedStyle(el).color) : [0, 0, 0, 0];
        for (let node = el; node; node = node.parentElement) {
          const css = getComputedStyle(node);
          color = over(color, rgba(css.backgroundColor));
          color[3] *= Number(css.opacity);
        }
        return over(color, [255, 255, 255, 1]);
      };
      const a = luminance(pixel(true)), b = luminance(pixel(false));
      return {
        text: el.textContent.trim(),
        contrast: (Math.max(a, b) + .05) / (Math.min(a, b) + .05),
        target: parseFloat(getComputedStyle(el).fontSize) >= 24 ? 3 : 4.5,
      };
    }));
  });
  expect(readings).toHaveLength(9);
  for (const reading of readings) expect(reading.contrast, reading.text).toBeGreaterThanOrEqual(reading.target);
});

test('every phase lands on its first card with matching highlighting', async ({ page }) => {
  for (const reducedMotion of ['reduce', 'no-preference']) {
    await page.emulateMedia({ reducedMotion });
    for (const step of ['01', '04', '06', '07', '09']) {
      await page.locator(`.phase-link[href="#protocol-${step}"]`).click();
      const card = page.locator(`#protocol-${step} article`);
      await expect.poll(() => card.evaluate(el => {
        const r = el.getBoundingClientRect();
        return Math.abs(r.top + r.height / 2 - innerHeight / 2);
      })).toBeLessThan(2);
      await expect(page.locator(`#protocol-${step}`)).toHaveAttribute('data-active', 'true');
      await expect(page.locator('.phase-link[aria-current="step"]')).toHaveAttribute('href', `#protocol-${step}`);
      await expect(page.locator('.system-timeline li[data-active="true"]')).toHaveCount(1);
    }
  }
});

test('only active mobile phase labels return to a single selected phase with cards dimmed', async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  if (testInfo.project.name === 'desktop') {
    await page.locator('#protocol-05 > button').click();
    for (const label of await page.locator('.step-phase-label').all()) await expect(label).toBeDisabled();
    return;
  }
  for (const [step, first] of [['03', '01'], ['05', '04'], ['06', '06'], ['08', '07'], ['10', '09']]) {
    await page.locator(`#protocol-${step} > button`).click();
    const label = page.locator(`#protocol-${step} .step-phase-label`);
    await expect(label).toBeEnabled();
    await expect(page.locator('.step-phase-label:enabled')).toHaveCount(1);
    // A click on a neighboring inactive label cannot navigate, even if dispatched directly.
    const before = await page.evaluate(() => scrollY);
    await page.locator('.step-phase-label:disabled').first().dispatchEvent('click');
    expect(await page.evaluate(() => scrollY)).toBe(before);
    await label.tap();
    const phase = page.locator(`.phase-link[href="#protocol-${first}"]`);
    await expect(phase).toBeFocused();
    await expect(page.locator('.phase-link[aria-current="step"]')).toHaveCount(1);
    await expect(phase).toHaveAttribute('aria-current', 'step');
    await expect(page.locator('.system-timeline li[data-active="true"]')).toHaveCount(0);
    for (const card of await page.locator('.step-card').all()) await expect(card).toHaveCSS('opacity', '0.45');
    const nav = await page.locator('nav[aria-label="System phases"]').boundingBox();
    const header = await page.locator('.site-header').boundingBox();
    expect(nav.y).toBeGreaterThanOrEqual(header.y + header.height);
    expect(nav.y + nav.height).toBeLessThan(page.viewportSize().height);
    // Browser layout/scroll events alone must not switch the selected phase to The Reset.
    await page.evaluate(() => {
      dispatchEvent(new Event('resize'));
      window.scrollBy({ top: 1, behavior: 'instant' });
    });
    await expect(phase).toHaveAttribute('aria-current', 'step');
    await expect(page.locator('.system-timeline li[data-active="true"]')).toHaveCount(0);
    // Choosing a phase exits list mode and restores its first card.
    await phase.tap();
    await expect(page.locator(`#protocol-${first}`)).toHaveAttribute('data-active', 'true');
  }
});

test('mobile return selection survives smooth scrolling and resumes on a deliberate swipe', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile', 'Mobile return interaction');
  await page.locator('#protocol-10 > button').click();
  await expect.poll(() => page.locator('#protocol-10 article').evaluate(el => {
    const r = el.getBoundingClientRect();
    return Math.abs(r.top + r.height / 2 - innerHeight / 2);
  })).toBeLessThan(2);
  await page.locator('#protocol-10 .step-phase-label').tap();
  await expect.poll(() => page.locator('nav[aria-label="System phases"]').evaluate(el =>
    Math.abs(el.getBoundingClientRect().top - document.querySelector('.site-header').getBoundingClientRect().bottom - 20)
  )).toBeLessThan(2);
  await expect(page.locator('.phase-link[aria-current="step"]')).toHaveAttribute('href', '#protocol-09');
  await expect(page.locator('.system-timeline li[data-active="true"]')).toHaveCount(0);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 350, y: 620 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 350, y: 570 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expect(page.locator('#protocol-01')).toHaveAttribute('data-active', 'true');
  await expect(page.locator('.phase-link[aria-current="step"]')).toHaveAttribute('href', '#protocol-01');
  await expect(page.locator('.system-timeline li[data-active="true"]')).toHaveCount(1);
  await cdp.detach();
});

test('Founder tells three chapters with space reserved for each photograph', async ({ page }) => {
  const chapters = page.locator('#founder .origin-chapter');
  await expect(chapters.locator('h3')).toHaveText([
    'Where it all began.', 'Four languages. All self-taught.', "I built the system I wish I'd had.",
  ]);
  await expect(chapters.nth(1).locator('p')).toHaveText([
    'In late 2020, during the pandemic, I set out to discover which skill could change the course of my life. My search led me to English.',
    'Over the following two years, I taught myself not only English but also French, Italian, and Spanish, without ever living abroad.',
  ]);
  await expect(chapters.locator('figure:empty')).toHaveCount(3);
  await expect(chapters.locator('img')).toHaveCount(0);
  if (page.viewportSize().width >= 1024) {
    for (const [i, chapter] of (await chapters.all()).entries()) {
      const slot = await chapter.locator('figure').boundingBox();
      const title = await chapter.locator('h3').boundingBox();
      expect(slot.width / slot.height).toBeCloseTo(4 / 3, 2);
      expect(slot.x < title.x).toBe(i % 2 === 0);
    }
  }
});

test('compact Origin left-aligns smaller photos beside a continuous scroll-driven timeline', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const timeline = page.locator('.origin-timeline');
  const chapters = timeline.locator('.origin-chapter');
  for (const width of [320, 375, 390, 414, 430, 768, 1023]) {
    await page.setViewportSize({ width, height: 896 });
    await expect(timeline.locator('.origin-rail')).toBeVisible();
    const layout = await chapters.evaluateAll(elements => elements.map(el => {
      const box = node => {
        const r = node.getBoundingClientRect();
        return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height };
      };
      return { card: box(el), image: box(el.querySelector('figure')), heading: box(el.querySelector('h3')), copy: box(el.querySelector('h3 + div')) };
    }));
    expect(layout).toHaveLength(3);
    layout.forEach((item, index) => {
      expect(item.image.height).toBeLessThanOrEqual(240);
      expect(item.image.width / item.image.height).toBeCloseTo(4 / 3, 2);
      expect(item.heading.left - item.card.left).toBeCloseTo(28, 0);
      expect(item.heading.top - item.image.bottom).toBeCloseTo(20, 0);
      expect(item.copy.top).toBeGreaterThan(item.heading.bottom);
      expect(item.image.left).toBeCloseTo(item.heading.left, 0);
      if (index > 0) expect(item.card.top - layout[index - 1].card.bottom).toBeCloseTo(56, 0);
    });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
  await page.setViewportSize({ width: 414, height: 896 });
  const scrollPastChapter = async index => {
    await chapters.nth(index).evaluate(el => window.scrollTo({ top: scrollY + el.getBoundingClientRect().top + 32 - innerHeight / 2, behavior: 'instant' }));
    await expect(chapters.nth(index)).toHaveAttribute('data-reached', 'true');
    await expect(chapters.nth(index + 1)).toHaveAttribute('data-reached', 'false');
    return Number(await timeline.getAttribute('data-progress'));
  };
  const start = await scrollPastChapter(0);
  const later = await scrollPastChapter(1);
  expect(later).toBeGreaterThan(start);
  expect(await scrollPastChapter(0)).toBeLessThan(later);
});

test('Origin markers align with the rail and fill in both scroll directions', async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const mobile = testInfo.project.name === 'mobile';
  const chapters = page.locator('.origin-chapter');
  for (const width of mobile ? [390, 414] : [1024, 1440, 1920]) {
    await page.setViewportSize({ width, height: 896 });
    const geometry = await chapters.evaluateAll(elements => elements.map(el => {
      const css = getComputedStyle(el, '::before');
      const rect = el.getBoundingClientRect();
      const rail = document.querySelector('.origin-rail').getBoundingClientRect();
      const transform = new DOMMatrixReadOnly(css.transform);
      return {
        content: css.content, width: css.width, height: css.height,
        center: rect.left + parseFloat(css.left) + transform.m41 + parseFloat(css.width) / 2,
        railCenter: rail.left + rail.width / 2,
        inset: parseFloat(css.top),
      };
    }));
    for (const marker of geometry) {
      expect(marker.content).toBe('""');
      expect([marker.width, marker.height]).toEqual(['9px', '9px']);
      expect(Math.abs(marker.center - marker.railCenter)).toBeLessThan(.6);
      expect(marker.inset).toBe(mobile ? 16 : 32);
    }
    const chapter = chapters.nth(2);
    for (const reached of [false, true, false]) {
      await chapter.evaluate((el, { inset, reached }) => window.scrollTo({
        top: scrollY + el.getBoundingClientRect().top + inset - innerHeight / 2 + (reached ? 12 : -12),
        behavior: 'instant',
      }), { inset: mobile ? 16 : 32, reached });
      await expect(chapter).toHaveAttribute('data-reached', String(reached));
      await expect.poll(() => chapter.evaluate(el => getComputedStyle(el, '::before').backgroundColor)).toBe(reached ? 'rgb(244, 239, 230)' : 'rgb(5, 5, 5)');
    }
  }
});

test('rooms carousel exposes every card without overflowing the mobile page', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const track = page.locator('.rooms-carousel');
  const cards = track.locator(':scope > article');
  const dots = page.locator('[data-rooms-slide]');
  await expect(cards.locator('h3')).toHaveText(['1-on-1 Calls', 'Personal Feedback', 'Live Walkthroughs', 'The Black Club', 'The 10-Step System']);
  const session = cards.first().getByRole('group', { name: '1-on-1 Calls example' });
  await expect(session).toContainText('Private session');
  await expect(session.getByText('Jota', { exact: true })).toBeVisible();
  await expect(session.getByText('You', { exact: true })).toBeVisible();
  await expect(cards.first().locator('h3 + p')).toHaveText("Talk privately with Jota. Ask questions, discuss what's holding you back, and figure out how to move forward.");
  await expect(dots.first()).toHaveAttribute('aria-label', 'Show 1-on-1 Calls');
  await expect(dots.nth(1)).toHaveAttribute('aria-label', 'Show Personal Feedback');
  await expect(dots.nth(2)).toHaveAttribute('aria-label', 'Show Live Walkthroughs');
  await expect(cards.nth(2).getByText('Sessions', { exact: true }).locator('svg')).toBeVisible();
  await expect(cards.nth(2).getByText('Mar 12, 7:00 PM (UTC+0)', { exact: true })).toBeVisible();
  const progress = cards.last().getByRole('progressbar');
  await expect(progress).toHaveAttribute('aria-valuenow', '60');
  expect(await progress.evaluate(el => el.firstElementChild.offsetWidth / el.offsetWidth)).toBeCloseTo(.6, 2);
  const steps = cards.last().locator('.room-step');
  await expect(steps.first()).toHaveText('Reading Out LoudCurrent');
  await expect(steps.first()).toHaveCSS('color', 'rgb(244, 239, 230)');
  await expect(steps.last()).toHaveText('AI Sparring PartnerNext');
  await expect(steps.last()).toHaveCSS('color', 'rgb(154, 146, 134)');
  for (const width of [320, 390, 414, 768, 1023]) {
    await page.setViewportSize({ width, height: 896 });
    const cardWidth = await cards.first().evaluate(el => el.getBoundingClientRect().width);
    expect(cardWidth).toBe(Math.round(cardWidth));
    // Frame the cards and their controls together before checking horizontal navigation.
    await track.evaluate(el => el.scrollIntoView({ block: 'start', behavior: 'instant' }));
    await dots.first().click();
    await expect(dots.first()).toHaveAttribute('aria-current', 'true');
    await expect(page.getByRole('button', { name: 'Previous room', exact: true })).toBeDisabled();
    const layout = await track.evaluate(el => {
      const box = el.getBoundingClientRect();
      return { scrollable: el.scrollWidth > el.clientWidth, right: box.right, cards: [...el.children].map(card => { const r = card.getBoundingClientRect(); return { top: r.top, left: r.left, right: r.right }; }) };
    });
    expect(layout.scrollable).toBe(true);
    expect(layout.cards.every(card => card.top === layout.cards[0].top)).toBe(true);
    expect(layout.cards[1].left).toBeLessThan(layout.right);
    expect(layout.cards[1].right).toBeGreaterThan(layout.right);
    for (let index = 1; index < 5; index++) {
      await page.getByRole('button', { name: 'Next room', exact: true }).click();
      await expect(dots.nth(index)).toHaveAttribute('aria-current', 'true');
      await expect(cards.nth(index)).toBeInViewport({ ratio: .99 });
    }
    await expect(page.getByRole('button', { name: 'Next room', exact: true })).toBeDisabled();
    await page.getByRole('button', { name: 'Previous room', exact: true }).click();
    await expect(dots.nth(3)).toHaveAttribute('aria-current', 'true');
    await dots.nth(1).click();
    await expect(dots.nth(1)).toHaveAttribute('aria-current', 'true');
    await track.focus();
    await page.keyboard.press('End');
    await expect(dots.last()).toHaveAttribute('aria-current', 'true');
    await page.keyboard.press('Home');
    await expect(dots.first()).toHaveAttribute('aria-current', 'true');
    await page.keyboard.press('ArrowRight');
    await expect(dots.nth(1)).toHaveAttribute('aria-current', 'true');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
  await page.setViewportSize({ width: 1440, height: 1080 });
  await expect(page.locator('.rooms-controls')).toBeHidden();
  await expect(track).not.toHaveAttribute('tabindex');
  expect(await track.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  expect(await track.evaluate(el => getComputedStyle(el).display)).toBe('grid');
});

test('protocol buttons select the matching step and phase', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.locator('#protocol-07 > button').click();
  await expect(page.locator('#protocol-07')).toHaveAttribute('data-active', 'true');
  await expect(page.locator('#protocol-07 > button')).toHaveAttribute('aria-current', 'step');
  await expect(page.locator('.phase-link[aria-current="step"]')).toContainText('The Arena');
  await page.locator('#protocol-02 > button').click();
  await expect(page.locator('#protocol-02')).toHaveAttribute('data-active', 'true');
  await expect(page.locator('.phase-link[aria-current="step"]')).toContainText('The Reset');
});

test('FAQ opens and closes with keyboard input', async ({ page }) => {
  const faq = page.locator('#faq');
  await expect(faq.locator('h2')).toHaveText('Before you get started.');
  const questions = faq.locator('details');
  await expect(questions).toHaveCount(16);
  await expect(questions.filter({ hasText: 'How much does Swan Academy Black cost?' })).toContainText('$999 USD');
  for (const question of await questions.all()) {
    await question.locator('summary').focus();
    await page.keyboard.press('Enter');
    await expect(question).toHaveAttribute('open', '');
    await expect(question.locator('p').last()).toBeVisible();
    await page.keyboard.press('Enter');
    await expect(question).not.toHaveAttribute('open', '');
  }
});

test('Black links open the application and every free CTA opens the signup form', async ({ page }) => {
  await expect(page.locator('header nav, header button, .menu-toggle')).toHaveCount(0);
  const external = await page.locator('header a[href^="https:"], main a[href^="https:"]').evaluateAll((links) => links.map((a) => a.href));
  expect(external).toEqual([]);
  await expect(page.locator('[data-black-application]')).toHaveCount(4);
  for (const link of await page.locator('[data-black-application]').all()) await expect(link).toHaveAttribute('href', './apply/');
  const missing = await page.locator('a[href^="#"]').evaluateAll((links) => links.filter((a) => !document.getElementById(a.hash.slice(1))).map((a) => a.hash));
  expect(missing).toEqual([]);
  await expect(page.locator('[data-free-system]')).toHaveCount(5);
  await expect(page.locator('a[href*="plan_kIUSXT7V4Lkag"]')).toHaveCount(0);
  for (const button of await page.locator('main [data-free-system]').all()) {
    await button.click();
    await expect(page.getByRole('dialog', { name: 'The 10-Step System' })).toBeVisible();
    await expect(page.locator('#signup-title')).toBeFocused();
    await page.getByRole('button', { name: 'Close signup form' }).click();
    await expect(button).toBeFocused();
  }
});

test('signup draft fits phones, traps focus, and preserves the page position', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const trigger = page.locator('#top [data-free-system]');
  const dialog = page.getByRole('dialog');
  for (const width of [320, 390, 414, 1440]) {
    await page.setViewportSize({ width, height: 844 });
    await trigger.scrollIntoViewIfNeeded();
    const scrollY = await page.evaluate(() => window.scrollY);
    await trigger.click();
    await expect(page.locator('#signup-title')).toBeFocused();
    const bounds = await dialog.boundingBox();
    expect(bounds.x).toBeGreaterThanOrEqual(0);
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(width);
    expect(bounds.height).toBeLessThanOrEqual(812);
    await page.keyboard.press('Tab');
    await expect(page.getByLabel('Email address', { exact: true })).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(page.getByRole('button', { name: 'Close signup form' })).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.getByLabel('Email address', { exact: true })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();
    expect(await page.evaluate(() => window.scrollY)).toBeCloseTo(scrollY, 0);
  }
});

test('signup keeps its input, submit button and close control visible above a mobile keyboard', async ({ browser, baseURL }, testInfo) => {
  const device = devices[testInfo.project.name === 'mobile' ? 'iPhone 11' : 'Pixel 7'];
  const context = await browser.newContext(device);
  try {
    const page = await context.newPage();
    await page.goto(baseURL);
    await page.evaluate(() => document.fonts.ready);
    const trigger = page.locator('#top [data-free-system]');
    const dialog = page.getByRole('dialog');
    const input = page.getByLabel('Email address', { exact: true });
    const close = page.getByRole('button', { name: 'Close signup form' });
    await trigger.tap();
    await expect(dialog.getByRole('heading')).toBeFocused();
    await expect(dialog.getByRole('heading')).toHaveCSS('outline-style', 'none');
    const original = await dialog.boundingBox();
    const brand = dialog.locator('.signup-brand');
    const content = dialog.locator('.signup-content');
    await expect(brand).toHaveCSS('padding-bottom', '0px');
    await input.tap();
    await input.fill('reader@example.test');

    // Headless browsers have no OS keyboard. Emulate its resize and Safari's viewport pan.
    await page.evaluate(() => {
      Object.defineProperty(visualViewport, 'height', { configurable: true, value: 312 });
      Object.defineProperty(visualViewport, 'offsetTop', { configurable: true, value: 44 });
      visualViewport.dispatchEvent(new Event('resize'));
      visualViewport.dispatchEvent(new Event('scroll'));
    });
    await expect.poll(() => dialog.evaluate(el => {
      const bounds = el.getBoundingClientRect();
      const body = el.querySelector('.signup-content');
      const pane = body.getBoundingClientRect();
      const input = el.querySelector('input').getBoundingClientRect();
      const submit = el.querySelector('[type=submit]').getBoundingClientRect();
      const close = el.querySelector('.signup-close').getBoundingClientRect();
      return bounds.top >= 44 && bounds.bottom <= 356 && bounds.left >= 0 && bounds.right <= innerWidth
        && close.top >= bounds.top && close.bottom <= pane.top
        && input.top >= pane.top && submit.bottom <= pane.bottom && body.scrollTop > 0;
    })).toBe(true);
    await expect(brand).toHaveCSS('padding-bottom', '12px');
    await expect(dialog).toHaveAttribute('data-content-scrolled', '');
    await expect(content).toHaveCSS('clip-path', 'inset(0px)');
    const pane = await content.boundingBox();
    const title = await dialog.getByRole('heading').boundingBox();
    expect(title.y + title.height).toBeLessThanOrEqual(pane.y);
    await content.evaluate(el => { el.scrollTop = 0; });
    await expect(dialog).not.toHaveAttribute('data-content-scrolled', '');
    await expect(dialog.getByRole('heading')).toBeInViewport({ ratio: 1 });
    await content.evaluate(el => { el.scrollTop = el.scrollHeight; });
    await expect(dialog.getByRole('link', { name: 'Privacy Policy' })).toBeInViewport({ ratio: 1 });
    await expect(close).toBeInViewport();
    await page.evaluate(() => {
      delete visualViewport.height;
      delete visualViewport.offsetTop;
      visualViewport.dispatchEvent(new Event('resize'));
    });
    await expect.poll(() => dialog.boundingBox()).toEqual(original);
    await expect(content).toHaveJSProperty('scrollTop', 0);
    await expect(brand).toHaveCSS('padding-bottom', '0px');
    await expect(brand).toHaveCSS('box-shadow', 'none');
    await expect(input).toHaveValue('reader@example.test');
    await close.tap();
    await expect(trigger).toBeFocused();
  } finally { await context.close(); }
});

test('signup restores with the expanding viewport or a blur before the final resize', async ({ browser, baseURL }, testInfo) => {
  const device = testInfo.project.name === 'mobile' ? 'iPhone SE' : 'Pixel 7';
  const context = await browser.newContext(devices[device]);
  try {
    const page = await context.newPage();
    await page.goto(baseURL);
    await page.evaluate(() => document.fonts.ready);
    const dialog = page.getByRole('dialog');
    const input = page.getByLabel('Email address', { exact: true });
    const content = dialog.locator('.signup-content');
    const nextPaint = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    for (const blurBeforeResize of [false, true]) {
      await page.locator('#top [data-free-system]').tap();
      await expect(input).toHaveValue('');
      const original = await dialog.boundingBox();
      await input.fill('reader@example.test');
      await page.evaluate(() => {
        Object.defineProperty(visualViewport, 'height', { configurable: true, value: 260 });
        visualViewport.dispatchEvent(new Event('resize'));
      });
      await nextPaint();
      await expect(dialog).toHaveAttribute('data-keyboard-scroll', '');
      let previousScroll = await content.evaluate(el => el.scrollTop);
      if (blurBeforeResize) {
        // The keyboard has dismissed but the last reported visual height is stale.
        await input.blur();
        await nextPaint();
        expect(await dialog.boundingBox()).toEqual(original);
      } else {
        // Keep the field focused. Intermediate viewport samples can arrive
        // without a corresponding resize event on each frame.
        for (const height of [285, 315, 350, 395]) {
          await page.evaluate(h => Object.defineProperty(visualViewport, 'height', { configurable: true, value: h }), height);
          await nextPaint();
          const scroll = await content.evaluate(el => el.scrollTop);
          expect(scroll).toBeLessThan(previousScroll);
          previousScroll = scroll;
          const bounds = await dialog.boundingBox();
          expect(bounds.y + bounds.height / 2).toBeCloseTo(height / 2, 0);
          const buttonBounds = await dialog.locator('.signup-submit').boundingBox();
          expect(buttonBounds.y + buttonBounds.height).toBeLessThanOrEqual(bounds.y + bounds.height);
        }
        // Check the final stretch, including short phones whose resting panel
        // already uses all the available space.
        const restingHeight = page.viewportSize().height;
        const height = Math.min(Math.round(original.height + 56), restingHeight - 8);
        await page.evaluate(h => Object.defineProperty(visualViewport, 'height', { configurable: true, value: h }), height);
        await nextPaint();
        const bounds = await dialog.boundingBox();
        expect(bounds.height).toBeCloseTo(Math.min(original.height, height - 32), 0);
        expect(bounds.y + bounds.height / 2).toBeCloseTo(height / 2, 0);
        await expect(input).toBeFocused();
      }
      await page.evaluate(() => { delete visualViewport.height; });
      await nextPaint();
      expect(await dialog.boundingBox()).toEqual(original);
      await expect(content).toHaveJSProperty('scrollTop', 0);
      await expect(input).toHaveValue('reader@example.test');
      await dialog.getByRole('button', { name: 'Close signup form' }).tap();
    }
  } finally { await context.close(); }
});

test('signup does not collect or claim to deliver email before the provider is connected', async ({ page }) => {
  const posts = [];
  page.on('request', request => { if (request.method() === 'POST') posts.push(request.url()); });
  await page.locator('#top [data-free-system]').click();
  await page.getByLabel('Email address', { exact: true }).fill('preview@example.test');
  await expect(page.getByRole('button', { name: 'Send me the system' })).toBeDisabled();
  await page.locator('#free-system-form').evaluate(form => form.requestSubmit());
  await expect(page.getByRole('status')).toHaveText('Coming soon. Email signup isn’t available yet.');
  await expect(page.getByRole('dialog')).toBeVisible();
  expect(posts).toEqual([]);
});

test('floating signup preserves scroll and returns focus to its button', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.locator('#founder').evaluate(el => window.scrollTo({ top: el.offsetTop, behavior: 'instant' }));
  const trigger = page.locator('.floating-cta [data-free-system]');
  await expect(trigger).toBeVisible();
  const position = await page.evaluate(() => scrollY);
  await trigger.click();
  await expect(page.locator('#signup-title')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(trigger).toBeFocused();
  await expect.poll(() => page.evaluate(() => scrollY)).toBeCloseTo(position, 0);
});

test('footer positions the wordmark, social links, copyright and legal links', async ({ page }, testInfo) => {
  const footer = page.locator('footer');
  await footer.scrollIntoViewIfNeeded();
  await expect(footer.getByText('English mastery', { exact: true })).toHaveCount(0);
  await expect(footer.getByRole('link', { name: 'Swan Academy — back to top' })).toHaveText('Swan Academy');
  await expect(footer.getByText('© 2026 Swan Academy', { exact: true })).toBeVisible();
  expect(await footer.locator('nav').first().locator('a').evaluateAll(links => links.map(link => ({ text: link.textContent, href: link.href })))).toEqual([
    { text: 'X', href: 'https://x.com/jotaswan' },
    { text: 'Instagram', href: 'https://www.instagram.com/jotaswan/' },
    { text: 'YouTube', href: 'https://www.youtube.com/@JotaSwan' },
  ]);
  const dimensions = await footer.evaluate(el => {
    const row = el.firstElementChild;
    const brand = row.firstElementChild;
    const style = getComputedStyle(row);
    return {
      brandBox: brand.getBoundingClientRect().toJSON(),
      socialsBox: row.querySelector('nav').getBoundingClientRect().toJSON(),
      copyrightBox: row.querySelector('p').getBoundingClientRect().toJSON(),
      legalBox: el.querySelector('.site-information-links').getBoundingClientRect().toJSON(),
      padding: [style.paddingTop, style.paddingBottom],
      logo: [brand.querySelector('.brand-monogram').getBoundingClientRect().width, brand.querySelector('.brand-monogram').getBoundingClientRect().height],
      name: getComputedStyle(brand.querySelector('.font-serif')).fontSize,
      social: getComputedStyle(el.querySelector('nav')).fontSize,
      copyright: getComputedStyle(el.querySelector('p')).fontSize,
      display: style.display,
      centerOffsets: [...row.children].map(child => {
        const bounds = child.getBoundingClientRect();
        const footerBounds = el.getBoundingClientRect();
        return bounds.x + bounds.width / 2 - footerBounds.x - footerBounds.width / 2;
      }),
    };
  });
  const desktop = testInfo.project.name === 'desktop';
  expect(dimensions.padding).toEqual(['48px', '0px']);
  expect(dimensions.logo).toEqual([32, 32]);
  expect(dimensions.name).toBe('18px');
  expect(dimensions.social).toBe('12px');
  expect(dimensions.copyright).toBe('12px');
  expect(dimensions.legalBox.top - dimensions.copyrightBox.bottom).toBe(desktop ? 8 : 6);
  if (testInfo.project.name === 'desktop') {
    expect(dimensions.display).toBe('grid');
    expect(dimensions.brandBox.right).toBeLessThan(dimensions.socialsBox.left);
    expect(dimensions.brandBox.y + dimensions.brandBox.height / 2).toBeCloseTo(dimensions.socialsBox.y + dimensions.socialsBox.height / 2);
    expect(dimensions.copyrightBox.top).toBeGreaterThan(dimensions.brandBox.bottom);
    expect(dimensions.centerOffsets[2]).toBeCloseTo(0);
  } else {
    expect(dimensions.socialsBox.top - dimensions.brandBox.bottom).toBe(20);
    expect(dimensions.copyrightBox.top - dimensions.socialsBox.bottom).toBe(23);
    for (const offset of dimensions.centerOffsets) expect(Math.abs(offset)).toBeLessThan(1);
    await expect(footer.locator('.site-information-links a').first()).toHaveCSS('min-height', '38px');
  }
});

test('compact monogram header stays sticky with glass and rounded bottom corners', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.evaluate(() => window.scrollTo(0, 900));
  const header = page.locator('.site-header');
  await expect(header.getByRole('link', { name: 'Swan Academy — home' })).toBeVisible();
  const style = await header.evaluate(el => {
    const css = getComputedStyle(el);
    const glass = innerWidth < 640 ? getComputedStyle(el, '::before') : css;
    const context = document.createElement('canvas').getContext('2d');
    context.fillStyle = glass.backgroundColor;
    context.fillRect(0, 0, 1, 1);
    return { top: el.getBoundingClientRect().top, position: css.position, alpha: context.getImageData(0, 0, 1, 1).data[3] / 255, blur: glass.backdropFilter, opacity: css.opacity, width: el.getBoundingClientRect().width, corners: [css.borderTopLeftRadius, css.borderTopRightRadius, css.borderBottomLeftRadius, css.borderBottomRightRadius] };
  });
  expect(style.top).toBe(0);
  expect(style.position).toBe('sticky');
  expect(style.alpha).toBeCloseTo(.8, 2);
  expect(style.width).toBeLessThanOrEqual(90);
  expect(style.corners).toEqual(['0px', '0px', '16px', '16px']);
  expect(style.blur).toBe('blur(24px) saturate(1.3)');
  expect(style.opacity).toBe('1');
  await expect(page.locator('meta[name="viewport"]')).toHaveAttribute('content', /viewport-fit=cover/);
  await page.addStyleTag({ content: ':root { --safe-area-top: 44px; }' });
  const mobile = page.viewportSize().width < 640;
  await expect(header).toHaveCSS('top', mobile ? '0px' : '44px');
  expect(await header.evaluate(el => el.getBoundingClientRect().top)).toBe(mobile ? 0 : 44);
  expect(await header.evaluate(el => el.getBoundingClientRect().bottom)).toBe(117);
  if (mobile) {
    await expect(header.locator('.site-header-inner')).toHaveCSS('padding-top', '44px');
    expect(await header.locator('.brand-monogram').evaluate(el => el.getBoundingClientRect().top)).toBe(64);
  }
  const fade = await page.evaluate(() => {
    const css = getComputedStyle(document.body, '::before');
    return { height: css.height, background: css.backgroundImage, mask: css.maskImage, filter: css.backdropFilter, pointerEvents: css.pointerEvents };
  });
  expect(fade.height).toBe('172px');
  expect(fade.background).toContain('linear-gradient');
  expect(fade.mask).toBe('none');
  expect(fade.filter).toBe('none');
  expect(fade.pointerEvents).toBe('none');
});

test('iOS restores its contained scroll position on reload and respects fresh visits', async ({ browser, baseURL }, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile', 'iOS scroll container regression');
  const context = await browser.newContext(devices['iPhone 11']);
  try {
    const page = await context.newPage();
    const viewport = page.locator('.page-viewport');
    await page.goto(baseURL);
    for (const fraction of [.43, 1, 0, .67]) {
      // A reload with an existing fragment must also keep the current reading position.
      if (fraction === .67) await page.evaluate(() => history.replaceState(history.state, '', '#inside'));
      const before = await viewport.evaluate(async (el, fraction) => {
        await document.fonts.ready;
        el.scrollTo({ top: Math.round((el.scrollHeight - el.clientHeight) * fraction), behavior: 'instant' });
        return el.scrollTop;
      }, fraction);
      if (fraction > 0) expect(before).toBeGreaterThan(1000);
      await page.reload();
      await page.evaluate(() => document.fonts.ready);
      await expect.poll(() => viewport.evaluate(el => el.scrollTop)).toBe(before);
    }
    await page.goto(baseURL + '/privacy/');
    await page.goto(baseURL + '/');
    await expect.poll(() => viewport.evaluate(el => el.scrollTop)).toBe(0);
  } finally { await context.close(); }
});

test('iPhone scrolling remains natively clipped during abrupt jumps and viewport changes', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ ...devices['iPhone 11'], reducedMotion: 'reduce' });
  const page = await context.newPage();
  try {
    for (const route of ['/', '/apply/', '/status/?preview=approved', '/checkout/']) {
      await page.goto(baseURL + route);
      await expect(page.locator('html')).toHaveClass(/contained-scroll/);
      await page.addStyleTag({ content: ':root { --safe-area-top: 44px; } body::before, body::after { display: none !important; }' });
      for (const height of [844, 680, 844]) {
        await page.setViewportSize({ width: 390, height });
        const result = await page.locator('.page-viewport').evaluate(viewport => {
          const clipped = [];
          for (const top of [500, 4000, 800, 12000, 500]) {
            viewport.scrollTo({ top, behavior: 'instant' });
            clipped.push(!document.querySelector('main').contains(document.elementFromPoint(20, 30)) && window.scrollY === 0);
          }
          return { clipped, clip: getComputedStyle(viewport).clipPath, contentVisible: document.querySelector('main').contains(document.elementFromPoint(20, 200)) };
        });
        expect(result.clipped).toEqual([true, true, true, true, true]);
        expect(result.clip).toBe('inset(92px 0px 0px)');
        expect(result.contentVisible).toBe(true);
      }
    }
  } finally { await context.close(); }
});

test('tab uses the framed vector favicon and site monograms match their ivory wordmarks', async ({ page, request }) => {
  const favicon = await page.locator('link[rel="icon"][type="image/svg+xml"]').getAttribute('href');
  expect(favicon).toMatch(/Swan-Academy-Favicon\.svg$/);
  const response = await request.get(favicon);
  expect(response.ok()).toBe(true);
  expect(await response.text()).toBe(readFileSync(new URL('../public/assets/Swan-Academy-Favicon.svg', import.meta.url), 'utf8'));
  const fallback = await page.locator('link[rel="icon"][type="image/x-icon"]').getAttribute('href');
  expect((await request.get(fallback)).ok()).toBe(true);
  await expect(page).toHaveTitle('Swan Academy · English Mastery');
  await expect(page.locator('header .brand')).toHaveText('');
  await expect(page.locator('header .brand-monogram')).toHaveCSS('width', page.viewportSize().width < 640 ? '32px' : '40px');
  await expect(page.locator('header .brand-monogram')).toHaveCSS('height', page.viewportSize().width < 640 ? '32px' : '40px');
  for (const selector of ['.brand .brand-monogram', 'footer .brand-monogram', '.signup-brand .brand-monogram']) {
    const logo = await page.locator(selector).evaluate(el => ({
      color: getComputedStyle(el).backgroundColor,
      wordmark: el.nextElementSibling ? getComputedStyle(el.nextElementSibling).color : null,
      mask: getComputedStyle(el).maskImage,
    }));
    expect(logo.color).toBe('rgb(244, 239, 230)');
    if (logo.wordmark) expect(logo.color).toBe(logo.wordmark);
    expect(logo.mask).toContain('data:image/svg+xml,');
  }
  await expect(page.locator('#top h1')).toHaveCSS('color', 'rgb(248, 245, 239)');
  await expect(page.locator('#top .text-body')).toHaveCSS('color', 'rgb(178, 171, 160)');
  await expect(page.locator('#top p').first()).toHaveCSS('color', 'rgb(168, 160, 148)');
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(5, 5, 5)');
});

test('floating CTAs follow the reading sections in both scroll directions', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const banner = page.locator('.floating-cta');
  for (const section of ['top', 'offers']) {
    for (const [fraction, visible] of [[.7, false], [.9, true], [.7, false]]) {
      await page.locator('#' + section).evaluate((el, fraction) => {
        const headerBottom = document.querySelector('header').getBoundingClientRect().bottom;
        const target = Math.max(...[...el.querySelectorAll('[data-free-system], [data-black-application]')].map(button => {
          const r = button.getBoundingClientRect();
          return scrollY + r.top + r.height * fraction - headerBottom;
        }));
        window.scrollTo({ top: target, behavior: 'instant' });
      }, fraction);
      await expect(banner).toHaveAttribute('aria-hidden', String(!visible));
      await expect(banner).toBeVisible({ visible });
    }
  }
  for (const [target, visible] of [['top', false], ['failure', true], ['founder', true], ['method', true], ['inside', true], ['offers [data-free-system]', false], ['faq', true], ['final-cta', false], ['faq', true], ['offers [data-free-system]', false], ['inside', true], ['founder', true], ['top', false]]) {
    await page.locator('#' + target).evaluate(el => el.scrollIntoView({ block: el.matches('[data-free-system]') ? 'center' : 'start', behavior: 'instant' }));
    await expect(banner).toHaveAttribute('aria-hidden', String(!visible));
    await expect(banner).toBeVisible({ visible });
    expect(await banner.evaluate(el => el.inert)).toBe(!visible);
  }
  for (const id of ['offers', 'final-cta']) {
    for (const [offset, visible] of [[8, true], [0, false], [-8, false], [8, true]]) {
      await page.locator('#' + id).evaluate((section, offset) => {
        const banner = document.querySelector('.floating-cta');
        const edge = innerHeight - parseFloat(getComputedStyle(banner).bottom);
        const firstButtonTop = Math.min(...[...section.querySelectorAll('[data-free-system], [data-black-application]')].map(el => scrollY + el.getBoundingClientRect().top));
        window.scrollTo({ top: firstButtonTop - edge - offset, behavior: 'instant' });
      }, offset);
      await expect(banner).toHaveAttribute('aria-hidden', String(!visible));
    }
  }
  await page.locator('#founder').evaluate(el => window.scrollTo({ top: el.offsetTop, behavior: 'instant' }));
  await page.reload();
  await expect(banner).toBeVisible();
  await banner.getByRole('link', { name: 'Apply Black' }).click();
  await expect(page).toHaveURL(/\/apply\/$/);
});

test('floating banner stays painted through its exit and survives a reversed exit', async ({ browser, baseURL }, testInfo) => {
  const mobile = testInfo.project.name === 'mobile';
  const context = await browser.newContext(mobile ? { ...devices['iPhone 11'] } : { viewport: { width: 1920, height: 1080 } });
  const page = await context.newPage();
  try {
    await page.goto(baseURL);
    await page.evaluate(() => document.fonts.ready);
    const banner = page.locator('.floating-cta');
    const scrollTo = id => page.locator('#' + id).evaluate(section => {
      const scroller = document.documentElement.classList.contains('contained-scroll') ? document.querySelector('.page-viewport') : window;
      const top = (scroller === window ? scrollY : scroller.scrollTop) + section.getBoundingClientRect().top;
      scroller.scrollTo({ top, behavior: 'instant' });
    });
    await scrollTo('founder');
    await expect(banner).toHaveAttribute('data-visible', 'true');
    await expect.poll(() => banner.evaluate(el => el.getAnimations().length)).toBe(0);
    const restingTop = await banner.evaluate(el => el.getBoundingClientRect().top);
    await scrollTo('top');
    await expect(banner).toHaveAttribute('data-visible', 'false');
    const exiting = await banner.evaluate(el => {
      const animation = el.getAnimations().find(animation => animation.transitionProperty === 'transform');
      if (!animation) throw new Error('The exit must animate its transform');
      animation.pause();
      animation.currentTime = 160;
      const midway = { top: el.getBoundingClientRect().top, visibility: getComputedStyle(el).visibility, opacity: getComputedStyle(el).opacity, inert: el.inert, viewport: innerHeight };
      // Sample and finish atomically: a paused test animation must not race
      // the real-time cleanup fallback on a busy browser worker.
      animation.finish();
      return midway;
    });
    expect(exiting.top).toBeGreaterThan(restingTop);
    expect(exiting.top).toBeLessThan(exiting.viewport);
    expect(exiting.visibility).toBe('visible');
    expect(exiting.opacity).toBe('1');
    expect(exiting.inert).toBe(true);
    await expect(banner).toBeHidden();
    expect(await banner.evaluate(el => el.getBoundingClientRect().top >= innerHeight)).toBe(true);
    await scrollTo('founder');
    await expect(banner).toHaveAttribute('data-visible', 'true');
    await expect.poll(() => banner.evaluate(el => el.getAnimations().length)).toBe(0);
    await scrollTo('top');
    await expect(banner).toHaveAttribute('data-visible', 'false');
    await scrollTo('founder');
    await expect(banner).toHaveAttribute('data-visible', 'true');
    await page.waitForTimeout(450); // Outlast the canceled exit's cleanup timer.
    await expect(banner).toBeVisible();
    expect(await banner.evaluate(el => el.inert)).toBe(false);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await scrollTo('top');
    await expect(banner).toBeHidden();
    expect(await banner.evaluate(el => el.getAnimations().length)).toBe(0);
  } finally { await context.close(); }
});

test('hero fonts start loading before the stylesheet arrives and are reused', async ({ page, browser, baseURL }) => {
  const context = await browser.newContext({ viewport: page.viewportSize() });
  const fresh = await context.newPage();
  const fonts = [];
  fresh.on('request', request => {
    if (request.url().endsWith('.woff2')) fonts.push(request.url());
  });
  let releaseStyles;
  let stylesheetHeld = false;
  const gate = new Promise(resolve => { releaseStyles = resolve; });
  await fresh.route('**/*.css', async route => {
    stylesheetHeld = true;
    await gate;
    await route.continue();
  });
  const navigation = fresh.goto(baseURL, { waitUntil: 'load' });
  try {
    try {
      await expect.poll(() => stylesheetHeld).toBe(true);
      await expect.poll(() => fonts.length).toBe(3);
    } finally {
      releaseStyles();
      await navigation;
    }
    await fresh.evaluate(() => document.fonts.ready);
    expect(fonts).toHaveLength(3);
    expect(new Set(fonts).size).toBe(3);
    const preloaded = await fresh.locator('link[rel="preload"][as="font"]').evaluateAll(links => links.map(link => link.href));
    expect(new Set(fonts)).toEqual(new Set(preloaded));
    expect(fonts.some(url => /playfair-display-latin-wght-italic/.test(url))).toBe(true);
    expect(await fresh.evaluate(() => document.fonts.check('italic 400 72px "Playfair Display Variable"'))).toBe(true);
  } finally {
    await context.close();
  }
});

test('header monograms render on cold visits and navigation without an SVG request or JavaScript', async ({ browser, baseURL }, testInfo) => {
  const context = await browser.newContext({ viewport: testInfo.project.use.viewport, javaScriptEnabled: false });
  try {
    const requests = [];
    // Routing disables HTTP cache, so a warm logo cache cannot conceal a late fetch.
    await context.route('**/*', route => {
      if (route.request().url().includes('Swan-Academy-Monogram-White-Master.svg')) {
        requests.push(route.request().url());
        return route.abort();
      }
      return route.continue();
    });
    const page = await context.newPage();
    const master = readFileSync(new URL('../public/assets/Swan-Academy-Monogram-White-Master.svg', import.meta.url), 'utf8');
    const verifyMark = async () => {
      const result = await page.locator('header .brand-monogram').evaluate(async (el, master) => {
        const css = getComputedStyle(el);
        const url = css.maskImage.slice(5, -2);
        const image = new Image();
        image.src = url;
        await image.decode();
        const shape = text => {
          const svg = new DOMParser().parseFromString(text, 'image/svg+xml');
          return {
            viewBox: svg.documentElement.getAttribute('viewBox'),
            paths: [...svg.querySelectorAll('path')].map(p => p.getAttribute('d')),
            transforms: [...svg.querySelectorAll('[transform]')].map(p => p.getAttribute('transform')),
          };
        };
        return {
          inline: url.startsWith('data:image/svg+xml,'),
          artworkMatches: JSON.stringify(shape(decodeURIComponent(url.slice(url.indexOf(',') + 1)))) === JSON.stringify(shape(master)),
          imageWidth: image.naturalWidth,
          width: el.getBoundingClientRect().width,
          color: css.backgroundColor,
        };
      }, master);
      expect(result.inline).toBe(true);
      expect(result.artworkMatches).toBe(true);
      expect(result.imageWidth).toBeGreaterThan(0);
      expect(result.width).toBe(testInfo.project.name === 'mobile' ? 32 : 40);
      expect(result.color).toBe('rgb(244, 239, 230)');
    };
    await page.goto(baseURL, { waitUntil: 'domcontentloaded' });
    await verifyMark();
    await page.locator('#top a[href="./apply/"]').click();
    await page.waitForURL('**/apply/');
    await verifyMark();
    for (const route of ['status/', 'checkout/', 'apply/']) {
      await page.goto(new URL(route, baseURL.endsWith('/') ? baseURL : baseURL + '/').href, { waitUntil: 'domcontentloaded' });
      await verifyMark();
    }
    expect(requests).toEqual([]);
  } finally { await context.close(); }
});

test('every website photo decodes locally with the Whop host unavailable', async ({ page }) => {
  const externalPhotoRequests = [];
  await page.route('https://swanacademy.whop.site/**', route => {
    externalPhotoRequests.push(route.request().url());
    return route.abort();
  });
  await page.reload({ waitUntil: 'domcontentloaded' });
  const photos = await page.locator('img').evaluateAll(async images => {
    images.forEach(image => { image.loading = 'eager'; });
    await Promise.all(images.map(image => image.decode()));
    return images.map(image => ({ local: new URL(image.currentSrc).origin === location.origin, width: image.naturalWidth, height: image.naturalHeight }));
  });
  expect(photos.every(photo => photo.local && photo.width > 0 && photo.height > 0)).toBe(true);
  expect(externalPhotoRequests).toEqual([]);
});

test('local branding and both fonts load without JavaScript errors', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.evaluate(() => document.fonts.ready);
  expect(await page.locator('.brand-monogram').first().evaluate(async el => {
    const image = new Image();
    image.src = getComputedStyle(el).maskImage.slice(5, -2);
    await image.decode();
    return image.naturalWidth > 0;
  })).toBe(true);
  expect(await page.evaluate(() => document.fonts.check('16px "Inter Variable"'))).toBe(true);
  expect(await page.evaluate(() => document.fonts.check('16px "Playfair Display Variable"'))).toBe(true);
  expect(errors).toEqual([]);
});
