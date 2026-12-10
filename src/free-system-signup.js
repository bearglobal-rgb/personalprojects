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
  const title = dialog.querySelector('#signup-title');
  const description = dialog.querySelector('#signup-description');
  const touchLayout = window.matchMedia('(pointer: coarse)');
  let restingHeight;
  let lastKeyboardPaneHeight;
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
    if (touchLayout.matches) {
      // Capture the unoccluded height before focus. Some keyboards dismiss
      // without blurring the field, and some browsers resize the layout too.
      const height = viewport ? viewport.height * viewport.scale : window.innerHeight;
      const wasCompact = dialog.hasAttribute('data-keyboard-scroll');
      const editing = document.activeElement === email;
      if (!editing && !wasCompact) restingHeight = height;
      const compact = (editing || wasCompact) && restingHeight - height > 100
        && content.scrollHeight > content.clientHeight;
      dialog.toggleAttribute('data-keyboard-scroll', compact);
      if (!compact) {
        if (wasCompact) content.scrollTop = 0;
        dialog.removeAttribute('data-content-scrolled');
        lastKeyboardPaneHeight = undefined;
        return;
      }
      // Leave manual reading alone when Safari repeats a settled resize.
      if (lastKeyboardPaneHeight === content.clientHeight) return;
      lastKeyboardPaneHeight = content.clientHeight;
    }
    if (document.activeElement !== email || content.scrollHeight <= content.clientHeight) return;

    // Scroll only this panel. Keep both controls in view whenever they fit,
    // giving the input priority on short landscape screens.
    const panel = content.getBoundingClientRect();
    const field = email.getBoundingClientRect();
    const down = submit.getBoundingClientRect().bottom + 8 - panel.bottom;
    const spaceAbove = field.top - panel.top - 8;
    let distance = Math.min(spaceAbove, Math.max(0, down));
    if (dialog.hasAttribute('data-keyboard-scroll') && (down > 0 || content.scrollTop > 0)) {
      // Prefer a complete text block, even if Safari has already panned to the input.
      for (const block of [title, description, form]) {
        const start = block.getBoundingClientRect().top - panel.top - 8;
        if (start >= down && start <= spaceAbove) {
          distance = start;
          break;
        }
      }
    }
    content.scrollTop += distance;
    updateDivider();
  }

  function scheduleFit() {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(fitVisibleViewport);
    // Safari can report intermediate geometry while its keyboard and toolbar animate.
    clearTimeout(settleTimer);
    settleTimer = setTimeout(fitVisibleViewport, 350);
  }

  function updateDivider() {
    dialog.toggleAttribute('data-content-scrolled',
      dialog.hasAttribute('data-keyboard-scroll') && content.scrollTop > 0);
  }

  content.addEventListener('scroll', updateDivider, { passive: true });
  email.addEventListener('focus', () => {
    lastKeyboardPaneHeight = undefined;
    scheduleFit();
  });
  email.addEventListener('blur', scheduleFit);
  document.querySelectorAll('[data-free-system]').forEach(button => {
    button.addEventListener('click', () => {
      opener = button;
      beforeOpen();
      savedScrollY = getPageScrollTop();
      unlockScroll = lockPageScroll();
      restingHeight = viewport ? viewport.height * viewport.scale : window.innerHeight;
      dialog.showModal();
      title.focus({ preventScroll: true });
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
    dialog.removeAttribute('data-keyboard-scroll');
    dialog.removeAttribute('data-content-scrolled');
    lastKeyboardPaneHeight = undefined;
    unlockScroll();
    scrollPageTo({ top: savedScrollY, behavior: 'instant' });
    const focusTarget = opener?.getClientRects().length ? opener : document.querySelector('.site-header .brand');
    focusTarget?.focus({ preventScroll: true });
    form.reset();
  });
  form.addEventListener('submit', event => event.preventDefault());
}
