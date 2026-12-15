const ownerTools = document.querySelector('#owner-tools');
const ownerLogin = document.querySelector('#owner-login');
const ownerStatus = document.querySelector('#owner-status');
const passwordForm = document.querySelector('#owner-password');
const reviewFilter = document.querySelector('#review-state');
let records, googleScript;

function node(tag, text, attrs = {}) {
  const element = document.createElement(tag);
  if (text) element.textContent = text;
  for (const [key, value] of Object.entries(attrs)) element.setAttribute(key, value);
  return element;
}

function button(label, click) {
  const control = node('button', label, { type: 'button' });
  control.addEventListener('click', () => run(control, click));
  return control;
}

function labelled(label, control) {
  const wrapper = node('label', label);
  wrapper.append(control);
  return wrapper;
}

function download(label, href) {
  return node('a', label, { href, download: '' });
}

async function api(url = '/api/owner', options) {
  const response = await fetch(url, options);
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(result.error || 'This request could not be completed.');
    error.status = response.status;
    throw error;
  }
  return result;
}

function command(action, value) {
  return api('/api/owner?action=' + action, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(value) });
}

async function run(control, task) {
  if (control?.disabled) return;
  if (control) control.disabled = true;
  try {
    await task();
  } catch (error) {
    if (error.status === 401 && !ownerTools.hidden) {
      await signedOut('Your session ended. Sign in again.').catch(() => {});
    }
    ownerStatus.textContent = error.message;
  } finally {
    if (control) control.disabled = false;
  }
}

async function load() {
  records = await api();
  renderReviews();
  renderEvents();
  renderMedia();
  renderLeads();
  const values = { ...records.settings, primary: records.settings.phones?.[0], secondary: records.settings.phones?.[1] };
  for (const input of document.querySelector('#owner-settings').elements) {
    if (input.name) input.value = values[input.name] || '';
  }
  ownerLogin.hidden = true;
  ownerTools.hidden = false;
}

async function mutate(action, value, message = 'Saved.') {
  await command(action, value);
  await load();
  ownerStatus.textContent = message;
}

async function signedOut(message) {
  records = undefined;
  ownerTools.hidden = true;
  for (const id of ['owner-reviews','owner-events','owner-media','owner-leads']) document.getElementById(id).replaceChildren();
  for (const form of ownerTools.querySelectorAll('form')) form.reset();
  ownerLogin.hidden = false;
  const config = await api('/api/owner?action=signin');
  ownerStatus.textContent = message || 'Sign in to manage the website.';
  passwordForm.hidden = config.mode !== 'passcode';
  const googleButton = document.querySelector('#owner-google');
  googleButton.hidden = config.mode !== 'google';
  if (config.mode === 'google') {
    googleScript ??= new Promise((resolve, reject) => {
      const script = node('script', '', { src: 'https://accounts.google.com/gsi/client', async: '' });
      script.onload = resolve;
      script.onerror = () => reject(new Error('Google Sign-In could not be loaded.'));
      document.head.append(script);
    });
    await googleScript;
    googleButton.replaceChildren();
    google.accounts.id.initialize({
      client_id: config.clientId, nonce: config.nonce,
      callback: ({ credential }) => run(null, async () => {
        await command('signin', { credential });
        await load();
        ownerStatus.textContent = 'Signed in.';
      }),
    });
    google.accounts.id.renderButton(googleButton, { theme: 'outline', size: 'large', text: 'signin_with' });
  }
}

passwordForm.addEventListener('submit', event => {
  event.preventDefault();
  run(passwordForm.querySelector('button'), async () => {
    await command('signin', Object.fromEntries(new FormData(passwordForm)));
    passwordForm.reset();
    await load();
    ownerStatus.textContent = 'Signed in.';
  });
});
document.querySelector('#owner-signout').addEventListener('click', event => run(event.currentTarget, async () => {
  await api('/api/owner?action=signin', { method: 'DELETE' });
  await signedOut('Signed out.');
}));

