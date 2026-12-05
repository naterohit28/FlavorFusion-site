async function reviewRequest(path = '/api/reviews', options) {
  const response = await fetch(path, options);
  const result = await response.json().catch(() => {
    throw new Error('Reviews are temporarily unavailable. Please try again later.');
  });
  if (!response.ok) throw new Error(result.error || 'Please try again.');
  return result;
}

const reviewForm = document.querySelector('#review-form');
if (reviewForm) {
  const displayName = reviewForm.elements.namedItem('display-name');
  const comment = reviewForm.elements.namedItem('comment');
  const submit = reviewForm.querySelector('button[type="submit"]');
  const status = document.querySelector('#review-status');
  let submissionId;

  displayName.addEventListener('input', () => displayName.setCustomValidity(''));
  comment.addEventListener('input', () => comment.setCustomValidity(''));
  reviewForm.addEventListener('submit', async event => {
    event.preventDefault();
    displayName.setCustomValidity(displayName.value.trim() ? '' : 'Enter a display name.');
    comment.setCustomValidity(comment.value.trim() ? '' : 'Write a short review.');
    if (submit.disabled || !reviewForm.reportValidity()) return;

    const data = new FormData(reviewForm);
    submissionId ??= crypto.randomUUID();
    submit.disabled = true;
    status.removeAttribute('data-error');
    status.textContent = 'Submitting your review…';
    try {
      await reviewRequest(reviewForm.action, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          submissionId,
          displayName: displayName.value.trim(),
          occasion: data.get('occasion'),
          rating: Number(data.get('rating')),
          comment: comment.value.trim(),
          permission: data.has('publish'),
          website: data.get('website'),
        }),
      });
      status.textContent = data.has('publish')
        ? 'Thank you. Your review has been submitted for approval.'
        : 'Thank you. Your feedback was submitted privately.';
      reviewForm.reset();
      submissionId = undefined;
    } catch (error) {
      status.setAttribute('data-error', '');
      status.textContent = error.message;
    } finally {
      submit.disabled = false;
    }
  });
  reviewForm.hidden = false;
}

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

const testimonials = document.querySelector('#testimonials .tm-grid');
if (testimonials) {
  const anchors = document.querySelector('#testimonials');
  const loadReviews = async () => {
    try {
      const { reviews } = await reviewRequest();
      testimonials.prepend(...reviews.map(review => {
        const card = element('article', '', 'tm-card');
        const mark = element('div', '“', 'tm-quote-mark');
        mark.setAttribute('aria-hidden', 'true');
        const rating = element('div', '★'.repeat(review.rating), 'tm-rating');
        rating.setAttribute('role', 'img');
        rating.setAttribute('aria-label', `${review.rating} out of 5 stars`);
        const meta = element('div', '', 'tm-meta');
        const person = element('div', '', 'tm-person');
        person.append(element('div', review.displayName, 'tm-name'), element('div', review.occasion, 'tm-event'));
        meta.append(person);
        card.append(mark, element('p', review.comment, 'tm-body review-text'), rating, meta);
        return card;
      }));
    } catch {
      // Existing testimonials remain available if the review service is down.
    }
  };
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      observer.disconnect();
      loadReviews();
    }, { rootMargin: '300px' });
    observer.observe(anchors);
  } else {
    loadReviews();
  }
}

const moderationForm = document.querySelector('#moderation-login');
if (moderationForm) {
  const passcode = document.querySelector('#moderation-passcode');
  const status = document.querySelector('#moderation-status');
  const queue = document.querySelector('#moderation-queue');
  let sessionPasscode = '';

  function signOut(message) {
    sessionPasscode = '';
    queue.hidden = true;
    queue.querySelectorAll('#pending-reviews, #published-reviews').forEach(list => list.replaceChildren());
    moderationForm.hidden = false;
    passcode.value = '';
    status.textContent = message;
    passcode.focus();
  }

  async function loadQueue() {
    const { reviews } = await reviewRequest('/api/reviews?moderation=1', {
      headers: { Authorization: `Bearer ${sessionPasscode}` },
    });
    showReviews('#pending-reviews', reviews.filter(review => !review.publishedAt));
    showReviews('#published-reviews', reviews.filter(review => review.publishedAt));
  }

  function showReviews(selector, reviews) {
    const list = document.querySelector(selector);
    list.replaceChildren();
    if (!reviews.length) list.append(element('p', 'No reviews here.'));
    for (const review of reviews) {
      const card = element('article', '', 'review-entry');
      const summary = `${review.occasion} · ${review.rating}/5 stars`;
      card.append(element('h3', review.displayName), element('p', summary), element('p', review.comment, 'review-text'));
      if (!review.permission) card.append(element('p', 'Private feedback. Publication permission was not given.'));
      const actions = element('div', '', 'review-actions');
      if (review.permission && !review.publishedAt) actions.append(actionButton('Publish', review));
      actions.append(actionButton('Remove', review));
      card.append(actions);
      list.append(card);
    }
  }

  function actionButton(label, review) {
    const button = element('button', label, 'service-button');
    button.type = 'button';
    button.setAttribute('aria-label', `${label} review from ${review.displayName}`);
    button.addEventListener('click', async () => {
      if (label === 'Remove' && !window.confirm('Remove this review permanently?')) return;
      button.disabled = true;
      try {
        await reviewRequest('/api/reviews', {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${sessionPasscode}`,
          },
          body: JSON.stringify({ id: review.id, action: label.toLowerCase() }),
        });
        status.textContent = label === 'Publish' ? 'Review published.' : 'Review removed.';
        await loadQueue();
      } catch (error) {
        status.textContent = error.message;
      } finally {
        button.disabled = false;
      }
    });
    return button;
  }

  moderationForm.addEventListener('submit', async event => {
    event.preventDefault();
    const button = moderationForm.querySelector('button');
    if (button.disabled) return;
    button.disabled = true;
    sessionPasscode = passcode.value.trim();
    try {
      await loadQueue();
      passcode.value = '';
      moderationForm.hidden = true;
      queue.hidden = false;
      status.textContent = 'Review queue opened.';
      document.querySelector('#moderation-sign-out').focus();
    } catch (error) {
      signOut(error.message);
    } finally {
      button.disabled = false;
    }
  });
  document.querySelector('#moderation-sign-out').addEventListener('click', () => signOut('Signed out.'));
  moderationForm.hidden = false;
}
