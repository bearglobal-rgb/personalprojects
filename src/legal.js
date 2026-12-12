import { pageScroller, getPageScrollTop, getPageScrollHeight } from './page-scroll.js';

const nav = document.querySelector('.legal-nav');
const toggle = nav.querySelector('button');
const links = Array.from(nav.querySelectorAll('a'));
const article = document.querySelector('.policy-copy');
const headings = links.map(link => document.getElementById(link.hash.slice(1)).querySelector('h2'));
// Measure just the number on the first line, even if the heading wraps.
// Ranges follow font and layout changes without adding markup.
const numbers = headings.map(heading => {
  const text = heading.firstChild;
  const range = document.createRange();
  range.setStart(text, 0);
  range.setEnd(text, text.data.indexOf('.'));
  return range;
});
const indicator = document.createElement('span');
indicator.className = 'legal-indicator';
indicator.setAttribute('aria-hidden', 'true');

toggle.addEventListener('click', () => {
  toggle.setAttribute('aria-expanded', String(toggle.getAttribute('aria-expanded') !== 'true'));
});
nav.addEventListener('keydown', event => {
  if (event.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') {
    toggle.setAttribute('aria-expanded', 'false');
    toggle.focus();
  }
});

const layout = document.querySelector('.legal-layout');
const scroller = pageScroller === window ? document.documentElement : pageScroller;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const fragmentIndex = () => links.findIndex(link => link.hash === location.hash);
let track;
let dirty = true;
let marker;
let desktop;
let frame;
let current;
let clickedHash;
let destination = -1;
let landedScroll = null;

// A point contains the page scroll x, the row center y in sidebar content
// coordinates, and the first-line center in document coordinates.
function measureTrack(scroll, end, padding) {
  // Measure the normal sticky sidebar, before the footer limits its height.
  nav.style.removeProperty('--article-room');
  const origin = nav.getBoundingClientRect().top - nav.scrollTop;
  const stickyStart = article.getBoundingClientRect().top + scroll - marker;
  const overflow = nav.scrollHeight - nav.clientHeight;
  const points = links.map((link, i) => {
    const row = link.getBoundingClientRect();
    const number = numbers[i].getBoundingClientRect();
    return {
      y: row.top + row.height / 2 - origin,
      height: row.height,
      heading: scroll + number.top + number.height / 2,
      sectionTop: scroll + headings[i].parentElement.getBoundingClientRect().top,
      headingTop: scroll + headings[i].getBoundingClientRect().top,
    };
  });

  // Pan a short sidebar proportionally to the line's travel. This makes
  // every row's viewport center predictable from either scroll direction.
  const first = points[0];
  const last = points.at(-1);
  const pan = y => overflow * (y - first.y) / (last.y - first.y);
  for (const point of points) {
    const alignment = point.heading - (marker + point.y - pan(point.y));
    // Before sticking, rows and headings move together and cannot converge.
    point.x = alignment < stickyStart ? 0 : Math.round(alignment);
  }

  // In a very short window the first link and heading may start below
  // the fold. Let its fragment bring them into view at the sticky inset.
  if (stickyStart + marker + first.y + first.height / 2 > scroller.clientHeight) {
    first.x = Math.max(0, Math.round(stickyStart));
  }

  // Keep every reachable alignment. If several final headings cannot get
  // high enough, share the remaining travel in proportion to their gaps.
  const final = points.length - 1;
  if (last.x > end) {
    let from = final - 1;
    while (from > 0 && end - points[from].x < final - from) from--;
    const start = points[from].x;
    const span = last.x - start;
    for (let i = from + 1; i <= final; i++) {
      const fraction = (points[i].x - start) / span;
      points[i].x = Math.round(start + fraction * (end - start));
    }
  }

  // Monotone cubic Hermite slopes. Adjacent segments share one tangent,
  // bounded by their secants, so the center never overshoots or reverses.
  const speeds = points.slice(1).map((p, i) =>
    (p.y - points[i].y) / Math.max(1, p.x - points[i].x));
  points.forEach((point, i) => {
    const before = speeds[i - 1];
    const after = speeds[i];
    if (i === 0) point.speed = first.x ? 0 : after;
    else if (i === final) point.speed = 0;
    else point.speed = 2 * before * after / (before + after);

    // Native fragment links and history use exactly the same scroll targets.
    const heading = headings[i];
    heading.parentElement.style.setProperty('--anchor-margin', (point.sectionTop - point.x - padding) + 'px');
    heading.style.setProperty('--anchor-margin', (point.headingTop - point.x - padding) + 'px');
  });
  return { points, pan, end };
}

