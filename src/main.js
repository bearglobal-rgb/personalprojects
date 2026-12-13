import { getPageScrollTop, scrollPageTo, pageScroller } from './page-scroll.js';
import { initFloatingCta } from './floating-cta.js';
import { initFreeSystemSignup } from './free-system-signup.js';

const attribution = document.querySelector('.hero-attribution');
const founder = attribution.firstElementChild;
const role = attribution.lastElementChild;
function updateAttributionDot() {
  attribution.dataset.singleLine = String(founder.offsetTop === role.offsetTop);
  const center = (founder.offsetLeft + founder.offsetWidth + role.offsetLeft) / 2;
  attribution.style.setProperty('--hero-dot-x', center + 'px');
}
const attributionObserver = new ResizeObserver(updateAttributionDot);
for (const element of [attribution, founder, role]) attributionObserver.observe(element);
updateAttributionDot();

const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const system = document.querySelector('[data-timeline="system"]');
const origin = document.querySelector('[data-timeline="origin"]');
const originFill = origin.querySelector('[data-progress]');
const originChapters = Array.from(origin.querySelectorAll('.origin-chapter'));
const compactOrigin = window.matchMedia('(max-width: 1023px)');
const stickyOriginProgress = CSS.supports('position: sticky') && CSS.supports('overflow: clip');
origin.dataset.stickyProgress = String(stickyOriginProgress);
const protocols = Array.from(system.querySelectorAll(':scope > ol > li'));
const phaseLinks = Array.from(document.querySelectorAll('.phase-link'));
const phases = [0, 3, 5, 6, 8];
const compactSystem = window.matchMedia('(max-width: 1023px)');
const desktopSystem = window.matchMedia('(min-width: 64rem) and (pointer: fine)');
const systemIntro = document.querySelector('.system-intro');
const finalCard = protocols.at(-1).querySelector('article');
const phaseLabels = protocols.map(item => item.querySelector('.step-phase-label'));
let activeIndex = null;
let activePhase = null;
// A return to the mobile phase list is a selection, not a reading position.
let returnedPhase = null;
let framePending = false;
function setActive(index, phase = phases.findLastIndex(start => index >= start)) {
  if (index === activeIndex && phase === activePhase) return;
  activeIndex = index;
  activePhase = phase;
  protocols.forEach((item, i) => {
    const active = i === index;
    item.dataset.active = String(active);
    const button = item.querySelector('button');
    if (active) button.setAttribute('aria-current', 'step');
    else button.removeAttribute('aria-current');
    phaseLabels[i].disabled = !compactSystem.matches || !active;
  });
  phaseLinks.forEach((link, i) => {
    if (i === phase) link.setAttribute('aria-current', 'step');
    else link.removeAttribute('aria-current');
  });
}

// Keep the native sticky column in place until the final card reaches
// the viewport center. The highlight itself still changes halfway to it.
function measureSystemEnd() {
  const grid = system.parentElement;
  if (!desktopSystem.matches) {
    grid.style.removeProperty('--system-extension');
    return;
  }
  const stickyBottom = parseFloat(getComputedStyle(systemIntro).top) + systemIntro.getBoundingClientRect().height;
  const last = finalCard.getBoundingClientRect();
  const remaining = system.getBoundingClientRect().bottom - (last.top + last.height / 2);
  const extension = Math.max(0, stickyBottom - (innerHeight / 2 + remaining));
  grid.style.setProperty('--system-extension', `${extension}px`);
}

const systemSize = new ResizeObserver(measureSystemEnd);
systemSize.observe(systemIntro);
systemSize.observe(finalCard);
window.addEventListener('resize', measureSystemEnd);
desktopSystem.addEventListener('change', () => {
  measureSystemEnd();
  scheduleUpdate();
});
measureSystemEnd();

function updateOrigin(inset, activationY) {
  const rect = origin.getBoundingClientRect();
  const trackLength = Math.max(1, rect.height - inset * 2);
  const target = clamp((activationY - rect.top - inset) / trackLength);
  origin.dataset.progress = target.toFixed(4);
  // Native sticky geometry paints the line on every screen size, independent
  // of animation-frame timing. Older browsers track directly without easing.
  if (!stickyOriginProgress) originFill.style.transform = `scaleY(${target})`;
}