function renderReviews() {
  const filter = reviewFilter.value;
  const panels = records.reviews.filter(review => filter === 'pending'
    ? ['pending','verification-requested','verified'].includes(review.status)
    : filter === 'closed' ? ['withdrawn','rejected'].includes(review.status) : review.status === filter);
  const root = document.querySelector('#owner-reviews');
  root.replaceChildren(...panels.map(review => {
    const card = node('article', '', { class: 'owner-card' });
    card.append(node('h3', review.displayName), node('p', [review.occasion, review.relationship, review.eventDate, review.rating + '/5', review.status].filter(Boolean).join(' · ')),
      node('blockquote', review.comment), node('p', review.permission ? 'Permission to publish recorded.' : 'Private submission. Publication permission was withheld.'));
    const event = records.events.find(item => item.id === review.eventId);
    if (event) card.append(node('p', 'QR event: ' + event.category + ' · ' + event.date + (event.reference ? ' · ' + event.reference : '')));
    if (review.eventReference) card.append(node('p', 'Reference: ' + review.eventReference));
    if (review.contact) card.append(node('p', 'Private verification contact: ' + review.contact));
    if (review.verification) card.append(node('p', review.verification.type + ': ' + review.verification.note));
    if (review.history?.length) {
      const history = node('details');
      history.append(node('summary', 'Moderation history'));
      for (const entry of review.history) history.append(node('p', entry.action + ' · ' + new Date(entry.at).toLocaleString() + (entry.note ? ' · ' + entry.note : '')));
      card.append(history);
    }
    if (review.status === 'withdrawn') return card;
    const input = node('textarea', '', { rows: '2', maxlength: '500' });
    const choose = node('select');
    for (const name of ['Booking record','Attendee confirmation']) choose.add(new Option(name, name));
    const actions = node('div', '', { class: 'owner-actions' });
    const reviewAction = (label, operation) => button(label, () => mutate('review', { id: review.id, operation, note: input.value, evidence: choose.value }));
    card.append(labelled('Internal verification or rejection note', input), actions);
    if (review.permission && ['pending','verification-requested','verified'].includes(review.status)) {
      card.insertBefore(labelled('Evidence type', choose), actions);
      actions.append(reviewAction('Mark verified', 'verify'));
    }
    if (review.status === 'verified') actions.append(reviewAction('Approve and publish', 'publish'));
    if (review.status === 'published') {
      const reply = node('textarea', '', { rows: '3', maxlength: '600' });
      reply.value = review.response?.text || '';
      card.append(labelled('Public response', reply),
        button('Save public response', () => mutate('review', { id: review.id, operation: 'reply', reply: reply.value })));
      actions.append(reviewAction('Unpublish', 'unpublish'));
    } else if (review.status !== 'rejected') {
      actions.append(reviewAction('Record verification requested', 'request'));
    }
    actions.append(reviewAction('Keep private', 'private'), reviewAction('Reject', 'reject'));
    return card;
  }));
  if (!panels.length) root.append(node('p', 'No reviews in this view.'));
}
reviewFilter.addEventListener('change', renderReviews);

function renderEvents() {
  const root = document.querySelector('#owner-events');
  root.replaceChildren(...records.events.map(event => {
    const card = node('article', '', { class: 'owner-card' });
    const url = '/api/owner?action=qr&id=' + encodeURIComponent(event.id);
    card.append(node('h3', event.category + ' · ' + event.date), node('p', event.disabled ? 'Disabled' : event.reference));
    if (event.disabled) return card;
    const actions = node('div', '', { class: 'owner-actions' });
    actions.append(download('PNG', url + '&format=png'), download('SVG', url + '&format=svg'),
      button('Copy review link', async () => {
        const { url: target } = await api(url + '&format=url');
        await navigator.clipboard.writeText(target);
        ownerStatus.textContent = 'Event review link copied.';
      }),
      button('Print card', async () => {
        const dialog = document.querySelector('#qr-print');
        const image = dialog.querySelector('img');
        image.src = url + '&format=png';
        await image.decode();
        dialog.showModal();
      }),
      button('Disable link', () => {
        if (confirm('Disable this event link? Guests can still use the general review form.')) return mutate('event', { id: event.id });
      }));
    card.append(actions);
    return card;
  }));
}
document.querySelector('#print-qr-button').addEventListener('click', () => print());

