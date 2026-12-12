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
let destination = -1;
let landedScroll = null;
let clickedHash;
let current;
let frame;
let desktop;
let marker;
let midpoint;

// The fixed gradient extends beyond the monogram. Measure its real edge,
// including any safe area, independently of the sticky sidebar's position.
function measureViewport() {
  const style = getComputedStyle(nav);
  const scrollStyle = getComputedStyle(scroller);
  desktop = style.position === 'sticky';
  marker = parseFloat(style.top) + (pageScroller === window ? 0 : parseFloat(scrollStyle.paddingTop));
  const fade = parseFloat(getComputedStyle(document.body, '::before').height);
  midpoint = (fade + scroller.clientHeight) / 2;
  layout.style.setProperty('--anchor-margin', (midpoint - parseFloat(scrollStyle.scrollPaddingTop)) + 'px');
}

function indexAtOffset(tops, line, scroll, end) {
  if (scroll <= 0) return 0;
  if (scroll >= end - 1) return tops.length - 1;
  return Math.max(0, tops.findLastIndex(top => top <= line + 0.5));
}

// Keep the indicator independent of the highlighted label. Every frame
// samples the two real links bracketing the reading line, including wraps.
function indicatorPosition(tops, scroll, end) {
  const anchors = tops.map(top => scroll + top - midpoint);
  const last = anchors.length - 1;
  let position = scroll;

  // The line may already be past the first heading at scroll zero, or
  // never reach the last. Fit only the clipped edge segments to the page.
  const firstVisible = anchors.find(y => y > 0 && y < end);
  const lastVisible = anchors.findLast(y => y > 0 && y < end);
  if (firstVisible === undefined) {
    position = anchors[0] + (anchors[last] - anchors[0]) * scroll / Math.max(1, end);
  } else if (anchors[0] < 0 && scroll < firstVisible) {
    position = anchors[0] + (firstVisible - anchors[0]) * scroll / firstVisible;
  } else if (anchors[last] > end && scroll > lastVisible) {
    position = lastVisible + (anchors[last] - lastVisible) * (scroll - lastVisible) / (end - lastVisible);
  }

  const i = Math.max(0, anchors.findLastIndex(y => y <= position));
  const j = Math.min(i + 1, last);
  const fraction = i === j ? 0 : Math.max(0, (position - anchors[i]) / (anchors[j] - anchors[i]));
  return { i, j, fraction };
}

function placeIndicator(tops, scroll, end) {
  // Reduced motion keeps the original discrete steps, also driven only by scroll.
  const { i, j, fraction } = indicatorPosition(tops, scroll, end);
  const step = reducedMotion.matches ? indexAtOffset(tops, midpoint, scroll, end) : null;
  const start = links[step ?? i].getBoundingClientRect();
  const finish = step === null ? links[j].getBoundingClientRect() : start;
  const origin = nav.getBoundingClientRect().top - nav.scrollTop;
  const top = start.top - origin + (finish.top - start.top) * fraction;
  const height = start.height + (finish.height - start.height) * fraction;
  indicator.style.transform = 'translateY(' + top + 'px)';
  indicator.style.height = height + 'px';
  if (!indicator.isConnected) nav.append(indicator);

  // Keep the indicator visible within short sidebars without scrolling the page.
  if (nav.scrollHeight > nav.clientHeight && !nav.matches(':focus-within')) {
    if (top < nav.scrollTop) nav.scrollTop = Math.floor(top);
    else if (top + height > nav.scrollTop + nav.clientHeight) {
      nav.scrollTop = Math.ceil(top + height - nav.clientHeight);
    }
  }
}

function desktopIndex(scroll, end) {
  if (scroll <= 0) return 0;
  if (end - scroll < 1) return numbers.length - 1;
  // Both rectangles use viewport coordinates, including sticky positioning
  // and any internal sidebar scroll. A fast frame can cross several numbers.
  const bar = indicator.getBoundingClientRect();
  const center = (bar.top + bar.bottom) / 2;
  return Math.max(0, numbers.findLastIndex(number => {
    const rect = number.getBoundingClientRect();
    return (rect.top + rect.bottom) / 2 <= center;
  }));
}

function updateSection() {
  frame = 0;
  const height = scroller.clientHeight;
  const end = Math.max(0, getPageScrollHeight() - height);
  const scroll = Math.max(0, Math.min(getPageScrollTop(), end));
  const tops = headings.map(heading => heading.getBoundingClientRect().top);
  if (desktop) {
    const bottom = article.getBoundingClientRect().bottom;
    const room = bottom < height ? Math.max(88, Math.floor(bottom - marker)) + 'px' : '';
    if (nav.style.getPropertyValue('--article-room') !== room) nav.style.setProperty('--article-room', room);
    placeIndicator(tops, scroll, end);
  }
  let index = desktop ? desktopIndex(scroll, end) : indexAtOffset(tops, marker, scroll, end);

  // An explicit jump highlights its destination. Release it on the first
  // movement away from the landing point, even without an input event.
  if (landedScroll !== null && scroll !== landedScroll) resumeReading();
  if (destination >= 0) {
    const distance = tops[destination] - (desktop ? midpoint : marker);
    const clamped = (scroll <= 0 && distance < 0) || (scroll >= end - 1 && distance > 0);
    if (desktop || clamped) index = destination;
    if (clamped || (desktop && Math.abs(distance) <= 0.5)) landedScroll = scroll;
    else if (Math.abs(distance) <= 0.5) resumeReading();
  }

  highlight(index);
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
  destination = links.indexOf(link);
  clickedHash = desktop && location.hash !== link.hash ? link.hash : null;
  scheduleUpdate();
});

window.addEventListener('hashchange', () => {
  toggle.setAttribute('aria-expanded', 'false');
  if (clickedHash !== location.hash) {
    landedScroll = null;
    destination = fragmentIndex();
    document.getElementById(location.hash.slice(1) || 'top')?.scrollIntoView({ block: 'start' });
  }
  clickedHash = null;
  scheduleUpdate();
});

function resumeReading() {
  destination = -1;
  landedScroll = null;
}
for (const type of ['wheel', 'touchstart', 'pointerdown', 'keydown']) {
  window.addEventListener(type, () => {
    if (desktop && destination >= 0) resumeReading();
  }, { passive: true });
}
// On short screens the sidebar can scroll on its own. Read its new
// position without running the indicator's page-scroll positioning again.
nav.addEventListener('scroll', () => {
  if (!desktop || frame || destination >= 0) return;
  highlight(desktopIndex(getPageScrollTop(), getPageScrollHeight() - scroller.clientHeight));
}, { passive: true });
reducedMotion.addEventListener('change', scheduleUpdate);
pageScroller.addEventListener('scroll', scheduleUpdate, { passive: true });
window.addEventListener('resize', () => {
  resumeReading();
  measureViewport();
  scheduleUpdate();
});
const geometry = new ResizeObserver(scheduleUpdate);
geometry.observe(layout);
geometry.observe(nav);
links.forEach(link => geometry.observe(link));
measureViewport();
if (!desktop) destination = fragmentIndex();
scheduleUpdate();
