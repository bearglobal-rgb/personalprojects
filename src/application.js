import { enableAvailability } from './availability.js';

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

const availability = form.elements.dailyTime;
if (!availability.closest('[data-native-availability]')) enableAvailability(availability);