function renderTrack(scroll) {
  const { points, pan } = track;
  const index = scroll <= points[0].x ? 0 : points.findLastIndex(point => point.x <= scroll);
  const a = points[index];
  const b = points[index + 1];
  let center = a.y;
  let height = a.height;
  if (b && !reducedMotion.matches && scroll > a.x && b.x > a.x) {
    const span = b.x - a.x;
    const t = (scroll - a.x) / span;
    const blend = t * t * (3 - 2 * t);
    center += (b.y - a.y) * blend
      + span * t * (1 - t) * ((1 - t) * a.speed - t * b.speed);
    height += (b.height - a.height) * blend;
  }

  // Compensate for scrollTop pixel rounding so the visible line moves
  // continuously even while the sidebar itself scrolls in whole pixels.
  if (!nav.matches(':focus-within')) {
    const offset = Math.max(pan(center), center + height / 2 - nav.clientHeight);
    nav.scrollTop = offset;
    center += nav.scrollTop - offset;
  }
  // Let the browser use the rendered height, including subpixel rounding.
  indicator.style.transform = 'translateY(' + center + 'px) translateY(-50%)';
  indicator.style.height = height + 'px';
  if (!indicator.isConnected) nav.append(indicator);
  highlight(index);
}

function updateCompact(scroll, end) {
  const tops = headings.map(heading => heading.getBoundingClientRect().top);
  let index = Math.max(0, tops.findLastIndex(top => top <= marker + 0.5));
  if (scroll <= 0) index = 0;
  else if (scroll >= end - 1) index = tops.length - 1;
  if (landedScroll !== null && scroll !== landedScroll) resumeReading();
  if (destination >= 0) {
    const distance = tops[destination] - marker;
    const clamped = (scroll <= 0 && distance < 0) || (scroll >= end - 1 && distance > 0);
    if (clamped) {
      index = destination;
      landedScroll = scroll;
    } else if (Math.abs(distance) <= 0.5) resumeReading();
  }
  highlight(index);
}

function updateSection() {
  frame = 0;
  const height = scroller.clientHeight;
  const end = Math.max(0, getPageScrollHeight() - height);
  const scroll = Math.max(0, Math.min(getPageScrollTop(), end));
  if (dirty || (desktop && end !== track.end)) {
    dirty = false;
    const style = getComputedStyle(nav);
    const scrollStyle = getComputedStyle(scroller);
    desktop = style.position === 'sticky';
    marker = parseFloat(style.top) + (pageScroller === window ? 0 : parseFloat(scrollStyle.paddingTop));
    if (desktop) track = measureTrack(scroll, end, parseFloat(scrollStyle.scrollPaddingTop));
  }
  if (!desktop) return updateCompact(scroll, end);
  const bottom = article.getBoundingClientRect().bottom;
  const room = bottom < height ? Math.max(88, Math.floor(bottom - marker)) + 'px' : '';
  if (nav.style.getPropertyValue('--article-room') !== room) nav.style.setProperty('--article-room', room);
  renderTrack(scroll);
}

function highlight(index) {
  if (current !== links[index]) {
    current?.removeAttribute('aria-current');
    current = links[index];
    current.setAttribute('aria-current', 'location');
  }
}

function scheduleUpdate() {
  if (!frame) frame = requestAnimationFrame(updateSection);
}

nav.addEventListener('click', event => {
  const link = event.target.closest('a');
  if (!link || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  toggle.setAttribute('aria-expanded', 'false');
  landedScroll = null;
  if (!desktop) destination = links.indexOf(link);
  clickedHash = desktop && location.hash !== link.hash ? link.hash : null;
  scheduleUpdate();
});

window.addEventListener('hashchange', () => {
  toggle.setAttribute('aria-expanded', 'false');
  if (clickedHash !== location.hash) {
    landedScroll = null;
    if (!desktop) destination = fragmentIndex();
    document.getElementById(location.hash.slice(1) || 'top')?.scrollIntoView({ block: 'start' });
  }
  clickedHash = null;
  scheduleUpdate();
});

function resumeReading() {
  destination = -1;
  landedScroll = null;
}

function invalidateGeometry() {
  dirty = true;
  scheduleUpdate();
}
reducedMotion.addEventListener('change', scheduleUpdate);
pageScroller.addEventListener('scroll', scheduleUpdate, { passive: true });
window.addEventListener('resize', () => {
  resumeReading();
  invalidateGeometry();
});
const geometry = new ResizeObserver(invalidateGeometry);
[layout, article, ...article.children, ...links].forEach(element => geometry.observe(element));
document.fonts.addEventListener('loadingdone', invalidateGeometry);
updateSection();
if (!desktop) destination = fragmentIndex();
