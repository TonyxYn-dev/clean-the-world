import {
  ADDONS,
  BUSINESS,
  FREQUENCIES,
  SEASONAL,
  SERVICES,
  addDaysISO,
  calculateQuote,
  formatDateLong,
  formatTime,
  isSeasonActive,
  isSunday,
  isValidDateISO,
  isWithinBookingWindow,
  money,
  serviceById,
  todayISO
} from './services.js';

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const seasonOn = isSeasonActive(todayISO());
const SNOW_KEY = 'ctw-snow';
const STORAGE_DOWN_MESSAGE = `Online booking is temporarily unavailable. Please WhatsApp ${BUSINESS.phoneDisplay} and we'll reserve your slot.`;

const root = document.documentElement;
const body = document.body;
const header = $('#site-header');
const navToggle = $('#nav-toggle');
const mainNav = $('#main-nav');
const servicesGrid = $('#services-grid');
const form = $('#booking-form');
const shell = $('#booking-shell');
const successPanel = $('#booking-success');
const nextButton = $('#next-step');
const prevButton = $('#prev-step');
const submitButton = $('#submit-booking');
const stepperBar = $('#stepper-bar');
const serviceOptions = $('#service-options');
const variantOptions = $('#variant-options');
const variantBlock = $('#variant-block');
const sizeOptions = $('#size-options');
const addonOptions = $('#addon-options');
const addonsBlock = $('#addons-block');
const frequencyOptions = $('#frequency-options');
const frequencyBlock = $('#frequency-block');
const dateInput = $('#booking-date');
const slotOptions = $('#slot-options');
const slotHint = $('#slot-hint');
const formError = $('#form-error');
const quoteService = $('#quote-service');
const quoteDetails = $('#quote-details');
const quoteLines = $('#quote-lines');
const quoteTotal = $('#quote-total');
const quoteSeason = $('#quote-season');

let availabilityRequest = null;

const state = {
  step: 1,
  serviceId: 'house',
  variantId: '',
  sizeId: '',
  frequencyId: 'one-time',
  addonIds: [],
  date: '',
  time: '',
  availability: null,
  submitting: false,
  requestId: newRequestId()
};

/* ------------------------------------------------------------------ utils */

function newRequestId() {
  if (window.crypto?.randomUUID) return window.crypto.randomUUID();
  return `req-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (character) => {
    const map = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
    return map[character];
  });
}

function shortDate(dateISO) {
  if (!isValidDateISO(dateISO)) return '';
  const [year, month, day] = dateISO.split('-').map(Number);
  return new Intl.DateTimeFormat('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC'
  }).format(new Date(Date.UTC(year, month - 1, day)));
}

function icon(name, extraClass = '') {
  return `<svg class="icon ${extraClass}" aria-hidden="true"><use href="#icon-${name}"></use></svg>`;
}

function firstOpenDate(offset = 1) {
  let date = addDaysISO(todayISO(), Math.max(1, offset));
  for (let attempts = 0; attempts < 7; attempts += 1) {
    if (!isSunday(date)) return date;
    date = addDaysISO(date, 1);
  }
  return date;
}

function currentService() {
  return serviceById(state.serviceId) || SERVICES[0];
}

function scrollToElement(element, offset = 20) {
  if (!element) return;
  const top = element.getBoundingClientRect().top + window.scrollY - offset;
  window.scrollTo({ top, behavior: prefersReducedMotion.matches ? 'auto' : 'smooth' });
}

/* ---------------------------------------------------------- static setup */

function fillBusinessDetails() {
  $$('[data-phone-link]').forEach((link) => {
    link.href = BUSINESS.phoneHref;
  });
  $$('[data-phone-text]').forEach((node) => {
    node.textContent = BUSINESS.phoneDisplay;
  });
  $$('[data-email-link]').forEach((link) => {
    link.href = `mailto:${BUSINESS.email}`;
  });
  $$('[data-email-text]').forEach((node) => {
    node.textContent = BUSINESS.email;
  });
  $$('[data-address-text]').forEach((node) => {
    node.textContent = BUSINESS.address;
  });
  $$('[data-whatsapp-link]').forEach((link) => {
    link.href = `https://wa.me/${BUSINESS.whatsappNumber}`;
  });

  const socials = $('[data-socials]');
  if (socials) {
    const links = BUSINESS.socials.map((social) => {
      const iconName = social.icon.replace(/^icon-/, '');
      return `<a href="${escapeHtml(social.href)}" target="_blank" rel="noopener" aria-label="${escapeHtml(BUSINESS.name)} on ${escapeHtml(social.label)}" title="${escapeHtml(social.handle || social.label)}">${icon(iconName)}</a>`;
    }).join('');
    socials.innerHTML = `${links}<a href="https://wa.me/${BUSINESS.whatsappNumber}" target="_blank" rel="noopener" aria-label="Message ${escapeHtml(BUSINESS.name)} on WhatsApp">${icon('whatsapp')}</a>`;
  }

  const year = $('#year');
  if (year) year.textContent = String(new Date().getFullYear());
}

