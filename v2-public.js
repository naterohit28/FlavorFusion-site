async function ffJson(path, options) {
  const response = await fetch(path, options);
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || 'The service is unavailable. Please try again.');
  return result;
}

function ffPost(path, value) {
  return ffJson(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(value) });
}

function ffElement(tag, text, className) {
  const element = document.createElement(tag);
  if (text) element.textContent = text;
  if (className) element.className = className;
  return element;
}

function ffSettings(settings) {
  document.querySelectorAll('[data-phone]').forEach(link => {
    const number = settings.phones?.[Number(link.dataset.phone)];
    if (!number) return;
    link.href = link.href.startsWith('tel:') ? 'tel:+' + number : 'https://wa.me/' + number;
    if (!('keepLabel' in link.dataset)) link.textContent = '+91 ' + number.slice(2, 7) + ' ' + number.slice(7);
  });
  if (settings.phones?.[0]) {
    const quote = document.querySelector('#quote-form');
    const fallback = document.querySelector('#quote-fallback');
    if (quote) quote.action = 'https://wa.me/' + settings.phones[0];
    if (fallback) fallback.href = 'https://wa.me/' + settings.phones[0];
    for (const anchor of document.querySelectorAll('a[href^="https://wa.me/919819576256?"]')) {
      const url = new URL(anchor.href);
      url.pathname = '/' + settings.phones[0];
      anchor.href = url.href;
    }
  }
  for (const element of document.querySelectorAll('[data-setting]')) {
    const type = element.dataset.setting;
    const value = settings[type];
    if (!value) continue;
    if (type === 'email') {
      element.href = 'mailto:' + value;
      element.textContent = value;
    } else if (type === 'instagram') {
      element.href = value;
    } else {
      element.textContent = value;
    }
    element.hidden = false;
  }
  document.querySelectorAll('[data-year]').forEach(node => { node.textContent = new Date().getFullYear(); });
}

function renderGallery(media) {
  const section = document.querySelector('#gallery');
  if (!section) return;
  const direct = location.pathname === '/gallery' || location.hash === '#gallery';
  const wall = section.querySelector('.photo-wall');
  section.hidden = !wall && !media.length && !direct;
  if (direct) section.scrollIntoView();
  if (!media.length) {
    document.querySelector('#gallery-alternative').hidden = Boolean(wall);
    return;
  }
  document.querySelectorAll('[data-gallery-link]').forEach(link => { link.hidden = false; });
  const grid = document.querySelector('#approved-gallery');
  const category = document.querySelector('#gallery-category');
  const dialog = document.querySelector('#gallery-viewer');
  function photo(item, small = false) {
    const image = ffElement('img');
    const url = '/api/site?photo=' + encodeURIComponent(item.id);
    image.src = url;
    if (small && item.width > 540) {
      image.srcset = url + '&size=small 540w, ' + url + ' ' + item.width + 'w';
      image.sizes = '(max-width: 760px) 90vw, 45vw';
    }
    image.alt = item.alt;
    image.width = item.width;
    image.height = item.height;
    image.loading = small ? 'lazy' : 'eager';
    image.decoding = 'async';
    return image;
  }
  for (const name of new Set(media.map(item => item.category))) category.add(new Option(name, name));
  function fill() {
    const items = media.filter(item => !category.value || item.category === category.value);
    grid.replaceChildren(...items.map(item => {
      const figure = ffElement('figure');
      const caption = ffElement('figcaption', item.caption);
      if (item.kind === 'photo') {
        const button = ffElement('button');
        button.type = 'button';
        button.setAttribute('aria-label', 'Enlarge photograph: ' + item.caption);
        button.append(photo(item, true));
        button.addEventListener('click', () => {
          dialog.querySelector('figure').replaceChildren(photo(item), caption.cloneNode(true));
          dialog.showModal();
        });
        figure.append(button, caption);
      } else {
        const link = ffElement('a', 'Watch ' + item.caption, 'btn btn-outline');
        link.href = item.videoUrl;
        figure.append(caption, link);
        if (item.transcript) {
          const details = ffElement('details');
          details.append(ffElement('summary', 'Transcript'), ffElement('p', item.transcript));
          figure.append(details);
        }
      }
      return figure;
    }));
    document.querySelector('#gallery-results').textContent = items.length + ' gallery items shown.';
  }
  document.querySelector('#gallery-filters').hidden = false;
  category.addEventListener('change', fill);
  fill();
}

const analyticsEvents = new Set(['menu_view', 'whatsapp_click', 'phone_click', 'callback_submitted', 'review_submitted']);
function enableAnalytics() {
  window.va ??= (...args) => (window.vaq ??= []).push(args);
  window.va('beforeSend', event => {
    const url = new URL(event.url, location.origin);
    if (url.origin !== location.origin || url.pathname.startsWith('/review-admin')) return null;
    return { ...event, url: url.origin + url.pathname };
  });
  window.ffTrack = name => {
    if (analyticsEvents.has(name)) window.va('event', { name });
  };
  const analytics = ffElement('script');
  analytics.src = '/_vercel/insights/script.js';
  analytics.defer = true;
  document.head.append(analytics);
  document.addEventListener('click', event => {
    const link = event.target.closest('a[href]');
    if (link?.protocol === 'tel:') window.ffTrack('phone_click');
    if (link?.hostname === 'wa.me') window.ffTrack('whatsapp_click');
    if (link && ['/menu','/banana-menu','/house-party'].includes(link.pathname)) window.ffTrack('menu_view');
  });
  if (['/menu','/banana-menu','/house-party'].includes(location.pathname)) window.ffTrack('menu_view');
}

ffSettings({});
ffJson('/api/site').then(({ media, settings, analytics }) => {
  ffSettings(settings);
  renderGallery(media);
  if (analytics) enableAnalytics();
}).catch(() => renderGallery([]));

const callbackForm = document.querySelector('#callback-form');
if (callbackForm) {
  let id;
  callbackForm.addEventListener('submit', async event => {
    event.preventDefault();
    const button = callbackForm.querySelector('button[type=submit]');
    const status = callbackForm.querySelector('[data-form-status]');
    if (button.disabled) return;
    const data = Object.fromEntries(new FormData(callbackForm));
    id ??= crypto.randomUUID();
    status.textContent = 'Saving your callback request…';
    button.disabled = true;
    try {
      await ffPost(callbackForm.action, { ...data, submissionId: id, guests: Number(data.guests), consent: data.consent === 'on' });
      status.textContent = 'Your callback request was received.';
      callbackForm.reset();
      id = undefined;
      window.ffTrack?.('callback_submitted');
    } catch (error) {
      status.textContent = error.message;
    } finally {
      button.disabled = false;
    }
  });
}
