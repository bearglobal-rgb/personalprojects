// Preview only: answers live in the form controls for this visit.
const form = document.querySelector('#black-application-form');
form.addEventListener('submit', event => event.preventDefault());

if (import.meta.env.DEV) {
  const previewLink = document.createElement('a');
  previewLink.className = 'application-status-preview-link';
  previewLink.href = '../status/?preview=received';
  previewLink.textContent = 'Preview the status page →';
  document.querySelector('.application-preview').append(previewLink);
}

const intro = document.querySelector('.application-intro');
function fitIntroduction() {
  const available = window.visualViewport?.height ?? window.innerHeight;
  const top = parseFloat(getComputedStyle(intro).top);
  intro.toggleAttribute('data-fits', intro.offsetHeight + top + 16 <= available);
}
new ResizeObserver(fitIntroduction).observe(intro);
window.addEventListener('resize', fitIntroduction);
window.visualViewport?.addEventListener('resize', fitIntroduction);
fitIntroduction();

// Keep the native select as the form value, validity source and no-script fallback.
const select = form.elements.dailyTime;
const label = select.labels[0];
const trigger = document.createElement('button');
trigger.type = 'button';
trigger.className = 'availability-trigger';
trigger.dataset.placeholder = select.options[0].text;
const displayedValue = document.createElement('span');
trigger.append(displayedValue);
trigger.id = 'availability-trigger';
trigger.setAttribute('role', 'combobox');
trigger.setAttribute('aria-haspopup', 'listbox');
trigger.setAttribute('aria-expanded', 'false');
trigger.setAttribute('aria-required', 'true');
label.id = 'availability-label';
label.htmlFor = trigger.id;
trigger.setAttribute('aria-labelledby', label.id);

const list = document.createElement('div');
// Keep dismissal and keyboard navigation with the combobox in both rendering modes.
const usePopover = typeof list.showPopover === 'function' && typeof list.hidePopover === 'function';
if (usePopover) list.popover = 'manual';
list.className = 'availability-list';
list.id = 'availability-options';
list.setAttribute('role', 'listbox');
list.setAttribute('aria-labelledby', label.id);
list.inert = true;
trigger.setAttribute('aria-controls', list.id);
const choices = Array.from(select.options).filter(option => option.value);
const items = choices.map((choice, index) => {
  const item = document.createElement('div');
  item.id = 'availability-option-' + index;
  item.setAttribute('role', 'option');
  item.textContent = choice.text;
  list.append(item);
  return item;
});
const error = document.createElement('p');
error.id = 'availability-error';
error.className = 'availability-error';
error.hidden = true;
select.after(trigger, error);
document.body.append(list);
select.hidden = true;

let active = -1;
let search = '';
let lastTyped = 0;
const isOpen = () => list.hasAttribute('data-open');

function reflectValue() {
  displayedValue.textContent = select.selectedOptions[0]?.text ?? select.options[0].text;
  items.forEach((item, index) => item.setAttribute('aria-selected', String(choices[index].selected)));
  if (select.validity.valid) {
    error.hidden = true;
    trigger.removeAttribute('aria-invalid');
    trigger.removeAttribute('aria-describedby');
  }
}
select.addEventListener('change', reflectValue);
window.addEventListener('pageshow', reflectValue);
form.addEventListener('reset', () => queueMicrotask(reflectValue));
reflectValue();

function placeList() {
  const field = trigger.getBoundingClientRect();
  const viewport = window.visualViewport;
  const top = Math.max(viewport?.offsetTop ?? 0, document.querySelector('.site-header').getBoundingClientRect().bottom);
  const bottom = (viewport?.offsetTop ?? 0) + (viewport?.height ?? window.innerHeight);
  if (field.bottom <= top || field.top >= bottom) return false;
  const viewportLeft = viewport?.offsetLeft ?? 0;
  const viewportWidth = viewport?.width ?? document.documentElement.clientWidth;
  const width = Math.min(field.width, viewportWidth - 16);
  const left = Math.max(viewportLeft + 8, Math.min(field.left, viewportLeft + viewportWidth - width - 8));
  list.style.left = left + 'px';
  list.style.width = width + 'px';
  const below = bottom - field.bottom - 10;
  const above = field.top - top - 10;
  const openAbove = below < list.scrollHeight + 2 && above > below;
  list.style.maxHeight = Math.max(0, openAbove ? above : below) + 'px';
  list.style.top = (openAbove ? field.top - list.offsetHeight - 4 : field.bottom + 4) + 'px';
  return true;
}

