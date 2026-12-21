function followedLink(event) {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return null;
  const link = event.target.closest('a[href]');
  return link && !link.target && !link.hasAttribute('download') ? link : null;
}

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
    document.querySelectorAll('.skip-link, .header .logo, .header .nav, .header .nav-cta, main, footer, .wa-float').forEach(element => { element.inert = open; });
    if (open) requestAnimationFrame(() => {
      if (isOpen()) mobileMenu.querySelector('a').focus();
    });
    else if (restoreFocus) toggle.focus();
  };
  toggle.addEventListener('click', () => setOpen(!isOpen()));
  mobileMenu.addEventListener('click', event => {
    if (followedLink(event)) setOpen(false);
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

// Regional traditions keep each tab linked to its own panel.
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
const requestedCuisine = new URLSearchParams(location.search).get('region');
const requestedMenuTab = menuTabs.find(tab => tab.dataset.menu === requestedCuisine);
if (requestedMenuTab) selectTraditionalMenu(requestedMenuTab);

// Small tab groups, such as the grazing table explorer.
document.querySelectorAll('[data-tabs]').forEach(group => {
  const tabs = [...group.querySelectorAll('[role="tab"]')];
  const select = tab => tabs.forEach(item => {
    const on = item === tab;
    item.classList.toggle('active', on);
    item.setAttribute('aria-selected', String(on));
    item.tabIndex = on ? 0 : -1;
    document.getElementById(item.getAttribute('aria-controls')).hidden = !on;
  });
  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => select(tab));
    tab.addEventListener('keydown', event => {
      const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
      if (!step) return;
      event.preventDefault();
      const next = tabs[(index + step + tabs.length) % tabs.length];
      select(next);
      next.focus();
    });
  });
});

// Keep focused anchors clear of the header at every viewport and zoom level.
const header = document.querySelector('.header');
if (header) {
  const syncHeaderHeight = () => {
    document.documentElement.style.setProperty('--header-height', `${header.getBoundingClientRect().height}px`);
  };
  syncHeaderHeight();
  // Only the homepage header sits over a photograph.
  const hero = document.querySelector('.hero');
  if (hero && 'IntersectionObserver' in window) {
    const backdrop = new IntersectionObserver(([entry]) => {
      header.classList.toggle('over-photo', entry.isIntersecting);
    }, { rootMargin: '-100px 0px 0px' });
    backdrop.observe(hero);
  }
  if ('ResizeObserver' in window) new ResizeObserver(syncHeaderHeight).observe(header);
}

// Clean section paths share the homepage, and legacy shared links still resolve.
const sectionPaths = new Map([...document.querySelectorAll('[data-section-route]')].map(section => [
  section.id === 'top' ? '/' : `/${section.id}`, section
]));

function alignReview(section, behavior) {
  // Use a document coordinate so this jump works even when root scroll padding is ignored.
  const offset = parseFloat(getComputedStyle(section).scrollMarginTop);
  window.scrollTo({ top: window.scrollY + section.getBoundingClientRect().top - offset, behavior });
}

function keepReviewInView(section) {
  // Fonts, the gallery and the review list can finish loading after the initial jump.
  // Stop following layout changes as soon as the visitor takes control.
  if (!('ResizeObserver' in window)) return;
  const controller = new AbortController();
  const observer = new ResizeObserver(() => {
    if (location.pathname === '/review') alignReview(section, 'instant');
  });
  const stop = () => {
    observer.disconnect();
    controller.abort();
  };
  for (const event of ['pointerdown', 'touchstart', 'wheel', 'keydown', 'popstate', 'hashchange', 'pagehide']) {
    window.addEventListener(event, stop, { signal: controller.signal, passive: true });
  }
  observer.observe(section.closest('main'));
  if (header) observer.observe(header);
}

function scrollToSection(section, behavior, moveFocus = false) {
  if (section.id === 'review') keepReviewInView(section);
  if (moveFocus) {
    section.setAttribute('tabindex', '-1');
    section.focus({ preventScroll: true });
  }
  if (section.id === 'top') window.scrollTo({ top: 0, behavior });
  else if (section.id === 'review') alignReview(section, behavior);
  else section.scrollIntoView({ block: 'start', behavior });
}

function sectionAtCurrentUrl() {
  if (location.hash) {
    const legacyId = location.hash === '#review-title' ? 'review' : location.hash.slice(1);
    const path = legacyId === 'top' ? '/' : legacyId === 'social' ? '/house-party' : `/${legacyId}`;
    const section = sectionPaths.get(path);
    if (section) history.replaceState(history.state, '', path + location.search);
    return section;
  }
  return sectionPaths.get(location.pathname);
}