function update() {
  framePending = false;
  const activationY = window.innerHeight * .5;
  const originInset = compactOrigin.matches ? 16 : 32;
  updateOrigin(originInset, activationY);
  originChapters.forEach(chapter => {
    chapter.dataset.reached = String(chapter.getBoundingClientRect().top + originInset <= activationY);
  });

  let nearest = 0;
  let previousCenter;
  for (const [index, item] of protocols.entries()) {
    const card = item.querySelector('article').getBoundingClientRect();
    const center = card.top + card.height / 2;
    if (index > 0) {
      const distance = center - previousCenter;
      let threshold = previousCenter + distance * .5;
      if (index === 1 && systemIntro.getBoundingClientRect().right <= card.left) {
        // In two columns, add a small viewport-relative scroll distance,
        // capped at 3% of the card interval on tall screens.
        threshold = previousCenter + distance * .74 + Math.min(innerHeight * .0075, distance * .03);
      }
      if (activationY <= threshold) break;
      nearest = index;
    }
    previousCenter = center;
  }
  if (returnedPhase !== null) setActive(-1, returnedPhase);
  else setActive(nearest);
}

function scheduleUpdate() {
  if (framePending) return;
  framePending = true;
  requestAnimationFrame(update);
}

function showProtocol(index) {
  returnedPhase = null;
  setActive(index);
  const card = protocols[index].querySelector('article').getBoundingClientRect();
  scrollPageTo({
    top: getPageScrollTop() + card.top + card.height / 2 - innerHeight / 2,
    behavior: reduceMotion.matches ? 'instant' : 'smooth',
  });
}

phaseLinks.forEach((link, phase) => {
  link.id = `system-phase-${phase + 1}`;
  link.addEventListener('click', event => {
    event.preventDefault();
    showProtocol(phases[phase]);
    if (compactSystem.matches) protocols[phases[phase]].querySelector('button').focus({ preventScroll: true });
  });
});

protocols.forEach((item, index) => {
  const button = item.querySelector('button');
  const card = item.querySelector('article');
  button.setAttribute('aria-label', `Step ${index + 1}: ${card.querySelector('h3').textContent}`);
  button.addEventListener('click', () => showProtocol(index));
  const phase = phases.findLastIndex(start => index >= start);
  const label = phaseLabels[index];
  label.setAttribute('aria-label', `Back to ${label.textContent} in the phase list`);
  label.setAttribute('aria-controls', phaseLinks[phase].id);
  label.addEventListener('click', () => {
    if (!compactSystem.matches || index !== activeIndex) return;
    returnedPhase = phase;
    setActive(-1, phase);
    const link = phaseLinks[phase];
    const nav = link.parentElement.getBoundingClientRect();
    const headerBottom = document.querySelector('.site-header').getBoundingClientRect().bottom;
    // Show the whole list where possible; keep the selected row visible on short screens.
    const offset = Math.max(nav.top - headerBottom - 20, link.getBoundingClientRect().bottom - innerHeight + 20);
    link.focus({ preventScroll: true });
    scrollPageTo({ top: getPageScrollTop() + offset, behavior: reduceMotion.matches ? 'instant' : 'smooth' });
  });
});

function resumeSystemReading() {
  if (returnedPhase === null) return;
  returnedPhase = null;
  // Stop an unfinished return animation before the visitor takes over scrolling.
  scrollPageTo({ top: getPageScrollTop(), behavior: 'instant' });
  scheduleUpdate();
}

// Programmatic scrolling and Safari viewport changes must not release the selection.
let touchStart = null;
window.addEventListener('touchstart', event => {
  const touch = event.touches[0];
  touchStart = touch ? { x: touch.clientX, y: touch.clientY } : null;
}, { passive: true });
window.addEventListener('touchmove', event => {
  if (!touchStart || !event.touches[0]) return;
  const dx = event.touches[0].clientX - touchStart.x;
  const dy = event.touches[0].clientY - touchStart.y;
  if (Math.abs(dy) > 6 && Math.abs(dy) > Math.abs(dx)) resumeSystemReading();
}, { passive: true });
window.addEventListener('wheel', event => {
  if (event.deltaY && !event.ctrlKey) resumeSystemReading();
}, { passive: true });
window.addEventListener('keydown', event => {
  if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
  if (event.target.closest('input, textarea, select, button, [contenteditable="true"]')) return;
  if (['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End', ' '].includes(event.key)) resumeSystemReading();
});
compactSystem.addEventListener('change', () => {
  returnedPhase = null;
  activeIndex = null;
  scheduleUpdate();
});

