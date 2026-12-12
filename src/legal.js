import { pageScroller, getPageScrollTop, getPageScrollHeight } from './page-scroll.js';

const nav = document.querySelector('.legal-nav');
const toggle = nav.querySelector('button');
const links = Array.from(nav.querySelectorAll('a'));
const article = document.querySelector('.policy-copy');
const headings = links.map(link => document.getElementById(link.hash.slice(1)).querySelector('h2'));

toggle.addEventListener('click', () => {
  toggle.setAttribute('aria-expanded', String(toggle.getAttribute('aria-expanded') !== 'true'));
});
nav.addEventListener('keydown', event => {
  if (event.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') {
    toggle.setAttribute('aria-expanded', 'false');
    toggle.focus();
  }
});

// Collapse before native fragment navigation measures the destination.
nav.addEventListener('click', event => {
  const link = event.target.closest('a');
  if (!link || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  toggle.setAttribute('aria-expanded', 'false');
  requested = links.indexOf(link);
  if (link.hash === location.hash) updateSection();
});

let current;
let requested = links.findIndex(link => link.hash === location.hash);
let wasAtEnd = false;
function updateSection() {
  const inset = pageScroller === window ? 0 : parseFloat(getComputedStyle(pageScroller).paddingTop);
  const style = getComputedStyle(nav);
  const marker = parseFloat(style.top) + inset;
  const height = pageScroller === window ? innerHeight : pageScroller.clientHeight;
  const atEnd = getPageScrollTop() + height >= getPageScrollHeight() - 1;
  const positions = headings.map(heading => heading.getBoundingClientRect().top);
  let index = positions.findLastIndex(top => top <= marker + 1);

  // Tall windows can clamp more than one fragment to the same final scroll
  // position. Honor an explicit jump there only until the reader scrolls away.
  if (wasAtEnd && !atEnd) requested = -1;
  wasAtEnd = atEnd;
  if (atEnd) {
    index = positions[requested] >= marker - 1 ? requested : headings.length - 1;
  }
  const active = links[Math.max(0, index)];
  // As the footer comes into view, keep the scrollable sidebar below the fade.
  const bottom = article.getBoundingClientRect().bottom;
  const room = style.position === 'sticky' && bottom < height
    ? Math.max(88, Math.floor(bottom - marker)) + 'px' : '';
  const resized = nav.style.getPropertyValue('--article-room') !== room;
  if (resized) nav.style.setProperty('--article-room', room);
  if (current !== active) {
    current?.removeAttribute('aria-current');
    active.setAttribute('aria-current', 'location');
    current = active;
  } else if (!resized) return;

  // Move only the sidebar's scrollport, never the document or keyboard focus.
  if (nav.scrollHeight > nav.clientHeight && !nav.matches(':focus-within')) {
    const top = active.offsetTop;
    if (top < nav.scrollTop) nav.scrollTop = top;
    else if (top + active.offsetHeight > nav.scrollTop + nav.clientHeight) {
      nav.scrollTop = top + active.offsetHeight - nav.clientHeight;
    }
  }
}

// History traversal can restore the expanded menu's former scroll offset
// or leave the inner scrollport untouched. Resolve the fragment after collapse.
window.addEventListener('hashchange', () => {
  toggle.setAttribute('aria-expanded', 'false');
  requested = links.findIndex(link => link.hash === location.hash);
  const target = document.getElementById(location.hash.slice(1) || 'top');
  target?.scrollIntoView({ block: 'start' });
  updateSection();
});
pageScroller.addEventListener('scroll', updateSection, { passive: true });
window.addEventListener('resize', updateSection);
new ResizeObserver(updateSection).observe(document.querySelector('.legal-layout'));
updateSection();