function setupSeason() {
  if (!seasonOn) {
    body.classList.add('season-off');
    const topbar = $('.topbar');
    if (topbar) topbar.hidden = true;
    return;
  }

  body.classList.remove('season-off');
  const ribbon = $('[data-seasonal-ribbon]');
  if (ribbon) ribbon.textContent = SEASONAL.ribbon;
  $$('[data-season-code]').forEach((node) => {
    node.textContent = SEASONAL.code;
  });
}

function renderServices() {
  const cards = SERVICES.map((service) => `
    <a class="service-card reveal" href="#booking" data-service-link="${service.id}" aria-label="Book ${escapeHtml(service.name)} from ${escapeHtml(money(service.price))}">
      <div class="service-media">
        <img src="${service.image}" alt="${escapeHtml(service.alt)}" width="1000" height="750" loading="lazy">
        <span class="service-tag ${service.id === 'lawn' ? 'tag-festive' : ''}">${escapeHtml(service.tag)}</span>
      </div>
      <div class="service-body">
        <div class="service-topline">
          <h3>${escapeHtml(service.name)}</h3>
        </div>
        <p>${escapeHtml(service.blurb)}</p>
        <span class="service-link">
          <span>From ${escapeHtml(money(service.price))} <small>· ${escapeHtml(service.unit)}</small></span>
          <span class="service-arrow">${icon('arrow-up-right')}</span>
        </span>
      </div>
    </a>
  `).join('');

  const cta = seasonOn ? `
    <a class="service-cta-card reveal" href="#booking" data-service-link="house">
      ${icon('snowflake', 'cta-flake')}
      <div>
        <span class="cta-kicker">${icon('gift')} The festive edit</span>
        <h3>Hosting this Christmas? Let us handle the shine.</h3>
        <p>Book any clean for a December date and save 15% — then get back to the good part.</p>
      </div>
      <span class="cta-link">Plan my festive clean ${icon('arrow-right')}</span>
    </a>
  ` : `
    <a class="service-cta-card reveal" href="#booking" data-service-link="house">
      ${icon('sparkles', 'cta-flake')}
      <div>
        <span class="cta-kicker">${icon('sparkles')} Not sure where to start?</span>
        <h3>Tell us what your space needs. We'll shape the clean.</h3>
        <p>Mix services, add the fiddly extras, and see your estimate in real time.</p>
      </div>
      <span class="cta-link">Build my clean ${icon('arrow-right')}</span>
    </a>
  `;

  servicesGrid.innerHTML = cards + cta;
}

/* ----------------------------------------------------------- booking UI */

function defaultSize(service) {
  return (service.sizes[1] || service.sizes[0]).id;
}

function defaultVariant(service) {
  return service.variants?.[0]?.id || '';
}

function setInitialState() {
  const service = currentService();
  state.variantId = defaultVariant(service);
  state.sizeId = defaultSize(service);
  state.frequencyId = 'one-time';
  state.addonIds = [];
  state.time = '';
  state.date = firstOpenDate(1);
  state.availability = null;
  state.requestId = newRequestId();

  dateInput.min = addDaysISO(todayISO(), 1);
  dateInput.max = addDaysISO(todayISO(), 60);
  dateInput.value = state.date;
}

function renderServiceOptions() {
  serviceOptions.innerHTML = SERVICES.map((service) => `
    <label class="service-option ${service.id === state.serviceId ? 'is-selected' : ''}">
      <input type="radio" name="service" value="${service.id}" ${service.id === state.serviceId ? 'checked' : ''}>
      <span class="service-option-icon">${icon(service.icon.replace('icon-', ''))}</span>
      <span class="service-option-copy">
        <strong>${escapeHtml(service.name)}</strong>
        <span>From ${escapeHtml(money(service.price))} · ${escapeHtml(service.unit)}</span>
      </span>
      <span class="service-option-radio" aria-hidden="true"></span>
    </label>
  `).join('');
}

function updateServiceSelection() {
  $$('.service-option', serviceOptions).forEach((option) => {
    const input = $('input', option);
    option.classList.toggle('is-selected', input.value === state.serviceId);
    input.checked = input.value === state.serviceId;
  });
}

function renderVariants() {
  const service = currentService();
  const variants = service.variants || [];
  variantBlock.classList.toggle('is-hidden', variants.length < 2);
  if (variants.length < 2) {
    state.variantId = '';
    variantOptions.innerHTML = '';
    return;
  }

  if (!variants.some((variant) => variant.id === state.variantId)) {
    state.variantId = defaultVariant(service);
  }

  variantOptions.innerHTML = variants.map((variant) => `
    <label class="chip-option ${variant.id === state.variantId ? 'is-selected' : ''}">
      <input type="radio" name="variant" value="${variant.id}" ${variant.id === state.variantId ? 'checked' : ''}>
      <span class="variant-chip-copy"><span>${escapeHtml(variant.label)}</span><small>from ${escapeHtml(money(variant.price ?? service.price))}</small></span>
    </label>
  `).join('');
}

