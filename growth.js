const quoteForm = document.querySelector('#quote-form');
if (quoteForm) {
  const occasion = quoteForm.elements.namedItem('occasion');
  const area = quoteForm.elements.namedItem('area');
  const date = quoteForm.elements.namedItem('event-date');
  const undecided = quoteForm.elements.namedItem('date-undecided');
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
  if ([...occasion.options].some(option => option.value && option.value === selected)) occasion.value = selected;
  if (selectedMenu) {
    const summary = document.querySelector('#quote-selection');
    document.querySelector('#quote-menu-name').textContent = selectedMenu;
    summary.hidden = false;
    quoteForm.setAttribute('aria-describedby', 'quote-help quote-selection');
  }

  function updateDate() {
    date.disabled = undecided.checked;
    date.required = !undecided.checked;
  }
  undecided.addEventListener('change', updateDate);
  updateDate();
  area.addEventListener('input', () => area.setCustomValidity(''));
  quoteForm.addEventListener('submit', event => {
    event.preventDefault();
    area.setCustomValidity(area.value.trim().length < 2 ? 'Enter the area or venue.' : '');
    if (!quoteForm.reportValidity()) return;
    const data = new FormData(quoteForm);
    const whatsapp = new URL(quoteForm.action);
    const message = [
      'Hi Flavor Fusion, I’d like a catering quote.',
      'Occasion: ' + occasion.selectedOptions[0].textContent.trim(),
      'Event date: ' + (undecided.checked ? 'Not yet decided' : date.value),
      'Estimated guests: ' + data.get('guests'),
      'Area: ' + area.value.trim(),
    ];
    if (selectedMenu) message.push('Menu to discuss: ' + selectedMenu);
    message.push('Menu style / dietary needs: ' + data.get('menu-style'));
    whatsapp.searchParams.set('text', message.join('\n'));
    window.ffTrack?.('whatsapp_click');
    location.assign(whatsapp.href);
  });
  quoteForm.hidden = false;
  document.querySelector('#quote-fallback').hidden = true;
}