function highlight(index) {
  active = Math.max(0, Math.min(index, items.length - 1));
  items.forEach((item, i) => item.toggleAttribute('data-active', i === active));
  trigger.setAttribute('aria-activedescendant', items[active].id);
  const item = items[active];
  if (item.offsetTop < list.scrollTop) list.scrollTop = item.offsetTop;
  else if (item.offsetTop + item.offsetHeight > list.scrollTop + list.clientHeight) {
    list.scrollTop = item.offsetTop + item.offsetHeight - list.clientHeight;
  }
}

function openList() {
  // A closed popover has no measurable box. Place it while it is still transparent.
  if (usePopover && !list.matches(':popover-open')) list.showPopover();
  if (!placeList()) {
    // Keyboard activation can precede the browser's scroll to a newly focused field.
    trigger.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
    if (!placeList()) {
      if (usePopover) list.hidePopover();
      return;
    }
  }
  list.inert = false;
  list.setAttribute('data-open', '');
  trigger.setAttribute('aria-expanded', 'true');
  highlight(choices.findIndex(choice => choice.selected));
  window.addEventListener('resize', updateListPosition);
  document.addEventListener('scroll', updateListPosition, true);
  window.visualViewport?.addEventListener('resize', updateListPosition);
  window.visualViewport?.addEventListener('scroll', updateListPosition);
}

function updateListPosition(event) {
  if (event.target !== list && !placeList()) closeList();
}

async function releasePopover() {
  // Leave the list in the top layer for its existing fade, including rapid reversals.
  const transitions = list.getAnimations();
  if (transitions.length) await Promise.allSettled(transitions.map(animation => animation.finished));
  if (!isOpen() && list.matches(':popover-open') && getComputedStyle(list).visibility === 'hidden') {
    list.hidePopover();
  }
}

function closeList() {
  list.inert = true;
  list.removeAttribute('data-open');
  trigger.setAttribute('aria-expanded', 'false');
  trigger.removeAttribute('aria-activedescendant');
  window.removeEventListener('resize', updateListPosition);
  document.removeEventListener('scroll', updateListPosition, true);
  window.visualViewport?.removeEventListener('resize', updateListPosition);
  window.visualViewport?.removeEventListener('scroll', updateListPosition);
  search = '';
  if (usePopover) releasePopover();
}
function choose(index) {
  select.value = choices[index].value;
  select.dispatchEvent(new Event('input', { bubbles: true }));
  select.dispatchEvent(new Event('change', { bubbles: true }));
  closeList();
}
trigger.addEventListener('click', () => {
  trigger.focus({ preventScroll: true });
  if (isOpen()) closeList();
  else openList();
});
list.addEventListener('mousedown', event => event.preventDefault());
list.addEventListener('click', event => {
  const index = items.indexOf(event.target.closest('[role="option"]'));
  if (index >= 0) {
    choose(index);
    trigger.focus({ preventScroll: true });
  }
});
document.addEventListener('pointerdown', event => {
  if (isOpen() && !list.contains(event.target) && !trigger.contains(event.target)) closeList();
});
document.addEventListener('focusin', event => {
  if (isOpen() && event.target !== trigger && !list.contains(event.target)) closeList();
});
trigger.addEventListener('keydown', event => {
  const key = event.key;
  if (event.ctrlKey || event.metaKey) return;
  if (key === 'Tab') {
    if (isOpen()) choose(active);
    return;
  }
  if (key === 'Escape') {
    if (isOpen()) { event.preventDefault(); closeList(); }
    return;
  }
  const wasOpen = isOpen();
  if (['Enter', ' ', 'ArrowDown', 'ArrowUp', 'Home', 'End'].includes(key)) {
    event.preventDefault();
    if (!wasOpen) openList();
    if (!isOpen()) return;
    if (key === 'Home') highlight(0);
    else if (key === 'End') highlight(items.length - 1);
    else if (wasOpen && key === 'ArrowDown') highlight(active + 1);
    else if (wasOpen && key === 'ArrowUp') highlight(active - 1);
    else if (wasOpen) choose(active);
  } else if (key.length === 1 && !event.altKey) {
    event.preventDefault();
    if (!wasOpen) openList();
    const now = performance.now();
    search = (now - lastTyped < 700 ? search : '') + key.toLowerCase();
    lastTyped = now;
    const index = choices.findIndex(choice => choice.text.toLowerCase().startsWith(search));
    if (index >= 0) highlight(index);
  }
});
select.addEventListener('invalid', event => {
  event.preventDefault();
  error.textContent = select.validationMessage;
  error.hidden = false;
  trigger.setAttribute('aria-invalid', 'true');
  trigger.setAttribute('aria-describedby', error.id);
  if (form.querySelector(':invalid:not(fieldset)') === select) trigger.focus();
});
