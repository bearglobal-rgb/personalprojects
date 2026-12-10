import { getPageScrollTop, scrollPageTo, lockPageScroll } from './page-scroll.js';
// The signup UI stays in preview until a real email-delivery integration is supplied.
// Never collect an address or claim delivery while that connection is missing.
export function initFreeSystemSignup({ beforeOpen = () => {} } = {}) {
  const dialog = document.querySelector('#free-system-dialog');
  const form = dialog.querySelector('form');
  const viewport = window.visualViewport;
  const content = dialog.querySelector('.signup-content');
  const email = form.querySelector('input');
  const submit = form.querySelector('.signup-submit');
  let frame;
  let settleTimer;
  let opener;
  let savedScrollY = 0;
  let unlockScroll;

  function fitVisibleViewport() {
    if (!dialog.open) return;
    if (viewport) {
      dialog.toggleAttribute('data-zoomed', viewport.scale > 1);
      dialog.style.setProperty('--signup-vh', viewport.height + 'px');
      dialog.style.setProperty('--signup-vw', viewport.width + 'px');
      dialog.style.setProperty('--signup-y', viewport.offsetTop + 'px');
      dialog.style.setProperty('--signup-x', viewport.offsetLeft + 'px');
    }
    if (document.activeElement !== email || content.scrollHeight <= content.clientHeight) return;

    // Scroll only this panel. Keep both controls in view whenever they fit,
    // giving the input priority on short landscape screens.
    const panel = content.getBoundingClientRect();
    const field = email.getBoundingClientRect();
    const down = submit.getBoundingClientRect().bottom + 8 - panel.bottom;
    const spaceAbove = field.top - panel.top - 8;
    content.scrollTop += Math.min(spaceAbove, Math.max(0, down));
  }

  function scheduleFit() {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(fitVisibleViewport);
    // Safari can report intermediate geometry while its keyboard and toolbar animate.
    clearTimeout(settleTimer);
    settleTimer = setTimeout(fitVisibleViewport, 350);
  }

  email.addEventListener('focus', scheduleFit);
  email.addEventListener('blur', scheduleFit);
  document.querySelectorAll('[data-free-system]').forEach(button => {
    button.addEventListener('click', () => {
      opener = button;
      beforeOpen();
      savedScrollY = getPageScrollTop();
      unlockScroll = lockPageScroll();
      dialog.showModal();
      dialog.querySelector('#signup-title').focus({ preventScroll: true });
      content.scrollTop = 0;
      fitVisibleViewport();
      viewport?.addEventListener('resize', scheduleFit);
      viewport?.addEventListener('scroll', scheduleFit);
      window.addEventListener('resize', scheduleFit);
    });
  });
  dialog.querySelector('.signup-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', event => {
    const r = dialog.getBoundingClientRect();
    if (event.target === dialog && (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom)) dialog.close();
  });
  dialog.addEventListener('close', () => {
    viewport?.removeEventListener('resize', scheduleFit);
    viewport?.removeEventListener('scroll', scheduleFit);
    window.removeEventListener('resize', scheduleFit);
    cancelAnimationFrame(frame);
    clearTimeout(settleTimer);
    unlockScroll();
    scrollPageTo({ top: savedScrollY, behavior: 'instant' });
    const focusTarget = opener?.getClientRects().length ? opener : document.querySelector('.site-header .brand');
    focusTarget?.focus({ preventScroll: true });
    form.reset();
  });
  form.addEventListener('submit', event => event.preventDefault());
}