function renderSizes() {
  const service = currentService();
  sizeOptions.innerHTML = service.sizes.map((size) => `
    <label class="chip-option ${size.id === state.sizeId ? 'is-selected' : ''}">
      <input type="radio" name="size" value="${size.id}" ${size.id === state.sizeId ? 'checked' : ''}>
      <span>${escapeHtml(size.label)}</span>
    </label>
  `).join('');
  const sizeHelp = $('#size-help');
  if (sizeHelp) {
    sizeHelp.textContent =
      service.id === 'laundry'
        ? 'One basket holds roughly 10 items. We collect, clean and return them folded.'
        : service.id === 'lawn'
          ? 'Pricing includes cutting, edging, green-waste removal and targeted fumigation.'
          : "Not sure? Choose the closest option — we'll confirm before the visit.";
  }
}

function renderAddons() {
  const service = currentService();
  const available = ADDONS.filter((addon) => addon.services.includes(service.id));
  addonsBlock.classList.toggle('is-hidden', available.length === 0);
  addonOptions.innerHTML = available.map((addon) => `
    <label class="addon-option ${state.addonIds.includes(addon.id) ? 'is-selected' : ''}">
      <input type="checkbox" name="addons" value="${addon.id}" ${state.addonIds.includes(addon.id) ? 'checked' : ''}>
      <span class="addon-box" aria-hidden="true">${icon('check')}</span>
      <span class="addon-name">${escapeHtml(addon.name)}</span>
      <span class="addon-price">+${escapeHtml(money(addon.price))}</span>
    </label>
  `).join('');
}

function renderFrequencies() {
  const service = currentService();
  const recurring = service.recurring;
  frequencyBlock.classList.toggle('is-hidden', !recurring);
  if (!recurring) {
    state.frequencyId = 'one-time';
    frequencyOptions.innerHTML = '';
    return;
  }
  frequencyOptions.innerHTML = FREQUENCIES.map((frequency) => `
    <label class="frequency-option ${frequency.id === state.frequencyId ? 'is-selected' : ''}">
      <input type="radio" name="frequency" value="${frequency.id}" ${frequency.id === state.frequencyId ? 'checked' : ''}>
      <strong>${escapeHtml(frequency.label)}</strong>
      <small>${escapeHtml(frequency.note)}</small>
    </label>
  `).join('');
}

function renderAllBookingControls() {
  renderServiceOptions();
  renderVariants();
  renderSizes();
  renderAddons();
  renderFrequencies();
}

function getQuote() {
  return calculateQuote({
    serviceId: state.serviceId,
    variantId: state.variantId,
    sizeId: state.sizeId,
    frequencyId: state.frequencyId,
    addonIds: state.addonIds,
    date: state.date
  });
}

function updateQuote() {
  const quote = getQuote();

  quoteService.textContent = quote.service.name;

  const chips = [];
  if (quote.variant) {
    chips.push(`<span class="quote-chip">${icon('sparkles')} ${escapeHtml(quote.variant.label)}</span>`);
  }
  chips.push(`<span class="quote-chip">${icon('users')} ${escapeHtml(quote.size.label)}</span>`);
  if (state.date) {
    chips.push(`<span class="quote-chip">${icon('calendar')} ${escapeHtml(shortDate(state.date))}</span>`);
  }
  if (state.time) {
    chips.push(`<span class="quote-chip">${icon('clock')} ${escapeHtml(formatTime(state.time))}</span>`);
  }
  if (quote.service.recurring && quote.frequencyId !== 'one-time') {
    chips.push(`<span class="quote-chip">${icon('refresh')} ${escapeHtml(quote.frequency.label)}</span>`);
  }
  quoteDetails.innerHTML = chips.join('');

  const lines = [
    `<div class="quote-line"><dt>${escapeHtml(quote.service.name)}${quote.variant ? ` <span class="quote-line-muted">· ${escapeHtml(quote.variant.label)}</span>` : ''} <span class="quote-line-muted">· ${escapeHtml(quote.size.label)}</span></dt><dd>${escapeHtml(money(quote.serviceTotal))}</dd></div>`
  ];
  quote.addons.forEach((addon) => {
    lines.push(`<div class="quote-line"><dt>${escapeHtml(addon.name)}</dt><dd>${escapeHtml(money(addon.price))}</dd></div>`);
  });
  if (quote.frequencyDiscount > 0) {
    lines.push(`<div class="quote-line is-discount"><dt>${escapeHtml(quote.frequency.label)} saving</dt><dd>− ${escapeHtml(money(quote.frequencyDiscount))}</dd></div>`);
  }
  if (quote.seasonalDiscount > 0) {
    lines.push(`<div class="quote-line is-season"><dt>Festive season saving (15%)</dt><dd>− ${escapeHtml(money(quote.seasonalDiscount))}</dd></div>`);
  }
  quoteLines.innerHTML = lines.join('');
  quoteTotal.textContent = money(quote.total);

  if (!seasonOn) {
    quoteSeason.classList.add('is-hidden');
  } else if (!state.date) {
    quoteSeason.classList.remove('is-hidden');
    quoteSeason.querySelector('span').innerHTML = 'Choose a December date to save <strong>15%</strong> automatically.';
  } else if (quote.seasonalApplied) {
    quoteSeason.classList.remove('is-hidden');
    quoteSeason.querySelector('span').innerHTML = `Festive saving applied — <strong>${escapeHtml(money(quote.seasonalDiscount))}</strong> off this clean.`;
  } else {
    quoteSeason.classList.remove('is-hidden');
    quoteSeason.querySelector('span').innerHTML = 'December dates save <strong>15%</strong> automatically.';
  }
}

