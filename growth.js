const quoteForm = document.querySelector('#quote-form');
if (quoteForm) {
  const occasion = quoteForm.elements.namedItem('occasion');
  const area = quoteForm.elements.namedItem('area');
  const selectedOccasion = new URLSearchParams(window.location.search).get('occasion');
  if ([...occasion.options].some(option => option.value && option.value === selectedOccasion)) {
    occasion.value = selectedOccasion;
  }

  const validateArea = () => area.setCustomValidity(area.value.trim().length < 2 ? 'Enter the area or neighbourhood where your event will take place.' : '');
  area.addEventListener('invalid', validateArea);
  area.addEventListener('input', () => area.setCustomValidity(''));

  quoteForm.addEventListener('submit', event => {
    event.preventDefault();
    validateArea();
    if (!quoteForm.reportValidity()) return;

    const data = new FormData(quoteForm);
    const guests = quoteForm.elements.namedItem('guests').valueAsNumber;
    const message = [
      'Hi Flavor Fusion, I’d like a catering quote.',
      `Occasion: ${occasion.selectedOptions[0].textContent.trim()}`,
      `Estimated guests: ${guests}`,
      `Area: ${area.value.trim()}`,
      `Menu style / dietary needs: ${data.get('menu-style')}`,
    ];
    const whatsapp = new URL(quoteForm.action);
    whatsapp.searchParams.set('text', message.join('\n'));
    window.location.assign(whatsapp.href);
  });

  quoteForm.hidden = false;
  document.querySelector('#quote-fallback').hidden = true;
}

const reviewForm = document.querySelector('#review-form');
if (reviewForm) {
  const displayName = reviewForm.elements.namedItem('display-name');
  const comment = reviewForm.elements.namedItem('comment');
  displayName.addEventListener('input', () => displayName.setCustomValidity(''));
  comment.addEventListener('input', () => comment.setCustomValidity(''));

  reviewForm.addEventListener('submit', event => {
    event.preventDefault();
    displayName.setCustomValidity(displayName.value.trim() ? '' : 'Enter a display name.');
    comment.setCustomValidity(comment.value.trim() ? '' : 'Write a short review.');
    if (!reviewForm.reportValidity()) return;

    const data = new FormData(reviewForm);
    const message = [
      'Hi Flavor Fusion, I’d like to leave a review.',
      `Display name: ${displayName.value.trim()}`,
      `Occasion: ${data.get('occasion')}`,
      `Rating: ${data.get('rating')}/5 stars`,
      `Permission to publish on the website: ${data.has('publish') ? 'Yes' : 'No'}`,
      '',
      comment.value.trim(),
    ];
    const whatsapp = new URL(reviewForm.action);
    whatsapp.searchParams.set('text', message.join('\n'));
    window.location.assign(whatsapp.href);
  });

  reviewForm.hidden = false;
  document.querySelector('#review-fallback').hidden = true;
}

const gallery = document.querySelector('.gallery-mosaic');
const galleryFilters = document.querySelector('[data-gallery-filters]');
if (gallery && galleryFilters) {
  galleryFilters.addEventListener('change', event => {
    const filter = event.target;
    if (!filter.matches('input[name="gallery-type"]')) return;
    let visible = 0;
    gallery.querySelectorAll('[data-gallery-type]').forEach(card => {
      card.hidden = filter.value !== 'all' && card.dataset.galleryType !== filter.value;
      if (!card.hidden) visible++;
    });
    gallery.dispatchEvent(new Event('gallery-filter'));
    document.querySelector('#gallery-status').textContent = `${visible} ${visible === 1 ? 'photo' : 'photos'} shown`;
  });
  galleryFilters.hidden = false;
}
