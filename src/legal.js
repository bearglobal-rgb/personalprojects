import { pageScroller, getPageScrollTop, getPageScrollHeight } from './page-scroll.js';

const nav = document.querySelector('.legal-nav');
const toggle = nav.querySelector('button');
const links = Array.from(nav.querySelectorAll('a'));
const article = document.querySelector('.policy-copy');
const headings = links.map(link => document.getElementById(link.hash.slice(1)).querySelector('h2'));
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

const fragmentIndex = () => links.findIndex(link => link.hash === location.hash);
let requested = fragmentIndex();
let landed = false;
let current;
let wasAtEnd = false;

// Use the same reading line in either direction, one fifth of the way into
// the unobscured area. Keep it inside even the shortest anchored section.
function readingIndex(positions, marker, height, scrollTop, maxScroll) {
  if (scrollTop <= 0) return 0;
  if (scrollTop >= maxScroll - 1) return links.length - 1;
  const available = height - marker;
  const gaps = positions.slice(1).map((top, i) => top - positions[i]);
  const line = marker + Math.min(available / 5, Math.min(...gaps) * 0.8);

  // Tall windows can leave several headings below the line even at the
  // bottom. Share the remaining travel after the last reachable anchor.
  const remaining = maxScroll - scrollTop;
  const lastReachable = positions.findLastIndex(top => top <= marker + remaining);
  const travel = lastReachable < 0 ? maxScroll : remaining + marker - positions[lastReachable];
  const count = links.length - 1 - lastReachable;
  const interval = Math.min(available / 10, travel / Math.max(1, count));
  return Math.max(0, positions.findLastIndex((top, index) =>
    top <= line || remaining <= (links.length - 1 - index) * interval
  ));
}

function placeIndicator() {
  if (!current || getComputedStyle(nav).position !== 'sticky') return;
  const rect = current.getBoundingClientRect();
  const top = rect.top - nav.getBoundingClientRect().top + nav.scrollTop;
  indicator.style.transform = 'translateY(' + top + 'px)';
  indicator.style.height = rect.height + 'px';
  // Insert at the initial position so only subsequent changes animate.
  if (!indicator.isConnected) nav.append(indicator);

  // Move only the sidebar's scrollport, never the document or keyboard focus.
  if (nav.scrollHeight > nav.clientHeight && !nav.matches(':focus-within')) {
    if (top < nav.scrollTop) nav.scrollTop = top;
    else if (top + rect.height > nav.scrollTop + nav.clientHeight) {
      nav.scrollTop = top + rect.height - nav.clientHeight;
    }
  }
}

function updateSection() {
  const inset = pageScroller === window ? 0 : parseFloat(getComputedStyle(pageScroller).paddingTop);
  const style = getComputedStyle(nav);
  const desktop = style.position === 'sticky';
  const marker = parseFloat(style.top) + inset;
  const height = pageScroller === window ? innerHeight : pageScroller.clientHeight;
  const scrollTop = getPageScrollTop();
  const maxScroll = getPageScrollHeight() - height;
  const atEnd = scrollTop >= maxScroll - 1;
  const positions = headings.map(heading => heading.getBoundingClientRect().top);

  // An explicit fragment can share its landing position with the last
  // section. Honor that choice only while the reader remains there.
  const clamped = atEnd && positions[requested] >= marker - 1;
  let index;
  if (desktop) {
    const onTarget = clamped || Math.abs(positions[requested] - marker) <= 1;
    if (landed && !onTarget) requested = -1;
    landed = onTarget;
    index = requested >= 0 ? requested : readingIndex(positions, marker, height, scrollTop, maxScroll);
  } else {
    if (wasAtEnd && !atEnd) requested = -1;
    index = atEnd ? (clamped ? requested : links.length - 1)
      : Math.max(0, positions.findLastIndex(top => top <= marker + 1));
  }
  wasAtEnd = atEnd;

  // As the footer comes into view, keep the scrollable sidebar below the fade.
  const bottom = article.getBoundingClientRect().bottom;
  const room = desktop && bottom < height ? Math.max(88, Math.floor(bottom - marker)) + 'px' : '';
  if (nav.style.getPropertyValue('--article-room') !== room) nav.style.setProperty('--article-room', room);
  if (current !== links[index]) {
    current?.removeAttribute('aria-current');
    current = links[index];
    current.setAttribute('aria-current', 'location');
    placeIndicator();
  }
}

// Collapse before native fragment navigation measures the destination.
// For desktop jumps, go directly to the requested label during smooth scroll.
let clickedHash;
nav.addEventListener('click', event => {
  const link = event.target.closest('a');
  if (!link || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  toggle.setAttribute('aria-expanded', 'false');
  requested = links.indexOf(link);
  landed = false;
  clickedHash = getComputedStyle(nav).position === 'sticky' && location.hash !== link.hash ? link.hash : null;
  updateSection();
});

window.addEventListener('hashchange', () => {
  toggle.setAttribute('aria-expanded', 'false');
  requested = fragmentIndex();
  landed = false;
  // History traversal and the compact menu may restore a former offset.
  // Don't start a second scroll for a native desktop link click.
  if (clickedHash !== location.hash) {
    document.getElementById(location.hash.slice(1) || 'top')?.scrollIntoView({ block: 'start' });
  }
  clickedHash = null;
  updateSection();
});

function resumeReading() {
  if (requested >= 0 && getComputedStyle(nav).position === 'sticky') requested = -1;
}
for (const type of ['wheel', 'touchstart', 'pointerdown', 'keydown']) {
  window.addEventListener(type, resumeReading, { passive: true });
}
pageScroller.addEventListener('scroll', updateSection, { passive: true });
window.addEventListener('resize', () => {
  resumeReading();
  updateSection();
});
new ResizeObserver(updateSection).observe(document.querySelector('.legal-layout'));
const geometry = new ResizeObserver(placeIndicator);
geometry.observe(nav);
links.forEach(link => geometry.observe(link));
updateSection();
