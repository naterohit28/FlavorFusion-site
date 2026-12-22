const quoteForm = document.querySelector('#quote-form');
if (quoteForm) {
  const occasion = quoteForm.elements.namedItem('occasion');
  const area = quoteForm.elements.namedItem('area');
  const date = quoteForm.elements.namedItem('date');
  const quoteParams = new URLSearchParams(location.search);
  const selected = quoteParams.get('occasion');
  const menuId = quoteParams.get('menu');
  const menuLink = [...document.querySelectorAll('a[data-quote-menu]')].find(link =>
    new URL(link.href).searchParams.get('menu') === menuId
  );
  // The premium links live on a separate page. Only accept known menu IDs.
  const premiumMenus = new Map([
    ['royal-heritage', 'The Royal Heritage Experience'],
    ['imperial-fusion', 'The Imperial Fusion Feast'],
    ['satvik-heritage', 'The Satvik Heritage Collection'],
    ['grand-luxe', 'The Grand Luxe Celebration'],
    ['banana-leaf-heritage', 'The Banana Leaf Heritage Experience'],
    ['maratha-feast', 'A Time-Honoured Maratha Feast'],
  ]);
  const selectedMenu = menuLink?.dataset.quoteMenu ?? premiumMenus.get(menuId);
  const preset = [...occasion.options].find(option => option.value && option.value === selected);
  if (preset) preset.defaultSelected = true;
  if (selectedMenu) {
    const summary = document.querySelector('#quote-selection');
    document.querySelector('#quote-menu-name').textContent = selectedMenu;
    summary.hidden = false;
    quoteForm.setAttribute('aria-describedby', 'quote-help quote-selection');
  }

  const callback = document.querySelector('#callback-fields');
  const callbackButton = document.querySelector('#quote-callback');
  const whatsappButton = document.querySelector('#quote-whatsapp');
  const notes = document.querySelector('#quote-notes');
  const extras = quoteForm.querySelector('.quote-extras');
  const name = document.querySelector('#callback-name');
  const mobile = document.querySelector('#callback-mobile');
  const status = quoteForm.querySelector('[data-form-status]');
  let submissionId;

  function setCallbackOpen(open) {
    callback.hidden = callback.disabled = !open;
    callbackButton.formNoValidate = !open;
    callbackButton.setAttribute('aria-expanded', String(open));
    callbackButton.textContent = open ? 'Confirm Callback' : 'Request a Callback';
  }

  function eventDetails() {
    area.setCustomValidity(area.value.trim().length < 2 ? 'Enter the area or venue.' : '');
    for (const field of document.querySelectorAll('#event-fields input, #event-fields select, #event-fields textarea')) {
      if (!field.reportValidity()) return;
    }
    const option = occasion.selectedOptions[0];
    const guests = quoteForm.elements.namedItem('guests').valueAsNumber;
    const style = quoteForm.elements.namedItem('menu-style').value;
    const preferences = [];
    if (selectedMenu) preferences.push('Menu to discuss: ' + selectedMenu);
    if (style) preferences.push('Menu style / dietary needs: ' + style);
    if (notes.value.trim()) preferences.push(notes.value.trim());
    return { option, guests, preferences };
  }

  quoteForm.addEventListener('input', event => {
    event.target.setCustomValidity('');
    notes.setCustomValidity('');
    status.textContent = '';
    submissionId = undefined;
  });

  whatsappButton.addEventListener('click', () => {
    // Only the shared event fields belong in the WhatsApp draft.
    notes.setCustomValidity('');
    const details = eventDetails();
    if (!details) return;
    const message = [
      'Hi Flavor Fusion, I’d like a catering quote.',
      'Occasion: ' + details.option.textContent.trim(),
      'Event date: ' + (date.value || 'Not yet decided'),
      'Estimated guests: ' + details.guests,
      'Area: ' + area.value.trim(),
      ...details.preferences,
    ];
    const whatsapp = new URL(document.querySelector('#quote-fallback').href);
    whatsapp.searchParams.set('text', message.join('\n'));
    window.ffTrack?.('whatsapp_click');
    location.assign(whatsapp.href);
  });

  quoteForm.addEventListener('submit', async event => {
    event.preventDefault();
    if (callbackButton.disabled) return;
    if (callback.hidden) {
      setCallbackOpen(true);
      name.focus();
      return;
    }
    const details = eventDetails();
    if (!details) return;
    const { option, guests, preferences } = details;
    // The existing lead register groups grazing enquiries under Other.
    if (occasion.value === 'grazing') preferences.unshift(option.textContent.trim());
    const requirements = preferences.join('\n');
    if (requirements.length > 600) {
      extras.open = true;
      notes.setCustomValidity('Please shorten the requirements by ' + (requirements.length - 600) + ' characters to include your menu choices.');
    }
    name.setCustomValidity(name.value.trim() ? '' : 'Enter your name.');
    mobile.setCustomValidity(/^\+?\d{10,15}$/.test(mobile.value.replace(/[\s()-]/g, '')) ? '' : 'Enter a mobile number with 10 to 15 digits.');
    if (!quoteForm.reportValidity()) return;
    const fields = quoteForm.elements;
    const payload = {
      submissionId: submissionId ??= crypto.randomUUID(),
      name: name.value.trim(), mobile: mobile.value.trim(),
      occasion: option.dataset.callback, date: date.value, guests,
      area: area.value.trim(), notes: requirements,
      consent: fields.namedItem('consent').checked,
      website: fields.namedItem('website').value,
    };
    const controls = [...fields].filter(field => !field.disabled);
    controls.forEach(field => { field.disabled = true; });
    status.textContent = 'Saving your callback request…';
    try {
      const result = await ffPost(quoteForm.action, payload);
      if (result.accepted !== true) throw new Error('We couldn’t confirm your request. Please try again.');
      quoteForm.reset();
      extras.open = false;
      submissionId = undefined;
      status.textContent = 'Your callback request was received.';
      window.ffTrack?.('callback_submitted');
    } catch (error) {
      status.textContent = error.message;
    } finally {
      controls.forEach(field => { field.disabled = false; });
      status.scrollIntoView({ block: 'nearest' });
    }
  });

  document.querySelector('#callback').addEventListener('show-callback', () => setCallbackOpen(true));
  setCallbackOpen(location.pathname === '/callback' || location.hash === '#callback');
  quoteForm.hidden = false;
  document.querySelector('#quote-fallback').hidden = true;
}
