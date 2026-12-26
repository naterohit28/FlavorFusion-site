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
    ['banana-leaf-heritage', 'The Banana-Leaf Heritage Experience'],
    ['maratha-feast', 'A Time-Honoured Maratha Feast'],
  ]);
  const selectedMenu = menuLink?.dataset.quoteMenu ?? premiumMenus.get(menuId);
  const preset = [...occasion].find(option => option.value && option.value === selected);
  if (preset) preset.defaultChecked = true;
  if (selectedMenu) {
    const summary = document.querySelector('#quote-selection');
    document.querySelector('#quote-menu-name').textContent = selectedMenu;
    summary.hidden = false;
    quoteForm.setAttribute('aria-describedby', 'quote-help quote-selection');
  }

  const callback = document.querySelector('#callback-fields');
  const callbackButton = document.querySelector('#quote-callback');
  const notes = document.querySelector('#quote-notes');
  const extras = quoteForm.querySelector('.quote-extras');
  const name = document.querySelector('#callback-name');
  const mobile = document.querySelector('#callback-mobile');
  const status = quoteForm.querySelector('[data-form-status]');
  const range = document.querySelector('#quote-guests');
  const count = document.querySelector('#quote-count');
  const callbackCount = document.querySelector('#callback-count');
  const venue = document.querySelector('#quote-venue');
  const choice = () => quoteForm.querySelector('input[name="occasion"]:checked');
  const label = () => choice()?.labels[0].textContent.trim();
  const locationText = () => [venue.value.trim(), area.value].filter(Boolean).join(', ');
  const guestText = () => range.value === 'exact' ? (count.value && count.value + ' guests') : range.value;
  let submissionId;

  function updateSummary() {
    const exact = range.value === 'exact';
    count.parentElement.hidden = count.disabled = !exact;
    const houseParty = occasion.value === 'home';
    count.min = houseParty ? 20 : 1;
    count.max = houseParty ? 200 : 100000;
    const upperRange = houseParty ? '150–200 guests' : '150–400 guests';
    if (range.options[3].textContent !== upperRange) range.options[3].textContent = upperRange;
    range.options[4].disabled = houseParty;
    if (houseParty && range.selectedIndex === 4) range.value = '';
    callbackCount.parentElement.hidden = callbackCount.disabled = exact;
    callbackCount.min = [count.min, 20, 50, 150, 400][range.selectedIndex] ?? count.min;
    callbackCount.max = [count.max, 50, 150, Math.min(count.max, 400), 100000][range.selectedIndex] ?? count.max;
    document.querySelector('#summary-occasion').textContent = label() || 'Choose an occasion';
    document.querySelector('#summary-guests').textContent = guestText() || (exact ? 'Enter a guest count' : 'Select a range');
    document.querySelector('#summary-area').textContent = locationText() || 'Select an area';
  }

  // The existing lead register expects an integer. Never infer one from a range.
  function setCallbackOpen(open) {
    callback.hidden = callback.disabled = !open;
    callbackButton.formNoValidate = !open;
    callbackButton.setAttribute('aria-expanded', String(open));
    callbackButton.textContent = open ? 'Confirm Callback' : 'Request a Callback';
    updateSummary();
  }

  function eventDetails() {
    name.setCustomValidity(name.value.trim() ? '' : 'Enter your name.');
    mobile.setCustomValidity(/^\+?\d{10,15}$/.test(mobile.value.replace(/[\s()-]/g, '')) ? '' : 'Enter a mobile number with 10 to 15 digits.');
    for (const field of quoteForm.querySelectorAll('#event-fields input, #event-fields select, #event-fields textarea')) {
      if (!field.reportValidity()) return;
    }
    const style = quoteForm.elements.namedItem('menu-style').value;
    const preferences = [];
    if (selectedMenu) preferences.push('Menu to discuss: ' + selectedMenu);
    if (style) preferences.push('Menu style / dietary needs: ' + style);
    if (notes.value.trim()) preferences.push(notes.value.trim());
    return { option: choice(), preferences };
  }

  quoteForm.addEventListener('input', event => {
    event.target.setCustomValidity('');
    notes.setCustomValidity('');
    status.textContent = '';
    submissionId = undefined;
    if (event.target === range) callbackCount.value = '';
    updateSummary();
  });
  window.addEventListener('pageshow', updateSummary);

  document.querySelector('#quote-whatsapp').addEventListener('click', () => {
    notes.setCustomValidity('');
    const details = eventDetails();
    if (!details) return;
    const message = [
      'Hi Flavor Fusion, I’d like a catering quote.',
      'Occasion: ' + label(),
      'Estimated guests: ' + guestText(),
      'Area: ' + locationText(),
      'Event date: ' + (date.value || 'Not yet decided'),
      'Name: ' + name.value.trim(),
      'Phone / WhatsApp: ' + mobile.value.trim(),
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
      if (callbackCount.disabled) quoteForm.elements.namedItem('consent').focus();
      else callbackCount.focus();
      return;
    }
    const details = eventDetails();
    if (!details) return;
    const { option, preferences } = details;
    if (occasion.value === 'grazing') preferences.unshift(label());
    const requirements = preferences.join('\n');
    if (requirements.length > 600) {
      extras.open = true;
      notes.setCustomValidity('Please shorten the requirements by ' + (requirements.length - 600) + ' characters to include your menu choices.');
    }
    if (!quoteForm.reportValidity()) return;
    const fields = quoteForm.elements;
    const payload = {
      submissionId: submissionId ??= crypto.randomUUID(),
      name: name.value.trim(), mobile: mobile.value.trim(),
      occasion: option.dataset.callback, date: date.value, guests: (count.disabled ? callbackCount : count).valueAsNumber,
      area: locationText(), notes: requirements,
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
      if (!submissionId) setCallbackOpen(false);
      status.scrollIntoView({ block: 'nearest' });
    }
  });

  document.querySelector('#callback').addEventListener('show-callback', () => setCallbackOpen(true));
  setCallbackOpen(location.pathname === '/callback' || location.hash === '#callback');
  quoteForm.hidden = false;
  document.querySelector('#quote-fallback').hidden = true;
}
