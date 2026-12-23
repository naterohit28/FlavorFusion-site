const reviewForm = document.querySelector('#review-form');
if (reviewForm) {
  // An event or withdrawal link opened on /review can be a same-document
  // navigation. Run the normal token setup, including clearing the fragment.
  window.addEventListener('hashchange', () => {
    if (location.pathname === '/review' && /^#(event|withdraw)=/.test(location.hash)) location.reload();
  });
  const url = new URL(location.href);
  const link = new URLSearchParams(url.hash.slice(1));
  let eventToken = link.get('event');
  const withdrawalCode = link.get('withdraw');
  if (eventToken || withdrawalCode) {
    url.hash = '';
    history.replaceState(history.state, '', url.pathname + url.search);
  }
  const button = reviewForm.querySelector('button[type=submit]');
  const status = document.querySelector('#review-status');
  const receipt = document.querySelector('#review-receipt');
  const eventNotice = document.querySelector('#review-event');
  const withdrawal = document.querySelector('#review-withdraw');
  let linkedEvent;
  // An event QR already carries these answers, so guests only see the questions left to them.
  function applyEvent() {
    if (!linkedEvent) return;
    reviewForm.elements.namedItem('occasion').value = linkedEvent.category;
    reviewForm.elements.namedItem('event-date').value = linkedEvent.date;
    for (const name of ['occasion', 'event-date', 'event-reference']) {
      reviewForm.elements.namedItem(name).parentElement.hidden = true;
    }
  }
  if (withdrawalCode) {
    withdrawal.hidden = false;
    const withdrawButton = withdrawal.querySelector('button');
    withdrawButton.addEventListener('click', async () => {
      withdrawButton.disabled = true;
      try {
        await ffPost('/api/reviews', { action: 'withdraw', code: withdrawalCode });
        withdrawal.querySelector('p').textContent = 'Your review was withdrawn.';
      } catch (error) {
        withdrawal.querySelector('p').textContent = error.message;
        withdrawButton.disabled = false;
      }
    });
  } else {
    reviewForm.hidden = false;
    if (eventToken) {
      button.disabled = true;
      ffJson('/api/reviews?event=' + encodeURIComponent(eventToken)).then(({ event }) => {
        if (event) {
          linkedEvent = event;
          applyEvent();
          eventNotice.textContent = 'Event: ' + event.category + ' · ' + new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(event.date));
        } else {
          eventToken = null;
          eventNotice.textContent = 'This event link is no longer active. You can still leave a general review.';
        }
      }).catch(() => {
        eventToken = null;
        eventNotice.textContent = 'Event details could not be loaded. You can still leave a general review.';
      }).finally(() => { button.disabled = false; });
    }
  }

  let ids;
  reviewForm.addEventListener('submit', async event => {
    event.preventDefault();
    if (button.disabled) return;
    const data = new FormData(reviewForm);
    ids ??= { submissionId: crypto.randomUUID(), withdrawalCode: crypto.randomUUID() };
    receipt.hidden = true;
    status.textContent = 'Saving your review…';
    button.disabled = true;
    try {
      const result = await ffPost(reviewForm.action, {
        ...ids, displayName: data.get('display-name'), occasion: data.get('occasion'), rating: Number(data.get('rating')),
        comment: data.get('comment'), relationship: data.get('relationship'), eventDate: data.get('event-date'),
        eventReference: data.get('event-reference'), contact: data.get('contact'), event: eventToken,
        permission: data.has('publish'), website: data.get('website'),
      });
      status.textContent = data.has('publish') ? 'Thank you. Your review was received for verification.' : 'Thank you. Your private feedback was received.';
      receipt.querySelector('a').href = '/review#withdraw=' + encodeURIComponent(result.withdrawalCode);
      receipt.hidden = false;
      reviewForm.reset();
      applyEvent();
      ids = undefined;
      window.ffTrack?.('review_submitted');
    } catch (error) {
      status.textContent = error.message;
    } finally {
      button.disabled = false;
    }
  });
}

const publicReviews = document.querySelector('#published-reviews');
if (publicReviews) {
  const more = document.querySelector('#more-reviews');
  const error = document.querySelector('#reviews-error');
  const list = publicReviews.closest('.review-list');
  let cursor = null;
  let visible = 0;
  function showNext() {
    visible = Math.min(visible + 2, publicReviews.childElementCount);
    [...publicReviews.children].forEach((card, i) => { card.hidden = i >= visible; });
    more.hidden = visible === publicReviews.childElementCount && !cursor;
  }
  async function loadReviews() {
    publicReviews.setAttribute('aria-busy', 'true');
    more.disabled = true;
    try {
      const result = await ffJson('/api/reviews' + (cursor ? '?after=' + encodeURIComponent(cursor) : ''));
      publicReviews.append(...result.reviews.map(review => {
        const card = ffElement('article');
        const stars = ffElement('span', '★'.repeat(review.rating), 'tm-rating');
        stars.setAttribute('role', 'img');
        stars.setAttribute('aria-label', review.rating + ' out of 5 stars');
        card.append(ffElement('h3', review.displayName), ffElement('p', review.occasion), stars, ffElement('blockquote', review.comment));
        if (review.verified) card.append(ffElement('p', review.verified, 'v2-label'));
        if (review.response) {
          const reply = ffElement('div', '', 'v2-owner-reply');
          reply.append(ffElement('strong', 'Flavor Fusion response'), ffElement('p', review.response));
          card.append(reply);
        }
        return card;
      }));
      cursor = result.next;
      showNext();
      error.hidden = true;
      list.hidden = !publicReviews.childElementCount;
    } catch {
      error.hidden = list.hidden = false;
    } finally {
      publicReviews.removeAttribute('aria-busy');
      more.disabled = false;
    }
  }
  more.addEventListener('click', () => {
    if (visible < publicReviews.childElementCount) showNext();
    else loadReviews();
  });
  // Reserve the review list before navigation positions a direct review or FAQ link.
  if (['/review', '/faq'].includes(location.pathname) || ['#review', '#faq'].includes(location.hash)) {
    loadReviews();
  } else if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        observer.disconnect();
        loadReviews();
      }
    }, { rootMargin: '400px' });
    observer.observe(document.querySelector('#testimonials'));
  } else {
    loadReviews();
  }
}