/* ------------------------------------------------------------- date + time */

function setSlotMessage(message, isError = false) {
  slotHint.textContent = message;
  slotHint.classList.toggle('is-error', isError);
}

function slotMarkup(entries) {
  return entries.map((slot) => `
    <label class="slot-option ${slot.available ? '' : 'is-disabled'} ${state.time === slot.time ? 'is-selected' : ''}">
      <input type="radio" name="time" value="${slot.time}" ${slot.available ? '' : 'disabled'} ${state.time === slot.time ? 'checked' : ''}>
      <span>${escapeHtml(slot.label)}</span>
      <small>${slot.available ? (slot.remaining === 1 ? '1 slot left' : 'Available') : 'Full'}</small>
    </label>
  `).join('');
}

async function loadAvailability() {
  if (!isValidDateISO(state.date)) return;

  if (!isWithinBookingWindow(state.date)) {
    state.availability = null;
    state.time = '';
    slotOptions.innerHTML = '';
    setSlotMessage('Bookings open from tomorrow up to 60 days ahead. Please choose another date.', true);
    return;
  }

  if (isSunday(state.date)) {
    state.availability = { closed: true, slots: [] };
    state.time = '';
    slotOptions.innerHTML = '';
    setSlotMessage("We're closed on Sundays — please choose another day.", true);
    dateInput.setAttribute('aria-invalid', 'true');
    updateQuote();
    return;
  }

  dateInput.setAttribute('aria-invalid', 'false');
  slotOptions.innerHTML = '<p class="slot-loading"><span class="spinner" aria-hidden="true"></span> Checking availability…</p>';
  setSlotMessage('');

  if (availabilityRequest) availabilityRequest.abort();
  availabilityRequest = new AbortController();

  try {
    const response = await fetch(`/api/availability?date=${encodeURIComponent(state.date)}`, {
      signal: availabilityRequest.signal,
      headers: { Accept: 'application/json' }
    });
    const data = await response.json();
    if (!response.ok || !data.ok) {
      throw Object.assign(new Error(data.error || 'Could not load availability.'), { status: response.status });
    }

    state.availability = data;

    if (data.closed) {
      state.time = '';
      slotOptions.innerHTML = '';
      setSlotMessage("We're closed on Sundays — please choose another day.", true);
      dateInput.setAttribute('aria-invalid', 'true');
    } else {
      const slots = data.slots || [];
      const availableSlots = slots.filter((slot) => slot.available);
      if (!state.time || !availableSlots.some((slot) => slot.time === state.time)) {
        state.time = '';
      }
      slotOptions.innerHTML = slots.length
        ? slotMarkup(slots)
        : '<p class="slot-loading">No times available for this date.</p>';
      if (!availableSlots.length) {
        setSlotMessage('This date is fully booked. Please pick another day.', true);
      } else {
        setSlotMessage(`${availableSlots.length} arrival ${availableSlots.length === 1 ? 'window' : 'windows'} open · Times are local (WAT).`);
      }
    }
    updateQuote();
  } catch (error) {
    if (error.name === 'AbortError') return;
    state.availability = null;
    const storageDown = error.status === 503 || /storage is not configured/i.test(error.message);
    slotOptions.innerHTML = storageDown
      ? `
        <div class="slot-error">
          <p>Online booking is temporarily unavailable.</p>
          <a class="quick-date" href="https://wa.me/${BUSINESS.whatsappNumber}" target="_blank" rel="noopener noreferrer">Book on WhatsApp</a>
        </div>
      `
      : `
        <div class="slot-error">
          <p>We couldn't load live times just now.</p>
          <button type="button" class="quick-date" data-retry-slots>Try again</button>
        </div>
      `;
    setSlotMessage(
      storageDown
        ? 'Please WhatsApp us and we\u2019ll find you a slot while we restore online booking.'
        : 'Please retry, or call us and we\u2019ll find you a slot.',
      true
    );
  }
}

function onDateChange(newDate, { reload = true } = {}) {
  state.date = newDate;
  state.time = '';
  updateQuote();
  clearErrors();
  if (reload) loadAvailability();
}

/* ---------------------------------------------------------------- validation */

function clearErrors() {
  formError.hidden = true;
  formError.textContent = '';
  $$('input[aria-invalid="true"], textarea[aria-invalid="true"]', form).forEach((input) => {
    input.setAttribute('aria-invalid', 'false');
  });
  slotHint.classList.remove('is-error');
}

