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
  const touchLayout = window.matchMedia('(any-pointer: coarse)');
  let restingHeight;
  let lastKeyboardPaneHeight;
  let lastHeight;
  let expanding = false;
  let trackingKeyboard = false;
  let eventPending = false;
  let frame;
  let opener;
  let savedScrollY = 0;
  let unlockScroll;

  const viewportHeight = () => viewport ? viewport.height * viewport.scale : window.innerHeight;

  function fitVisibleViewport() {
    if (!dialog.open) return;
    const height = viewportHeight();
    const editing = document.activeElement === email;
    const wasCompact = dialog.hasAttribute('data-keyboard-scroll');
    const previousPaneHeight = lastKeyboardPaneHeight;
    const previousScroll = content.scrollTop;
    if (height !== lastHeight) expanding = height > lastHeight && trackingKeyboard && height < restingHeight;
    lastHeight = height;

    // A blur may precede Safari's final viewport event. Release stale inline
    // geometry to the native CSS viewport unless expansion is already underway.
    const nativePlacement = touchLayout.matches && !editing && !expanding
      && (!viewport || viewport.scale === 1);
    if (viewport) {
      dialog.toggleAttribute('data-zoomed', viewport.scale > 1);
      const geometry = {
        '--signup-vh': viewport.height, '--signup-vw': viewport.width,
        '--signup-y': viewport.offsetTop, '--signup-x': viewport.offsetLeft,
      };
      for (const [name, value] of Object.entries(geometry)) {
        if (nativePlacement) dialog.style.removeProperty(name);
        else if (dialog.style.getPropertyValue(name) !== value + 'px') dialog.style.setProperty(name, value + 'px');
      }
    }
    if (touchLayout.matches) {
      if (!editing && !trackingKeyboard) restingHeight = height;
      const compact = !nativePlacement && height < restingHeight && content.scrollHeight > content.clientHeight;
      trackingKeyboard = compact || (trackingKeyboard && (editing || expanding) && height < restingHeight);
      dialog.toggleAttribute('data-keyboard-scroll', compact);
      if (!compact) {
        if (wasCompact) content.scrollTop = 0;
        dialog.removeAttribute('data-content-scrolled');
        lastKeyboardPaneHeight = undefined;
        return;
      }
      if (previousPaneHeight === content.clientHeight) return;
      lastKeyboardPaneHeight = content.clientHeight;
    }
    if ((!editing && !expanding) || content.scrollHeight <= content.clientHeight) return;

    // Scroll only this panel. Keep both controls in view whenever they fit,
    // giving the input priority on short landscape screens.
    const panel = content.getBoundingClientRect();
    const field = email.getBoundingClientRect();
    const down = submit.getBoundingClientRect().bottom + 8 - panel.bottom;
    const spaceAbove = field.top - panel.top - 8;
    let distance = Math.min(spaceAbove, Math.max(0, down));
    if (previousPaneHeight !== undefined && content.clientHeight > previousPaneHeight) {
      // Reveal earlier content by the amount of space the keyboard has returned.
      // The two bounds keep the field and button in view while they both fit.
      const target = Math.max(0, previousScroll - (content.clientHeight - previousPaneHeight));
      distance = Math.min(spaceAbove, Math.max(down, target - content.scrollTop));
    } else if (dialog.hasAttribute('data-keyboard-scroll') && (down > 0 || content.scrollTop > 0)) {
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

  function readFrame() {
    frame = undefined;
    if (!dialog.open) return;
    const height = viewportHeight();
    if (eventPending || height !== lastHeight) fitVisibleViewport();
    eventPending = false;
    // Some browsers expose geometry changes before delivering a resize event.
    // Stable samples do not write styles, measure the form, or disturb manual scrolling.
    if (trackingKeyboard) frame = requestAnimationFrame(readFrame);
  }

  function scheduleFit() {
    eventPending = true;
    if (dialog.open && frame === undefined) frame = requestAnimationFrame(readFrame);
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
  email.addEventListener('blur', () => {
    expanding = false;
    scheduleFit();
  });
  document.querySelectorAll('[data-free-system]').forEach(button => {
    button.addEventListener('click', () => {
      opener = button;
      beforeOpen();
      savedScrollY = getPageScrollTop();
      unlockScroll = lockPageScroll();
      restingHeight = viewportHeight();
      lastHeight = restingHeight;
      expanding = false;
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
    trackingKeyboard = false;
    eventPending = false;
    frame = undefined;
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