pageScroller.addEventListener('scroll', scheduleUpdate, { passive: true });
window.addEventListener('resize', scheduleUpdate);
window.addEventListener('pageshow', scheduleUpdate);
reduceMotion.addEventListener('change', scheduleUpdate);
document.fonts.ready.then(scheduleUpdate);
const resizeObserver = new ResizeObserver(scheduleUpdate);
resizeObserver.observe(system);
resizeObserver.observe(origin);
update();

const rooms = document.querySelector('.rooms-carousel');
const roomCards = Array.from(rooms.children);
const roomControls = document.querySelector('.rooms-controls');
const roomDots = Array.from(roomControls.querySelectorAll('[data-rooms-slide]'));
const previousRoom = roomControls.querySelector('[data-rooms-prev]');
const nextRoom = roomControls.querySelector('[data-rooms-next]');
const compactRooms = window.matchMedia('(max-width: 1023px)');
let currentRoom = null;
let roomFramePending = false;

function updateRoomControls() {
  roomFramePending = false;
  if (!compactRooms.matches) return;
  const left = rooms.scrollLeft;
  const stride = roomCards[1].offsetLeft - roomCards[0].offsetLeft;
  if (!stride) return;
  const last = roomCards.length - 1;
  const nearest = left >= rooms.scrollWidth - rooms.clientWidth - 1
    ? last
    : clamp(Math.round(left / stride), 0, last);
  if (nearest === currentRoom) return;
  currentRoom = nearest;
  roomDots.forEach((dot, index) => {
    if (index === currentRoom) dot.setAttribute('aria-current', 'true');
    else dot.removeAttribute('aria-current');
  });
  previousRoom.disabled = currentRoom === 0;
  nextRoom.disabled = currentRoom === roomCards.length - 1;
}

function scheduleRoomUpdate() {
  if (roomFramePending) return;
  roomFramePending = true;
  requestAnimationFrame(updateRoomControls);
}

function showRoom(index) {
  const target = roomCards[clamp(index, 0, roomCards.length - 1)];
  rooms.scrollTo({
    left: target.offsetLeft - roomCards[0].offsetLeft,
    behavior: reduceMotion.matches ? 'instant' : 'smooth',
  });
}

function syncRoomLayout() {
  roomControls.hidden = !compactRooms.matches;
  if (compactRooms.matches) {
    rooms.tabIndex = 0;
    rooms.setAttribute('role', 'region');
    rooms.setAttribute('aria-roledescription', 'carousel');
  } else {
    rooms.removeAttribute('tabindex');
    rooms.removeAttribute('role');
    rooms.removeAttribute('aria-roledescription');
    rooms.scrollLeft = 0;
  }
  scheduleRoomUpdate();
}

previousRoom.addEventListener('click', () => showRoom(currentRoom - 1));
nextRoom.addEventListener('click', () => showRoom(currentRoom + 1));
roomDots.forEach((dot, index) => dot.addEventListener('click', () => showRoom(index)));
rooms.addEventListener('scroll', scheduleRoomUpdate, { passive: true });
rooms.addEventListener('keydown', event => {
  if (!compactRooms.matches || event.target !== rooms) return;
  const destinations = { ArrowLeft: currentRoom - 1, ArrowRight: currentRoom + 1, Home: 0, End: roomCards.length - 1 };
  if (!(event.key in destinations)) return;
  event.preventDefault();
  showRoom(destinations[event.key]);
});
compactRooms.addEventListener('change', syncRoomLayout);
new ResizeObserver(scheduleRoomUpdate).observe(rooms);
syncRoomLayout();
initFreeSystemSignup();
initFloatingCta();