function fieldIsInvalid(input, message) {
  input.setAttribute('aria-invalid', 'true');
  return message;
}

function validateStep(step) {
  clearErrors();
  let message = '';

  if (step === 1) {
    if (!serviceById(state.serviceId)) message = 'Please choose a service.';
    else if (
      currentService().variants?.length &&
      !currentService().variants.some((variant) => variant.id === state.variantId)
    ) {
      message = 'Please choose a clean type.';
    } else if (!currentService().sizes.some((size) => size.id === state.sizeId)) {
      message = 'Please choose your space size.';
    }
  }

  if (step === 2) {
    if (!isValidDateISO(state.date)) {
      message = 'Please choose a date for your clean.';
      dateInput.setAttribute('aria-invalid', 'true');
    } else if (isSunday(state.date)) {
      message = "We're closed on Sundays — please choose another day.";
      dateInput.setAttribute('aria-invalid', 'true');
    } else if (!isWithinBookingWindow(state.date)) {
      message = 'Bookings open from tomorrow up to 60 days ahead.';
      dateInput.setAttribute('aria-invalid', 'true');
    } else if (!state.time) {
      message = 'Please choose an arrival time.';
    }
  }

  if (step === 3) {
    const name = $('#customer-name');
    const phone = $('#customer-phone');
    const email = $('#customer-email');
    const address = $('#customer-address');
    const consent = $('#customer-consent');

    if (name.value.trim().length < 2) {
      message = fieldIsInvalid(name, 'Please enter your full name.');
      name.focus();
    } else if (phone.value.replace(/\D/g, '').length < 7) {
      message = fieldIsInvalid(phone, 'Please enter a valid phone number.');
      phone.focus();
    } else if (email.value.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.value.trim())) {
      message = fieldIsInvalid(email, 'Please enter a valid email address.');
      email.focus();
    } else if (address.value.trim().length < 5) {
      message = fieldIsInvalid(address, 'Please enter the service address.');
      address.focus();
    } else if (!consent.checked) {
      message = 'Please agree to be contacted about your booking.';
      consent.setAttribute('aria-invalid', 'true');
      consent.focus();
    }
  }

  if (message) {
    formError.hidden = false;
    formError.textContent = message;
    if (step === 2) {
      slotHint.textContent = message;
      slotHint.classList.add('is-error');
    }
    return false;
  }
  return true;
}

/* -------------------------------------------------------------- navigation */

function goToStep(step, { scroll = true } = {}) {
  state.step = step;
  $$('.form-step', form).forEach((panel) => {
    panel.classList.toggle('is-active', Number(panel.dataset.step) === step);
  });
  $$('.step-dot').forEach((dot) => {
    const dotStep = Number(dot.dataset.stepDot);
    dot.classList.toggle('is-active', dotStep === step);
    dot.classList.toggle('is-complete', dotStep < step);
  });
  stepperBar.style.width = `${(step / 3) * 100}%`;
  prevButton.disabled = step === 1;
  nextButton.classList.toggle('is-hidden', step === 3);
  submitButton.classList.toggle('is-hidden', step !== 3);
  clearErrors();

  if (step === 2) {
    if (!dateInput.value && state.date) dateInput.value = state.date;
    const loadedDate = state.availability?.date;
    if (state.date && (!state.availability || loadedDate !== state.date)) loadAvailability();
  }

  if (scroll) {
    scrollToElement($('.booking-form-panel'), 96);
  }
}

/* --------------------------------------------------------------- submit + success */

function setButtonLoading(button, loading, label = 'Confirm my booking') {
  if (loading) {
    button.disabled = true;
    button.classList.add('is-loading');
    button.dataset.originalLabel = button.innerHTML;
    button.innerHTML = `Confirming… ${icon('snowflake')}`;
  } else {
    button.disabled = false;
    button.classList.remove('is-loading');
    button.innerHTML = button.dataset.originalLabel || `${escapeHtml(label)} ${icon('sparkles')}`;
  }
}

function whatsappMessage(booking) {
  return [
    `Hello ${BUSINESS.name}! I've just booked online and would love to confirm.`,
    '',
    `Reference: ${booking.reference}`,
    `Service: ${booking.serviceName}${booking.variantLabel ? ` — ${booking.variantLabel}` : ''} (${booking.sizeLabel})`,
    `Date: ${formatDateLong(booking.date)} at ${booking.timeLabel || formatTime(booking.time)}`,
    `Estimate: ${booking.totalLabel}`,
    `Name: ${booking.name}`,
    `Address: ${$('#customer-address').value.trim()}`,
    booking.addons?.length ? `Extras: ${booking.addons.map((addon) => addon.name).join(', ')}` : '',
    '',
    'Thank you!'
  ].filter(Boolean).join('\n');
}