function renderMedia() {
  const root = document.querySelector('#owner-media');
  const categories = ['Weddings','Receptions','Corporate events','House parties','Traditional meals','Regional catering','Live counters','Buffet presentation','Food photography','Behind the scenes'];
  root.replaceChildren(...records.media.map((item, position) => {
    const card = node('article', '', { class: 'owner-card' });
    const form = node('form', '', { 'aria-label': 'Edit gallery item ' + (position + 1) });
    card.append(node('h3', (item.kind === 'video' ? 'Video' : 'Photo') + ' · ' + (item.published ? 'Published' : 'Private')));
    if (item.kind === 'photo') card.append(node('img', '', { src: '/api/site?photo=' + item.id + '&size=small', alt: item.alt || 'Photo in gallery catalogue' }));
    else card.append(node('a', 'Open video', { href: item.videoUrl }));
    const category = node('select', '', { name: 'category' });
    for (const type of categories) category.add(new Option(type, type, false, item.category === type));
    const caption = node('input', '', { name: 'caption', maxlength: '180' });
    caption.value = item.caption;
    const alt = node('input', '', { name: 'alt', maxlength: '240' });
    alt.value = item.alt;
    const approved = node('input', '', { name: 'approved', type: 'checkbox' });
    approved.checked = item.approved;
    const published = node('input', '', { name: 'published', type: 'checkbox' });
    published.checked = item.published;
    form.append(labelled('Category', category), labelled('Caption', caption));
    if (item.kind === 'photo') form.append(labelled('Image description', alt));
    else {
      const transcript = node('textarea', '', { name: 'transcript', maxlength: '3000', rows: '3' });
      transcript.value = item.transcript || '';
      const captions = node('input', '', { name: 'captionsConfirmed', type: 'checkbox' });
      captions.checked = item.captionsConfirmed;
      const label = labelled('Existing captions are adequate, or the video can be understood without sound', captions);
      label.className = 'owner-check';
      form.append(labelled('Transcript (if needed)', transcript), label);
    }
    const permission = labelled('Original Flavor Fusion or Suresh Caterers work with permission to publish', approved);
    const visibility = labelled('Published', published);
    permission.className = visibility.className = 'owner-check';
    const save = node('button', 'Save gallery item', { type: 'submit', class: 'service-button' });
    form.append(permission, visibility, save);
    form.addEventListener('submit', event => {
      event.preventDefault();
      run(save, () => mutate('media', { ...Object.fromEntries(new FormData(form)), id: item.id, approved: approved.checked,
        published: published.checked, captionsConfirmed: form.elements.namedItem('captionsConfirmed')?.checked ?? false }));
    });
    const order = node('div', '', { class: 'owner-actions' });
    if (position > 0) order.append(button('Move earlier', () => mutate('media', { id: item.id, operation: 'up' })));
    if (position < records.media.length - 1) order.append(button('Move later', () => mutate('media', { id: item.id, operation: 'down' })));
    card.append(form, order);
    return card;
  }));
  if (!records.media.length) root.append(node('p', 'No gallery items. Upload an approved original or add an official video link.'));
}

function renderLeads() {
  const root = document.querySelector('#owner-leads');
  root.replaceChildren(...records.leads.map(lead => {
    const card = node('article', '', { class: 'owner-card' });
    const select = node('select');
    for (const status of ['new','contacted','closed']) select.add(new Option(status, status, false, lead.status === status));
    select.addEventListener('change', () => run(select, () => mutate('lead', { id: lead.id, status: select.value })));
    card.append(node('h3', lead.name), node('a', lead.mobile, { href: 'tel:' + lead.mobile }),
      node('p', [lead.occasion, lead.date || 'Date undecided', lead.guests + ' guests', lead.area].join(' · ')), node('p', lead.notes), labelled('Enquiry status', select));
    return card;
  }));
  if (!records.leads.length) root.append(node('p', 'No callback enquiries.'));
}

function csvCell(value) {
  const text = String(value ?? '');
  return '"' + (/^[\s]*[=+\-@]/.test(text) ? "'" + text : text).replaceAll('"','""') + '"';
}
document.querySelector('#export-leads').addEventListener('click', () => {
  const keys = ['createdAt','name','mobile','occasion','date','guests','area','notes','status','consent'];
  const csv = ['\uFEFF' + keys.join(','), ...records.leads.map(lead => keys.map(key => csvCell(lead[key])).join(','))].join('\r\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
  node('a', '', { href: url, download: 'flavor-fusion-callbacks.csv' }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

function wireForm(id, action) {
  const form = document.getElementById(id);
  form.addEventListener('submit', event => {
    event.preventDefault();
    run(form.querySelector('button'), async () => {
      await mutate(action, Object.fromEntries(new FormData(form)));
      if (id !== 'owner-settings') form.reset();
    });
  });
}
wireForm('owner-event','event');
wireForm('owner-video','media');
wireForm('owner-settings','settings');
document.querySelector('#owner-upload').addEventListener('submit', event => {
  event.preventDefault();
  const form = event.currentTarget;
  const photo = form.elements.namedItem('photo').files[0];
  run(form.querySelector('button'), async () => {
    if (!photo || photo.size > 3 * 1024 * 1024) throw new Error('Select a photograph up to 3 MiB.');
    ownerStatus.textContent = 'Uploading private gallery photo…';
    await api('/api/owner?action=upload', { method: 'POST', headers: { 'Content-Type': photo.type }, body: photo });
    form.reset();
    await load();
    ownerStatus.textContent = 'Private photo uploaded. Add a caption and confirm rights before publishing.';
  });
});
run(null, async () => {
  try {
    await load();
    ownerStatus.textContent = '';
  } catch (error) {
    if (error.status !== 401) throw error;
    await signedOut();
  }
});
