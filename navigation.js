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

// Only update the panels owned by this tablist. The regional and grazing
// controls are independent tablists inside the main menu explorer.
function activateTab(tab) {
  for (const item of tab.parentElement.querySelectorAll(':scope > [role="tab"]')) {
    const selected = item === tab;
    item.classList.toggle('active', selected);
    item.setAttribute('aria-selected', String(selected));
    item.tabIndex = selected ? 0 : -1;
    const panel = document.getElementById(item.getAttribute('aria-controls'));
    panel.hidden = !selected;
    panel.classList.toggle('active', selected);
  }
}

document.querySelectorAll('#menu [role="tablist"]').forEach(list => {
  const tabs = [...list.querySelectorAll(':scope > [role="tab"]')];
  tabs.forEach((tab, index) => {
    // The explorer links also have clean URLs, handled by section navigation.
    if (!tab.href) tab.addEventListener('click', () => {
      activateTab(tab);
      if (tab.dataset.menu && location.pathname === '/banana-menu') {
        const url = new URL(location.href);
        url.searchParams.set('region', tab.dataset.menu);
        history.replaceState(history.state, '', url);
      }
    });
    tab.addEventListener('keydown', event => {
      const next = {
        ArrowRight: (index + 1) % tabs.length,
        ArrowLeft: (index + tabs.length - 1) % tabs.length,
        Home: 0, End: tabs.length - 1, ' ': index,
      }[event.key];
      if (next === undefined) return;
      event.preventDefault();
      tabs[next].focus();
      tabs[next].click();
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
  if ('ResizeObserver' in window) new ResizeObserver(syncHeaderHeight).observe(header);
}

// Clean section paths share the homepage, and legacy shared links still resolve.
const sectionPaths = new Map([...document.querySelectorAll('[data-section-route]')].map(section => [
  section.id === 'top' ? '/' : `/${section.id}`, section
]));

function revealSection(section) {
  const writingReview = section.id === 'review';
  document.querySelector('#review').hidden = !writingReview;
  document.querySelector('.review-summary').hidden = writingReview;

  const explorer = section.closest('#menu');
  if (!explorer) return section;
  const params = new URLSearchParams(location.search);
  const panel = section === explorer
    ? (params.get('collection') === 'premium' ? 'premium' : 'packages')
    : section.id;
  activateTab(document.getElementById('menu-tab-' + panel));
  if (panel === 'banana-menu') {
    const cuisine = [...explorer.querySelectorAll('.banana-tab')].find(tab => tab.dataset.menu === params.get('region'));
    if (cuisine) activateTab(cuisine);
  }
  return explorer;
}

function alignSection(section, behavior) {
  // Account for the header once even when both native scroll offsets are set.
  const offset = parseFloat(getComputedStyle(section).scrollMarginTop);
  window.scrollTo({ top: window.scrollY + section.getBoundingClientRect().top - offset, behavior });
}

let stopFollowing;
function keepSectionInView(section) {
  // Fonts, the gallery and the review list can finish loading after the initial jump.
  // Stop following layout changes as soon as the visitor takes control.
  if (!('ResizeObserver' in window)) return;
  const controller = new AbortController();
  const destination = location.href;
  const realign = () => {
    if (!controller.signal.aborted && location.href === destination) alignSection(section, 'instant');
  };
  const observer = new ResizeObserver(realign);
  document.fonts?.ready.then(realign);
  const stop = () => {
    observer.disconnect();
    controller.abort();
    stopFollowing = null;
  };
  stopFollowing = stop;
  for (const event of ['pointerdown', 'touchstart', 'wheel', 'keydown', 'popstate', 'hashchange', 'pagehide']) {
    window.addEventListener(event, stop, { signal: controller.signal, passive: true });
  }
  observer.observe(section.closest('main'));
  if (header) observer.observe(header);
}

function scrollToSection(section, behavior, moveFocus = false) {
  if (section.id === 'callback') section.dispatchEvent(new Event('show-callback'));
  stopFollowing?.();
  if (section.id !== 'top' && (behavior === 'instant' || section.id === 'review')) keepSectionInView(section);
  if (moveFocus) {
    section.setAttribute('tabindex', '-1');
    section.focus({ preventScroll: true });
  }
  if (section.id === 'top') window.scrollTo({ top: 0, behavior });
  else alignSection(section, behavior);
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
    if (!link || link.origin !== location.origin || link.hash) return;
    const section = sectionPaths.get(link.pathname);
    // Preserve the preview position when leaving for a full menu or a preset quote.
    if (!section || (link.search && link.pathname !== '/menu')) {
      if (link.closest('#menu')) history.replaceState({ ...history.state, sectionScrollY: window.scrollY }, '');
      return;
    }

    event.preventDefault();
    const switchingTab = link.matches('.menu-tabs [role="tab"]');
    if (link.href !== location.href) {
      const destination = link.pathname + link.search;
      if (switchingTab && sectionPaths.get(location.pathname)?.closest('#menu')) {
        history.replaceState(null, '', destination);
      } else {
        history.replaceState({ ...history.state, sectionScrollY: window.scrollY }, '');
        history.pushState(null, '', destination);
      }
    }
    const target = revealSection(section);
    if (!switchingTab) scrollToSection(target, 'auto', true);
  });

  function restoreSection() {
    const section = sectionAtCurrentUrl();
    if (!section) return;
    const target = revealSection(section);
    if (Number.isFinite(history.state?.sectionScrollY)) {
      window.scrollTo({ top: history.state.sectionScrollY, behavior: 'instant' });
    } else {
      scrollToSection(target, 'instant');
    }
  }

  document.addEventListener('DOMContentLoaded', restoreSection);
  window.addEventListener('popstate', restoreSection);
  window.addEventListener('hashchange', () => {
    const section = sectionAtCurrentUrl();
    if (section) scrollToSection(revealSection(section), 'instant');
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

// Keep the poster and caption visible until a visitor asks for playback.
const eventReels = document.querySelectorAll('.reels video');
for (const video of eventReels) {
  const play = video.parentElement.querySelector('.play-reel');
  if (!play) continue;
  const showPoster = () => {
    video.controls = false;
    play.hidden = false;
  };
  showPoster();
  play.addEventListener('click', async () => {
    play.hidden = true;
    video.controls = true;
    video.focus({ preventScroll: true });
    try {
      await video.play();
    } catch {
      // Leave the native controls available to retry.
      video.controls = true;
    }
  });
  video.addEventListener('play', () => {
    for (const other of eventReels) if (other !== video) other.pause();
  });
  video.addEventListener('ended', () => {
    video.load();
    showPoster();
  });
}
