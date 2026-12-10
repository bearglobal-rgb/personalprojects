import { getPageScrollTop, scrollPageTo, lockPageScroll } from './page-scroll.js';
// The signup UI stays in preview until a real email-delivery integration is supplied.
// Never collect an address or claim delivery while that connection is missing.
export function initFreeSystemSignup({ beforeOpen = () => {} } = {}) {
  const dialog = document.querySelector('#free-system-dialog');
  const form = dialog.querySelector('form');
  const viewport = window.visualViewport;
  let opener;
  let savedScrollY = 0;
  let unlockScroll;

  // Mobile keyboards can shrink the visual viewport without resizing the layout viewport.
  function fitVisibleViewport() {
    if (viewport && viewport.scale === 1) {
      dialog.style.setProperty('--signup-visible-height', viewport.height + 'px');
      dialog.style.setProperty('--signup-visible-top', viewport.offsetTop + 'px');
      const coveredBottom = Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop);
      dialog.style.setProperty('--signup-covered-bottom', coveredBottom + 'px');
    } else {
      dialog.style.removeProperty('--signup-visible-height');
      dialog.style.removeProperty('--signup-visible-top');
      dialog.style.removeProperty('--signup-covered-bottom');
    }
  }

  document.querySelectorAll('[data-free-system]').forEach(button => {
    button.addEventListener('click', () => {
      opener = button;
      beforeOpen();
      savedScrollY = getPageScrollTop();
      unlockScroll = lockPageScroll();
      fitVisibleViewport();
      viewport?.addEventListener('resize', fitVisibleViewport);
      viewport?.addEventListener('scroll', fitVisibleViewport);
      dialog.showModal();
    });
  });
  dialog.querySelector('.signup-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', event => {
    const r = dialog.getBoundingClientRect();
    if (event.target === dialog && (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom)) dialog.close();
  });
  dialog.addEventListener('close', () => {
    viewport?.removeEventListener('resize', fitVisibleViewport);
    viewport?.removeEventListener('scroll', fitVisibleViewport);
    unlockScroll();
    scrollPageTo({ top: savedScrollY, behavior: 'instant' });
    const focusTarget = opener?.getClientRects().length ? opener : document.querySelector('.site-header .brand');
    focusTarget?.focus({ preventScroll: true });
    form.reset();
  });
  form.addEventListener('submit', event => event.preventDefault());
}