function calendarFile(booking) {
  const [year, month, day] = booking.date.split('-').map(Number);
  const [hour, minute] = booking.time.split(':').map(Number);
  const start = new Date(Date.UTC(year, month - 1, day, hour, minute));
  const end = new Date(start.getTime() + 3 * 60 * 60 * 1000);
  const stampUTC = (date) => date.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
  const stampLocal = (date) =>
    `${date.getUTCFullYear()}${String(date.getUTCMonth() + 1).padStart(2, '0')}${String(date.getUTCDate()).padStart(2, '0')}T${String(date.getUTCHours()).padStart(2, '0')}${String(date.getUTCMinutes()).padStart(2, '0')}00`;
  const description = [
    `${booking.serviceName}${booking.variantLabel ? ` — ${booking.variantLabel}` : ''} for Clean The World.`,
    `Booking reference: ${booking.reference}`,
    `Estimate: ${booking.totalLabel}`,
    'We will confirm your slot by phone or WhatsApp.'
  ].join('\\n');
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Clean The World//Booking//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${booking.reference}@cleantheworld`,
    `DTSTAMP:${stampUTC(new Date())}`,
    `DTSTART:${stampLocal(start)}`,
    `DTEND:${stampLocal(end)}`,
    `SUMMARY:${booking.serviceName} — Clean The World`,
    `LOCATION:${$('#customer-address').value.trim().replace(/[,;]/g, ' ')}`,
    `DESCRIPTION:${description}`,
    'BEGIN:VALARM',
    'TRIGGER:-PT2H',
    'ACTION:DISPLAY',
    'DESCRIPTION:Clean The World booking reminder',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR'
  ].join('\r\n');
}

