// The mobile overlay supplied in the latest ZIP, with focus and keyboard handling.
const toggle = document.querySelector('.menu-toggle');
const mobileMenu = document.querySelector('#mobileMenu');
if (toggle && mobileMenu) {
  const isOpen = () => toggle.getAttribute('aria-expanded') === 'true';
  const setOpen = (open, restoreFocus = false) => {
    toggle.classList.toggle('open', open);
    mobileMenu.classList.toggle('open', open);
    document.body.classList.toggle('menu-open', open);
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Close navigation' : 'Open navigation');
    mobileMenu.setAttribute('aria-hidden', String(!open));
    mobileMenu.inert = !open;
    if (open) requestAnimationFrame(() => {
      if (isOpen()) mobileMenu.querySelector('a').focus();
    });
    else if (restoreFocus) toggle.focus();
  };
  toggle.addEventListener('click', () => setOpen(!isOpen()));
  mobileMenu.addEventListener('click', event => {
    const link = event.target.closest('a[href^="#"]');
    if (!link) return;
    setOpen(false);
    const target = document.getElementById(link.hash.slice(1));
    if (target) {
      target.setAttribute('tabindex', '-1');
      target.focus({ preventScroll: true });
    }
  });
  document.addEventListener('keydown', event => {
    if (!isOpen()) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      setOpen(false, true);
    }
    if (event.key === 'Tab') {
      const links = [...mobileMenu.querySelectorAll('a[href]')];
      const first = toggle;
      const last = links[links.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault(); last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault(); first.focus();
      }
    }
  });
  window.matchMedia('(max-width: 1100px)').addEventListener('change', () => setOpen(false));
}

// Traditional menus keep the supplied content with linked tabs and panels.
const menuTabs = [...document.querySelectorAll('.banana-tab')];
const menuPanels = [...document.querySelectorAll('.banana-panel')];
function selectTraditionalMenu(tab) {
  menuTabs.forEach(item => {
    const selected = item === tab;
    item.classList.toggle('active', selected);
    item.setAttribute('aria-selected', String(selected));
    item.tabIndex = selected ? 0 : -1;
  });
  menuPanels.forEach(panel => {
    const selected = panel.dataset.menu === tab.dataset.menu;
    panel.classList.toggle('active', selected);
    panel.hidden = !selected;
  });
}
menuTabs.forEach((tab, index) => {
  tab.addEventListener('click', () => selectTraditionalMenu(tab));
  tab.addEventListener('keydown', event => {
    let next;
    if (event.key === 'ArrowRight') next = (index + 1) % menuTabs.length;
    if (event.key === 'ArrowLeft') next = (index - 1 + menuTabs.length) % menuTabs.length;
    if (event.key === 'Home') next = 0;
    if (event.key === 'End') next = menuTabs.length - 1;
    if (next === undefined) return;
    event.preventDefault();
    selectTraditionalMenu(menuTabs[next]);
    menuTabs[next].focus();
  });
});