if (sectionPaths.size) {
  history.scrollRestoration = 'manual';

  document.addEventListener('click', event => {
    const link = followedLink(event);
    if (link?.hasAttribute('data-show-collection')) {
      event.preventDefault();
      scrollToSection(document.querySelector('.premium-preview'), 'auto', true);
      return;
    }
    // Back from a full menu should return to the preview, even when the link has a query.
    if (link?.closest('.premium-preview')) {
      history.replaceState({ ...history.state, sectionScrollY: window.scrollY }, '');
      return;
    }
    if (!link || link.origin !== location.origin || link.hash || link.search) return;
    const section = sectionPaths.get(link.pathname);
    if (!section) return;

    event.preventDefault();
    if (link.pathname !== location.pathname || location.search || location.hash) {
      history.replaceState({ ...history.state, sectionScrollY: window.scrollY }, '');
      history.pushState(null, '', link.pathname);
    }
    scrollToSection(section, 'auto', true);
  });

  function restoreSection() {
    const section = sectionAtCurrentUrl();
    if (!section) return;
    if (Number.isFinite(history.state?.sectionScrollY)) {
      window.scrollTo({ top: history.state.sectionScrollY, behavior: 'instant' });
    } else {
      scrollToSection(section, 'instant');
    }
  }

  document.addEventListener('DOMContentLoaded', restoreSection);
  window.addEventListener('popstate', restoreSection);
  window.addEventListener('hashchange', () => {
    const section = sectionAtCurrentUrl();
    if (section) scrollToSection(section, 'instant');
  });
}

// The footer and contact section already provide WhatsApp links.
const floatingContact = document.querySelector('.wa-float');
const contactSection = document.querySelector('#contact');
if (floatingContact && 'IntersectionObserver' in window) {
  const visibleSections = new Set();
  const observer = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (entry.isIntersecting) visibleSections.add(entry.target);
      else visibleSections.delete(entry.target);
    });
    floatingContact.hidden = visibleSections.size > 0;
  });
  if (contactSection) observer.observe(contactSection);
  const footer = document.querySelector('footer');
  if (footer) observer.observe(footer);
}

// Swipe remains available; buttons and arrow keys offer alternatives to dragging.
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const mobileCarousels = window.matchMedia('(max-width: 600px)');
const carouselNames = ['Catering packages', 'Home catering packages', 'Gallery photos'];
document.querySelectorAll('.pkg-grid, .hp-grid, .gallery-mosaic').forEach((track, index) => {
  const getCards = () => [...track.children].filter(card => !card.hidden);
  const isGallery = track.classList.contains('gallery-mosaic');
  const name = carouselNames[index];
  track.id ||= `carousel-${index}`;
  track.setAttribute('role', 'region');
  track.setAttribute('aria-label', name);
  const controls = document.createElement('div');
  controls.className = 'swipe-hint carousel-controls';
  const hint = document.createElement('span');
  hint.textContent = 'Swipe or use the arrows';
  const actions = document.createElement('div');
  actions.className = 'carousel-actions';
  const position = document.createElement('span');
  position.className = 'carousel-position';
  position.setAttribute('role', 'status');
  const previous = document.createElement('button');
  const next = document.createElement('button');
  for (const [button, label, icon] of [[previous, 'Previous', '←'], [next, 'Next', '→']]) {
    button.type = 'button';
    button.className = 'carousel-button';
    button.setAttribute('aria-label', `${label} ${name.toLowerCase()}`);
    button.setAttribute('aria-controls', track.id);
    button.textContent = icon;
  }
  actions.append(previous, position, next);
  controls.append(hint, actions);
  if (isGallery) {
    track.after(controls);
  } else {
    controls.classList.add('menu-carousel-controls');
    track.before(controls);
  }
  let current = 0;
  const offsets = cards => {
    const first = cards[0].getBoundingClientRect().left;
    return cards.map(card => card.getBoundingClientRect().left - first);
  };
  const update = () => {
    const cards = getCards();
    if (!cards.length) return;
    controls.hidden = cards.length === 1;
    const points = offsets(cards);
    current = points.reduce((closest, point, i) => Math.abs(point - track.scrollLeft) < Math.abs(points[closest] - track.scrollLeft) ? i : closest, 0);
    if (track.scrollLeft > 0 && track.scrollWidth - track.clientWidth - track.scrollLeft < 2) current = cards.length - 1;
    const text = `${current + 1} / ${cards.length}`;
    if (position.textContent !== text) position.textContent = text;
    const focusedControl = document.activeElement;
    previous.disabled = current === 0;
    next.disabled = current === cards.length - 1;
    if (focusedControl === previous && previous.disabled) next.focus({ preventScroll: true });
    if (focusedControl === next && next.disabled) previous.focus({ preventScroll: true });
  };
  const move = direction => {
    if (!mobileCarousels.matches) return;
    update();
    const cards = getCards();
    if (cards.length < 2) return;
    const target = Math.max(0, Math.min(cards.length - 1, current + direction));
    const animate = isGallery && !reducedMotion.matches;
    track.scrollTo({ left: offsets(cards)[target], behavior: animate ? 'smooth' : 'instant' });
    if (!animate) update();
  };
  previous.addEventListener('click', () => move(-1));
  next.addEventListener('click', () => move(1));
  track.addEventListener('keydown', event => {
    if (!mobileCarousels.matches || event.target !== track || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    move(event.key === 'ArrowRight' ? 1 : -1);
  });
  track.addEventListener('scroll', update, { passive: true });
  track.addEventListener('gallery-filter', () => {
    track.scrollTo({ left: 0, behavior: 'instant' });
    update();
  });
  const syncLayout = () => {
    track.tabIndex = mobileCarousels.matches ? 0 : -1;
    update();
  };
  mobileCarousels.addEventListener('change', syncLayout);
  if ('ResizeObserver' in window) new ResizeObserver(update).observe(track);
  syncLayout();
});