function downloadCalendar(booking) {
  const file = new Blob([calendarFile(booking)], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${booking.reference}-clean-the-world.ics`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function renderSuccess(booking) {
  const waLink = `https://wa.me/${BUSINESS.whatsappNumber}?text=${encodeURIComponent(whatsappMessage(booking))}`;
  successPanel.innerHTML = `
    <div class="success-icon">${icon('check')}</div>
    <p class="success-kicker">Request received</p>
    <h3 class="success-title">Your clean is pencilled in.</h3>
    <p class="success-sub">Thank you, ${escapeHtml(booking.name.split(' ')[0])}. We'll confirm your slot by phone or WhatsApp shortly. Nothing to pay today.</p>
    <span class="success-ref">Booking reference <strong>${escapeHtml(booking.reference)}</strong></span>
    <dl class="success-summary">
      <div><dt>Service</dt><dd>${escapeHtml(booking.serviceName)}${booking.variantLabel ? `<br>${escapeHtml(booking.variantLabel)}` : ''}</dd></div>
      <div><dt>When</dt><dd>${escapeHtml(shortDate(booking.date))}<br>${escapeHtml(booking.timeLabel || formatTime(booking.time))}</dd></div>
      <div><dt>Size</dt><dd>${escapeHtml(booking.sizeLabel)}${booking.frequencyLabel !== 'One-time' ? `<br>${escapeHtml(booking.frequencyLabel)}` : ''}</dd></div>
      <div><dt>Estimate</dt><dd>${escapeHtml(booking.totalLabel)}</dd></div>
    </dl>
    <div class="success-actions">
      <a class="btn btn-primary" href="${waLink}" target="_blank" rel="noopener">Send to WhatsApp ${icon('whatsapp')}</a>
      <button type="button" class="btn btn-ghost" id="add-to-calendar">${icon('calendar')} Add to calendar</button>
      <button type="button" class="btn btn-ghost" id="book-another">${icon('refresh')} Book another clean</button>
    </div>
    <p class="success-note">${booking.quote?.seasonalApplied ? 'Your festive season saving is included. ' : ''}We'll confirm the final price after a quick review of your space.</p>
  `;

  shell.classList.add('is-success');
  successPanel.hidden = false;
  successPanel.focus({ preventScroll: true });
  scrollToElement(successPanel, 100);

  $('#add-to-calendar').addEventListener('click', () => downloadCalendar(booking));
  $('#book-another').addEventListener('click', resetBooking);
}

async function submitBooking() {
  if (state.submitting) return;
  if (!validateStep(2)) {
    goToStep(2);
    return;
  }
  if (!validateStep(3)) {
    if (state.step !== 3) goToStep(3);
    return;
  }

  clearErrors();
  state.submitting = true;
  setButtonLoading(submitButton, true);

  const payload = {
    serviceId: state.serviceId,
    variantId: state.variantId,
    sizeId: state.sizeId,
    frequencyId: currentService().recurring ? state.frequencyId : 'one-time',
    addonIds: state.addonIds,
    date: state.date,
    time: state.time,
    name: $('#customer-name').value.trim(),
    phone: $('#customer-phone').value.trim(),
    email: $('#customer-email').value.trim(),
    address: $('#customer-address').value.trim(),
    notes: $('#customer-notes').value.trim(),
    consent: $('#customer-consent').checked,
    requestId: state.requestId
  };

  try {
    const response = await fetch('/api/bookings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await response.json();
    if (!response.ok || !data.ok) {
      throw Object.assign(new Error(data.error || 'Could not complete your booking.'), { status: response.status });
    }
    renderSuccess(data.booking);
  } catch (error) {
    const storageDown = error.status === 503 || /storage is not configured/i.test(error.message);
    formError.hidden = false;
    formError.textContent = storageDown
      ? STORAGE_DOWN_MESSAGE
      : error.message || 'Something went wrong. Please try again or call us.';
    setButtonLoading(submitButton, false);
    state.submitting = false;
    if (!storageDown && /slot|taken|availability/i.test(error.message)) loadAvailability();
    return;
  }

  state.submitting = false;
  setButtonLoading(submitButton, false);
}

function resetBooking() {
  form.reset();
  state.step = 1;
  state.time = '';
  state.requestId = newRequestId();
  setInitialState();
  renderAllBookingControls();
  shell.classList.remove('is-success');
  successPanel.hidden = true;
  successPanel.innerHTML = '';
  updateQuote();
  goToStep(1, { scroll: false });
  clearErrors();
  scrollToElement($('.booking-form-panel'), 96);
}

/* --------------------------------------------------------------- select service */

function selectService(serviceId, { scroll = true } = {}) {
  const service = serviceById(serviceId);
  if (!service) return;

  if (shell.classList.contains('is-success')) {
    resetBooking();
  }

  state.serviceId = service.id;
  state.variantId = defaultVariant(service);
  state.sizeId = defaultSize(service);
  state.frequencyId = 'one-time';
  state.addonIds = state.addonIds.filter((id) =>
    ADDONS.some((addon) => addon.id === id && addon.services.includes(service.id))
  );
  updateServiceSelection();
  renderVariants();
  renderSizes();
  renderAddons();
  renderFrequencies();
  updateQuote();
  clearErrors();
  goToStep(1, { scroll: false });
  if (scroll) scrollToElement($('#booking'), 70);
}

/* ----------------------------------------------------------------- events */

function setupEvents() {
  // Header scroll state
  const onScroll = () => header?.classList.toggle('is-scrolled', window.scrollY > 8);
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  // Mobile navigation
  function setMenu(open) {
    if (!navToggle || !mainNav) return;
    navToggle.setAttribute('aria-expanded', String(open));
    navToggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    mainNav.classList.toggle('is-open', open);
    body.classList.toggle('menu-open', open);
  }

  navToggle?.addEventListener('click', () => {
    setMenu(navToggle.getAttribute('aria-expanded') !== 'true');
  });

  mainNav?.addEventListener('click', (event) => {
    if (event.target.closest('a')) setMenu(false);
  });

  document.addEventListener('click', (event) => {
    if (!mainNav || !navToggle || !mainNav.classList.contains('is-open')) return;
    if (!mainNav.contains(event.target) && !navToggle.contains(event.target)) setMenu(false);
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && mainNav?.classList.contains('is-open')) {
      setMenu(false);
      navToggle?.focus();
    }
  });

  window.matchMedia('(min-width: 901px)').addEventListener('change', (event) => {
    if (event.matches) setMenu(false);
  });

  // Service links everywhere
  document.addEventListener('click', (event) => {
    const link = event.target.closest('[data-service-link]');
    if (link) {
      event.preventDefault();
      selectService(link.dataset.serviceLink);
      return;
    }
    const footerLink = event.target.closest('[data-footer-service]');
    if (footerLink) {
      event.preventDefault();
      selectService(footerLink.dataset.footerService);
    }
  });

  // Service select
  serviceOptions.addEventListener('change', (event) => {
    if (event.target.name === 'service') selectService(event.target.value, { scroll: false });
  });

  // Clean type (normal vs deep)
  variantOptions.addEventListener('change', (event) => {
    if (event.target.name !== 'variant') return;
    state.variantId = event.target.value;
    $$('.chip-option', variantOptions).forEach((option) => {
      option.classList.toggle('is-selected', $('input', option).value === state.variantId);
    });
    updateQuote();
    clearErrors();
  });

  // Size select
  sizeOptions.addEventListener('change', (event) => {
    if (event.target.name !== 'size') return;
    state.sizeId = event.target.value;
    $$('.chip-option', sizeOptions).forEach((option) => {
      option.classList.toggle('is-selected', $('input', option).value === state.sizeId);
    });
    updateQuote();
    clearErrors();
  });

  // Addons
  addonOptions.addEventListener('change', (event) => {
    if (event.target.name !== 'addons') return;
    const value = event.target.value;
    if (event.target.checked) {
      if (!state.addonIds.includes(value)) state.addonIds.push(value);
    } else {
      state.addonIds = state.addonIds.filter((id) => id !== value);
    }
    $$('.addon-option', addonOptions).forEach((option) => {
      option.classList.toggle('is-selected', $('input', option).checked);
    });
    updateQuote();
    clearErrors();
  });

  // Frequency
  frequencyOptions.addEventListener('change', (event) => {
    if (event.target.name !== 'frequency') return;
    state.frequencyId = event.target.value;
    $$('.frequency-option', frequencyOptions).forEach((option) => {
      option.classList.toggle('is-selected', $('input', option).checked);
    });
    updateQuote();
    clearErrors();
  });

  // Date
  dateInput.addEventListener('change', () => {
    if (!dateInput.value) return;
    onDateChange(dateInput.value);
  });

  // Quick dates
  $$('.quick-date[data-quick-date]').forEach((button) => {
    button.addEventListener('click', () => {
      const offset = Number(button.dataset.quickDate);
      const newDate = firstOpenDate(offset);
      dateInput.value = newDate;
      $$('.quick-date[data-quick-date]').forEach((other) => other.classList.remove('is-active'));
      button.classList.add('is-active');
      onDateChange(newDate);
    });
  });

  // Time slots
  slotOptions.addEventListener('change', (event) => {
    if (event.target.name !== 'time') return;
    state.time = event.target.value;
    $$('.slot-option', slotOptions).forEach((option) => {
      option.classList.toggle('is-selected', $('input', option).value === state.time);
    });
    updateQuote();
    clearErrors();
  });

  slotOptions.addEventListener('click', (event) => {
    if (event.target.closest('[data-retry-slots]')) loadAvailability();
  });

  // Navigation
  nextButton.addEventListener('click', () => {
    if (validateStep(state.step)) goToStep(state.step + 1);
  });

  prevButton.addEventListener('click', () => {
    if (state.step > 1) goToStep(state.step - 1);
  });

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (state.step < 3) {
      if (validateStep(state.step)) goToStep(state.step + 1);
      return;
    }
    submitBooking();
  });

  // Clear inline field errors as the guest types
  form.addEventListener('input', (event) => {
    if (event.target.matches('input, textarea')) {
      event.target.setAttribute('aria-invalid', 'false');
      formError.hidden = true;
      slotHint.classList.remove('is-error');
    }
  });

  // Snow toggle
  setupSnow();

  // Auto-advance details when the consent field is toggled (helps keyboard users)
  $('#customer-consent').addEventListener('change', (event) => {
    event.target.setAttribute('aria-invalid', 'false');
    formError.hidden = true;
  });
}

