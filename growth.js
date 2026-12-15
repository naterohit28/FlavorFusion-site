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
  const selectedMenu = menuLink?.dataset.quoteMenu;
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
