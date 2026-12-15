const quoteForm = document.querySelector('#quote-form');
if (quoteForm) {
  const occasion = quoteForm.elements.namedItem('occasion');
  const area = quoteForm.elements.namedItem('area');
  const date = quoteForm.elements.namedItem('event-date');
  const undecided = quoteForm.elements.namedItem('date-undecided');
  const selected = new URLSearchParams(location.search).get('occasion');
  if ([...occasion.options].some(option => option.value && option.value === selected)) occasion.value = selected;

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
    whatsapp.searchParams.set('text', [
      'Hi Flavor Fusion, I’d like a catering quote.',
      'Occasion: ' + occasion.selectedOptions[0].textContent.trim(),
      'Event date: ' + (undecided.checked ? 'Not yet decided' : date.value),
      'Estimated guests: ' + data.get('guests'),
      'Area: ' + area.value.trim(),
      'Menu style / dietary needs: ' + data.get('menu-style'),
    ].join('\n'));
    window.ffTrack?.('whatsapp_click');
    location.assign(whatsapp.href);
  });
  quoteForm.hidden = false;
  document.querySelector('#quote-fallback').hidden = true;
}
