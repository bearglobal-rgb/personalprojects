import { initFreeSystemSignup } from './free-system-signup.js';

// Visual examples only. Real decisions and payment status require a private lookup.
const examples = {
  none: {
    badge: 'No application loaded',
    heading: 'Access your application.',
    description: 'To view your application status, use the private link sent to your email when you applied.',
  },
  received: {
    badge: 'Received',
    heading: 'Application received.',
    description: "Thank you for applying to Swan Academy Black. We've received your application and will review it soon.",
    context: 'No further action is required at this stage.',
    progress: ['Current', 'Upcoming', 'Upcoming', 'If accepted'],
  },
  'under-review': {
    badge: 'Under review',
    heading: 'Your application is under review.',
    description: "We're currently reviewing your application for admission to Swan Academy Black.",
    context: "We'll notify you by email once a decision has been made.",
    progress: ['Complete', 'Current', 'Upcoming', 'If accepted'],
  },
  approved: {
    badge: 'Approved',
    heading: "You're invited to Swan Academy Black.",
    description: 'Congratulations! Your application has been approved. We look forward to having you in our founding cohort.',
    context: 'Complete your enrollment to secure your place.',
    progress: ['Complete', 'Complete', 'Complete', 'Current'],
  },
  'not-accepted': {
    badge: 'Not accepted',
    heading: 'An update on your application.',
    description: 'Thank you for your interest in Swan Academy Black and for taking the time to apply.',
    context: "After reviewing your application, we've decided not to offer you a place in this cohort.",
    progress: ['Complete', 'Complete', 'Complete'],
  },
  enrolled: {
    badge: 'Enrollment confirmed',
    heading: 'Welcome to Swan Academy Black.',
    description: "Your payment has been confirmed, and you're officially a member of our founding cohort.",
    progress: ['Complete', 'Complete', 'Complete', 'Complete'],
  },
  expired: {
    badge: 'Link expired',
    heading: 'This link has expired.',
    description: 'Your application is unaffected. Request a new private link to access your application status.',
  },
  unavailable: {
    badge: 'Status unavailable',
    heading: "We couldn't load your application.",
    description: "We're unable to retrieve your application status right now. Please try again.",
  },
};

const reasons = {
  availability: 'Your current daily availability does not meet the minimum time commitment required for this program.',
  english: 'Your current English level does not yet meet the requirements for participation in Black.',
  alignment: "Based on your responses, we don't believe Black is the right fit for your current goals and needs.",
  commitment: 'Your responses did not demonstrate the level of commitment required for this program.',
  seats: 'Due to the limited number of places in this cohort, we were unable to offer you a place.',
};

const card = document.querySelector('.status-card');
const progress = card.querySelector('.status-progress');
const stages = ['Received', 'Review', 'Decision', 'Enrollment'];

// Check the actual labels, since the three-stage decision needs less room.
function fitProgress() {
  if (progress.hidden) return;
  const labels = progress.querySelectorAll('.status-stage-label, .status-stage-detail');
  const widest = Math.max(...Array.from(labels, label => label.getBoundingClientRect().width));
  const widthPerStage = progress.clientWidth / progress.childElementCount;
  progress.classList.toggle('is-vertical', widthPerStage < widest + 10);
}
new ResizeObserver(fitProgress).observe(card);
document.fonts.ready.then(fitProgress);

function renderProgress(details = []) {
  progress.hidden = !details.length;
  progress.replaceChildren(...details.map((detail, index) => {
    const item = document.createElement('li');
    const current = detail === 'Current';
    item.dataset.state = current ? 'current' : detail === 'Complete' ? 'complete' : 'upcoming';
    if (current) item.setAttribute('aria-current', 'step');
    const dot = document.createElement('span');
    dot.className = 'status-dot';
    dot.setAttribute('aria-hidden', 'true');
    const label = document.createElement('span');
    label.className = 'status-stage-label';
    label.textContent = stages[index];
    const secondary = document.createElement('span');
    secondary.className = 'status-stage-detail';
    secondary.textContent = detail;
    item.append(dot, label, secondary);
    return item;
  }));
  fitProgress();
}

function setCopy(element, text) {
  const [before, brand, after] = text.split(/(Swan Academy Black\.?)/);
  element.textContent = before;
  if (brand) {
    const phrase = document.createElement('span');
    phrase.className = 'headline-phrase';
    phrase.textContent = brand;
    element.append(phrase, after);
  }
}

function showExample(key) {
  const example = examples[key];
  card.dataset.status = key;
  card.querySelector('#status-badge').textContent = example.badge;
  setCopy(card.querySelector('#status-heading'), example.heading);
  setCopy(card.querySelector('#status-description'), example.description);
  const context = card.querySelector('#status-context');
  context.hidden = !example.context;
  context.textContent = example.context ?? '';
  card.querySelectorAll('[data-for]').forEach(section => {
    section.hidden = section.dataset.for !== key;
  });
  renderProgress(example.progress);
}

// Share only allowlisted demonstration settings. Discard unrelated query data.
function initPreview() {
  const select = document.querySelector('#status-preview-select');
  const reason = document.querySelector('#reason-select');
  const params = new URLSearchParams(location.search);
  const requested = params.get('preview');
  const requestedReason = params.get('reason');
  select.value = Object.hasOwn(examples, requested) ? requested : 'none';
  reason.value = Object.hasOwn(reasons, requestedReason) ? requestedReason : 'availability';
  select.parentElement.hidden = false;

  function showReason() {
    const rejected = select.value === 'not-accepted';
    document.querySelector('#reason-control').hidden = !rejected;
    card.querySelector('#reason-message').textContent = rejected ? reasons[reason.value] : '';
  }

  function updateURL() {
    const url = new URL(location.pathname, location.origin);
    if (select.value !== 'none') url.searchParams.set('preview', select.value);
    if (select.value === 'not-accepted') url.searchParams.set('reason', reason.value);
    history.replaceState(history.state, '', url);
  }

  showExample(select.value);
  showReason();
  select.addEventListener('change', () => {
    showExample(select.value);
    showReason();
    updateURL();
  });
  reason.addEventListener('change', () => {
    showReason();
    updateURL();
  });
}

initPreview();
initFreeSystemSignup();