/* ------------------------------------------------------------------ snow */

function setupSnow() {
  const snowToggle = $('#snow-toggle');
  const snowfield = $('#snowfield');
  if (!snowToggle || !snowfield) return;
  if (!seasonOn) {
    snowToggle.hidden = true;
    snowfield.remove();
    return;
  }

  let stored = null;
  try {
    stored = localStorage.getItem(SNOW_KEY);
  } catch {
    // private mode — ignore
  }
  let enabled = stored === null ? !prefersReducedMotion.matches : stored === 'on';
  let built = false;

  function buildFlakes() {
    if (built) return;
    const count = window.innerWidth < 640 ? 16 : 28;
    const fragment = document.createDocumentFragment();
    for (let index = 0; index < count; index += 1) {
      const flake = document.createElement('span');
      flake.className = 'snowflake-particle';
      const size = (Math.random() * 4 + 2.2).toFixed(1);
      flake.style.left = `${(Math.random() * 100).toFixed(2)}%`;
      flake.style.setProperty('--size', `${size}px`);
      flake.style.setProperty('--duration', `${(Math.random() * 16 + 14).toFixed(1)}s`);
      flake.style.setProperty('--delay', `${(-Math.random() * 22).toFixed(1)}s`);
      flake.style.setProperty('--drift', `${(Math.random() * 90 - 30).toFixed(1)}px`);
      flake.style.setProperty('--spin', `${Math.round(Math.random() * 360)}deg`);
      flake.style.setProperty('--opacity', `${(Math.random() * 0.35 + 0.35).toFixed(2)}`);
      fragment.appendChild(flake);
    }
    snowfield.appendChild(fragment);
    built = true;
  }

  function apply() {
    snowToggle.setAttribute('aria-pressed', String(enabled));
    snowfield.classList.toggle('is-off', !enabled);
    if (enabled) buildFlakes();
    try {
      localStorage.setItem(SNOW_KEY, enabled ? 'on' : 'off');
    } catch {
      // ignore
    }
  }

  snowToggle.addEventListener('click', () => {
    enabled = !enabled;
    apply();
  });

  apply();
}

/* ---------------------------------------------------------------- reveals */

function setupReveals() {
  const elements = $$('.reveal');
  if (prefersReducedMotion.matches || !('IntersectionObserver' in window)) {
    elements.forEach((element) => element.classList.add('is-visible'));
    return;
  }

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-visible');
        observer.unobserve(entry.target);
      });
    },
    { rootMargin: '0px 0px -8% 0px', threshold: 0.08 }
  );

  elements.forEach((element) => observer.observe(element));
}

/* ------------------------------------------------------------------- init */

function init() {
  fillBusinessDetails();
  setupSeason();
  renderServices();
  setInitialState();
  renderAllBookingControls();
  updateQuote();
  setupEvents();
  loadAvailability();
  setupReveals();

  // Keep the module alive for debugging in the console if needed.
  window.cleanTheWorld = { state, selectService, updateQuote };
  root.classList.add('app-ready');
}

init();
