import {
  SEASONAL,
  formatTime,
  isSeasonActive,
  money,
  todayISO
} from './services.js';

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

const KEY_LOCAL = 'ctw-admin-key';
const KEY_SESSION = 'ctw-admin-session';

const lockScreen = $('#lock-screen');
const dashboard = $('#dashboard');
const loginForm = $('#login-form');
const keyInput = $('#admin-key');
const keyToggle = $('#key-toggle');
const rememberInput = $('#remember-key');
const loginSubmit = $('#login-submit');
const lockError = $('#lock-error');
const signOutButton = $('#sign-out');
const seasonPill = $('#season-pill');
const seasonPillText = $('#season-pill-text');
const listEl = $('#booking-list');
const emptyState = $('#empty-state');
const emptyTitle = $('#empty-title');
const emptyCopy = $('#empty-copy');
const emptyReset = $('#empty-reset');
const listError = $('#list-error');
const listErrorText = $('#list-error-text');
const listCount = $('#list-count');
const refreshButton = $('#refresh');
const exportButton = $('#export');
const syncStatus = $('#sync-status');
const syncNote = $('#sync-note');
const dialog = $('#booking-dialog');
const detailContent = $('#detail-content');
const toast = $('#toast');
const toastText = $('#toast-text');

const searchInput = $('#search');
const clearSearch = $('#clear-search');
const statusFilter = $('#status-filter');
const periodFilter = $('#period-filter');

const STATUS_LABELS = {
  pending: 'Pending',
  confirmed: 'Confirmed',
  completed: 'Completed',
  cancelled: 'Cancelled'
};

let activeKey = '';
let bookings = [];
let stats = null;
let loading = false;
let lastUpdated = 0;
let activeDetailRef = '';
let toastTimer = null;

/* ------------------------------------------------------------------ utils */

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (character) => {
    const map = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
    return map[character];
  });
}

function icon(name, extraClass = '') {
  return `<svg class="icon ${extraClass}" aria-hidden="true"><use href="#icon-${name}"></use></svg>`;
}

function initials(name = '') {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function avatarClass(seed = '') {
  let hash = 0;
  for (const character of String(seed)) hash = (hash + character.charCodeAt(0)) % 5;
  return `avatar-${hash + 1}`;
}

function dateParts(dateISO) {
  const [year, month, day] = String(dateISO).split('-').map(Number);
  return { year, month, day };
}

function formatDay(dateISO) {
  const { year, month, day } = dateParts(dateISO);
  if (!year || !month || !day) return dateISO;
  const date = new Date(Date.UTC(year, month - 1, day));
  const sameYear = year === new Date().getFullYear();
  return new Intl.DateTimeFormat('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    ...(sameYear ? {} : { year: 'numeric' }),
    timeZone: 'UTC'
  }).format(date);
}

function formatFullDate(dateISO) {
  const { year, month, day } = dateParts(dateISO);
  if (!year || !month || !day) return dateISO;
  return new Intl.DateTimeFormat('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC'
  }).format(new Date(Date.UTC(year, month - 1, day)));
}

function formatCreated(isoString) {
  if (!isoString) return '';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Africa/Lagos'
  }).format(date);
}

function timeAgo(isoString) {
  if (!isoString) return '';
  const time = new Date(isoString).getTime();
  if (Number.isNaN(time)) return '';
  const seconds = Math.max(0, Math.round((Date.now() - time) / 1000));
  if (seconds < 60) return 'just now';
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} ${hours === 1 ? 'hour' : 'hours'} ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days} ${days === 1 ? 'day' : 'days'} ago`;
  return formatCreated(isoString);
}

function statusPill(status) {
  const key = STATUS_LABELS[status] ? status : 'pending';
  return `<span class="status-pill status-${key}">${STATUS_LABELS[key]}</span>`;
}

function phoneHref(phone = '') {
  return `tel:${String(phone).replace(/[^\d+]/g, '')}`;
}

function whatsappNumber(phone = '') {
  let digits = String(phone).replace(/\D/g, '');
  if (digits.startsWith('0') && digits.length >= 10) digits = `234${digits.slice(1)}`;
  return digits;
}

function whatsappHref(booking, message) {
  const number = whatsappNumber(booking.phone);
  return `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
}

function greeting() {
  const hour = Number(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Africa/Lagos',
      hour: 'numeric',
      hour12: false
    }).format(new Date())
  );
  if (hour < 12) return 'Good morning.';
  if (hour < 17) return 'Good afternoon.';
  return 'Good evening.';
}

function todayLabel() {
  return new Intl.DateTimeFormat('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Africa/Lagos'
  }).format(new Date()) + ' · Lagos';
}

function setSync(message, isError = false) {
  syncNote.textContent = message;
  syncStatus.classList.toggle('is-error', isError);
}

function showToast(message) {
  window.clearTimeout(toastTimer);
  toastText.textContent = message;
  toast.hidden = false;
  toastTimer = window.setTimeout(() => {
    toast.hidden = true;
  }, 3600);
}

async function copyText(value) {
  try {
    await navigator.clipboard.writeText(value);
    return true;
  } catch {
    const textarea = document.createElement('textarea');
    textarea.value = value;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    let copied = false;
    try {
      copied = document.execCommand('copy');
    } catch {
      copied = false;
    }
    textarea.remove();
    return copied;
  }
}

/* -------------------------------------------------------------------- api */

function apiUrl(path) {
  const separator = path.includes('?') ? '&' : '?';
  return `${path}${separator}key=${encodeURIComponent(activeKey)}`;
}

function handleAuthFailure(message = 'That admin key was not accepted. Please try again.') {
  activeKey = '';
  bookings = [];
  stats = null;
  lastUpdated = 0;
  window.localStorage.removeItem(KEY_LOCAL);
  window.sessionStorage.removeItem(KEY_SESSION);
  if (dialog.open) dialog.close();
  showLock();
  lockError.hidden = false;
  lockError.textContent = message;
  keyInput.setAttribute('aria-invalid', 'true');
  keyInput.focus();
  keyInput.select();
}

async function loadBookings({ quiet = false } = {}) {
  if (loading || !activeKey) return;
  loading = true;
  refreshButton.classList.add('is-loading');
  refreshButton.setAttribute('aria-busy', 'true');
  if (!quiet) setSync('Loading bookings…');

  try {
    const response = await fetch(apiUrl('/api/admin/bookings'), {
      headers: { Accept: 'application/json' }
    });
    const data = await response.json().catch(() => null);

    if (response.status === 401) {
      handleAuthFailure('Your session expired or the admin key changed. Please sign in again.');
      return;
    }
    if (!response.ok || !data?.ok) {
      throw new Error(data?.error || 'Could not load bookings.');
    }

    bookings = Array.isArray(data.bookings) ? data.bookings : [];
    stats = data.stats || null;
    lastUpdated = Date.now();

    renderStats();
    renderList();
    renderSeasonPill();
    setSync(`Updated ${new Intl.DateTimeFormat('en-GB', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
      timeZone: 'Africa/Lagos'
    }).format(new Date())}`);
    listError.hidden = true;

    const pending = Number(stats?.pending || 0);
    document.title = pending
      ? `(${pending}) Booking desk — Clean The World`
      : 'Booking desk — Clean The World';
  } catch (error) {
    setSync("Couldn't reach the server", true);
    listError.hidden = false;
    listErrorText.textContent = error.message || "We couldn't load bookings. Check your connection and try again.";
    if (!bookings.length) {
      listEl.innerHTML = '';
      emptyState.hidden = true;
      listCount.textContent = 'Not loaded';
    }
  } finally {
    loading = false;
    refreshButton.classList.remove('is-loading');
    refreshButton.removeAttribute('aria-busy');
  }
}

async function updateStatus(reference, status) {
  if (!STATUS_LABELS[status] || !reference) return;
  const booking = bookings.find((entry) => entry.reference === reference);
  if (!booking || booking.status === status) return;

  if (status === 'cancelled' && !window.confirm('Cancel this booking? You can reopen it later if plans change.')) {
    return;
  }

  const actions = $$('.status-action', detailContent);
  actions.forEach((button) => button.classList.add('is-busy'));
  detailContent.setAttribute('aria-busy', 'true');

  try {
    const response = await fetch(apiUrl(`/api/admin/bookings/${encodeURIComponent(reference)}`), {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ status })
    });
    const data = await response.json().catch(() => null);

    if (response.status === 401) {
      handleAuthFailure('Your session expired. Please sign in again to update bookings.');
      return;
    }
    if (!response.ok || !data?.ok) {
      throw new Error(data?.error || 'Could not update this booking.');
    }

    const updated = data.booking;
    const index = bookings.findIndex((entry) => entry.reference === reference);
    if (index >= 0) bookings[index] = updated;
    if (stats) {
      if (status === 'cancelled' && booking.status !== 'cancelled') {
        stats.estimatedValue = Math.max(0, Number(stats.estimatedValue || 0) - Number(booking.quote?.total || 0));
      } else if (booking.status === 'cancelled' && status !== 'cancelled') {
        stats.estimatedValue = Number(stats.estimatedValue || 0) + Number(updated.quote?.total || 0);
      }
      stats.pending = bookings.filter((entry) => entry.status === 'pending').length;
    }

    renderList();
    renderStats();
    if (activeDetailRef === reference) renderDetail(updated);
    showToast(
      status === 'confirmed'
        ? 'Booking confirmed. The guest is in the diary.'
        : status === 'completed'
          ? 'Marked as completed. Nice work.'
          : status === 'cancelled'
            ? 'Booking cancelled.'
            : 'Booking moved back to pending.'
    );
    setSync(`Updated ${new Intl.DateTimeFormat('en-GB', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
      timeZone: 'Africa/Lagos'
    }).format(new Date())}`);
    loadBookings({ quiet: true });
  } catch (error) {
    actions.forEach((button) => button.classList.remove('is-busy'));
    detailContent.removeAttribute('aria-busy');
    showToast(error.message || 'Could not update this booking.');
  }
}

/* ------------------------------------------------------------------ render */

function renderSeasonPill() {
  if (!seasonPill) return;
  if (isSeasonActive(todayISO())) {
    seasonPill.hidden = false;
    seasonPillText.textContent = `${SEASONAL.shortLabel} · ${Math.round(SEASONAL.discount * 100)}%`;
  } else {
    seasonPill.hidden = true;
  }
}

function renderStats() {
  if (!stats) return;
  const pending = Number(stats.pending || 0);
  $('#stat-total').textContent = String(stats.total ?? 0);
  $('#stat-pending').textContent = String(pending);
  $('#stat-pending-note').textContent = pending ? 'Needs a reply' : 'All caught up';
  $('#stat-upcoming').textContent = String(stats.upcoming ?? 0);
  $('#stat-value').textContent = money(Number(stats.estimatedValue || 0));
}

function getFilteredBookings() {
  const query = searchInput.value.trim().toLowerCase();
  const status = statusFilter.value;
  const period = periodFilter.value;
  const today = todayISO();

  const filtered = bookings.filter((booking) => {
    if (status !== 'all' && booking.status !== status) return false;

    const isPast = booking.date < today || ['completed', 'cancelled'].includes(booking.status);
    if (period === 'upcoming' && isPast) return false;
    if (period === 'past' && !isPast) return false;

    if (!query) return true;
    const haystack = [
      booking.name,
      booking.reference,
      booking.phone,
      booking.email,
      booking.address,
      booking.serviceName,
      booking.variantLabel,
      booking.sizeLabel
    ].join(' ').toLowerCase();
    return haystack.includes(query);
  });

  return filtered.sort((a, b) => {
    if (period === 'upcoming') {
      return `${a.date}T${a.time}`.localeCompare(`${b.date}T${b.time}`);
    }
    if (period === 'past') {
      return `${b.date}T${b.time}`.localeCompare(`${a.date}T${a.time}`);
    }
    return String(b.createdAt).localeCompare(String(a.createdAt));
  });
}

function rowMarkup(booking) {
  const today = todayISO();
  const isToday = booking.date === today;
  const isPast = booking.date < today;
  const savings = Number(booking.quote?.seasonalDiscount || 0) > 0
    ? 'Festive saving applied'
    : Number(booking.quote?.frequencyDiscount || 0) > 0
      ? 'Recurring saving'
      : 'Estimate';
  const frequency = booking.frequencyLabel && booking.frequencyLabel !== 'One-time'
    ? ` · ${booking.frequencyLabel}`
    : '';

  return `
    <button class="booking-row" type="button" data-ref="${escapeHtml(booking.reference)}" aria-label="Open booking ${escapeHtml(booking.reference)} for ${escapeHtml(booking.name)}">
      <span class="cell cell-guest">
        <span class="avatar ${avatarClass(booking.reference)}" aria-hidden="true">${escapeHtml(initials(booking.name))}</span>
        <span>
          <strong>${escapeHtml(booking.name)}</strong>
          <small>${escapeHtml(booking.reference)} · ${escapeHtml(booking.phone)}</small>
        </span>
      </span>
      <span class="cell cell-service">
        <strong>${escapeHtml(booking.serviceName)}</strong>
        <small>${booking.variantLabel ? `${escapeHtml(booking.variantLabel)} · ` : ''}${escapeHtml(booking.sizeLabel)}${escapeHtml(frequency)}</small>
      </span>
      <span class="cell cell-when">
        <strong>${escapeHtml(formatDay(booking.date))}${isToday ? '<em class="today-tag">Today</em>' : ''}</strong>
        <small>${escapeHtml(booking.timeLabel || formatTime(booking.time))}${isPast ? ' · past' : ''}</small>
      </span>
      <span class="cell cell-amount">
        <strong>${escapeHtml(booking.totalLabel || money(booking.quote?.total || 0))}</strong>
        <small>${escapeHtml(savings)}</small>
      </span>
      <span class="cell cell-status">${statusPill(booking.status)}</span>
      <span class="row-chevron" aria-hidden="true">${icon('arrow-right')}</span>
    </button>
  `;
}

function renderList() {
  const rows = getFilteredBookings();
  const filtering = Boolean(searchInput.value.trim()) || statusFilter.value !== 'all' || periodFilter.value !== 'upcoming';

  listEl.innerHTML = rows.map(rowMarkup).join('');
  listError.hidden = true;

  if (rows.length) {
    emptyState.hidden = true;
    const total = bookings.length;
    listCount.textContent = rows.length === total
      ? `${total} ${total === 1 ? 'booking' : 'bookings'}`
      : `Showing ${rows.length} of ${total}`;
  } else {
    emptyState.hidden = false;
    if (!bookings.length) {
      emptyTitle.textContent = 'A clean slate.';
      emptyCopy.textContent = 'No requests yet. When a guest books on the public site, it will appear here automatically.';
      emptyReset.hidden = true;
    } else if (!filtering && periodFilter.value === 'upcoming') {
      emptyTitle.textContent = 'Nothing coming up.';
      emptyCopy.textContent = 'There are no upcoming cleans in the diary. Switch to “All requests” to look back at earlier bookings.';
      emptyReset.hidden = true;
    } else {
      emptyTitle.textContent = 'Nothing in this view.';
      emptyCopy.textContent = 'No bookings match these filters. Try a different status, period or search.';
      emptyReset.hidden = !filtering;
    }
    listCount.textContent = '0 bookings';
  }

  exportButton.disabled = rows.length === 0;
}

function summaryText(booking) {
  const lines = [
    `Clean The World — booking ${booking.reference}`,
    `Status: ${STATUS_LABELS[booking.status] || booking.status}`,
    `Service: ${booking.serviceName}${booking.variantLabel ? ` · ${booking.variantLabel}` : ''} · ${booking.sizeLabel}${booking.frequencyLabel && booking.frequencyLabel !== 'One-time' ? ` · ${booking.frequencyLabel}` : ''}`,
    `When: ${formatFullDate(booking.date)} at ${booking.timeLabel || formatTime(booking.time)}`,
    '',
    `Guest: ${booking.name}`,
    `Phone: ${booking.phone}`
  ];
  if (booking.email) lines.push(`Email: ${booking.email}`);
  if (booking.address) lines.push(`Address: ${booking.address}`);
  if (booking.addons?.length) lines.push(`Extras: ${booking.addons.map((addon) => addon.name).join(', ')}`);
  if (booking.notes) lines.push(`Notes: ${booking.notes}`);
  lines.push('', `Estimate: ${booking.totalLabel || money(booking.quote?.total || 0)}`);
  lines.push(`Requested: ${formatCreated(booking.createdAt)} (${timeAgo(booking.createdAt)})`);
  return lines.join('\n');
}

function detailMarkup(booking) {
  const frequency = booking.frequencyLabel || 'One-time';
  const extras = Array.isArray(booking.addons) ? booking.addons : [];
  const quote = booking.quote || {};
  const firstName = String(booking.name || '').trim().split(/\s+/)[0] || 'there';
  const waMessage = `Hello ${firstName}, this is Clean The World about your booking ${booking.reference} for ${booking.serviceName}${booking.variantLabel ? ` (${booking.variantLabel})` : ''} on ${formatFullDate(booking.date)} at ${booking.timeLabel || formatTime(booking.time)}.`;
  const emailSubject = `Clean The World booking ${booking.reference}`;
  const emailBody = `Hello ${firstName},\n\nThis is Clean The World about your booking ${booking.reference}.\n\nService: ${booking.serviceName}${booking.variantLabel ? ` — ${booking.variantLabel}` : ''} (${booking.sizeLabel})\nWhen: ${formatFullDate(booking.date)} at ${booking.timeLabel || formatTime(booking.time)}\nEstimate: ${booking.totalLabel || money(quote.total || 0)}\n\nThank you!`;

  const addonLines = extras.length
    ? extras.map((addon) => `
        <div class="detail-addon">
          <span>${escapeHtml(addon.name)}</span>
          <span>${escapeHtml(money(addon.price))}</span>
        </div>
      `).join('')
    : '<div class="detail-addon"><span>No extras</span><span>—</span></div>';

  const quoteLines = [
    `<div class="detail-quote-line"><span>${escapeHtml(booking.serviceName)}${booking.variantLabel ? ` · ${escapeHtml(booking.variantLabel)}` : ''} · ${escapeHtml(booking.sizeLabel)}</span><span>${escapeHtml(money(quote.serviceTotal || 0))}</span></div>`
  ];
  if (extras.length) {
    quoteLines.push(`<div class="detail-quote-line"><span>Extras</span><span>${escapeHtml(money(quote.addonTotal || 0))}</span></div>`);
  }
  if (Number(quote.frequencyDiscount || 0) > 0) {
    quoteLines.push(`<div class="detail-quote-line is-saving"><span>${escapeHtml(frequency)} saving</span><span>− ${escapeHtml(money(quote.frequencyDiscount))}</span></div>`);
  }
  if (Number(quote.seasonalDiscount || 0) > 0) {
    quoteLines.push(`<div class="detail-quote-line is-saving"><span>Festive saving</span><span>− ${escapeHtml(money(quote.seasonalDiscount))}</span></div>`);
  }

  return `
    <header class="detail-head">
      <div class="detail-head-copy">
        <p class="admin-eyebrow">Booking ${escapeHtml(booking.reference)}</p>
        <h2 id="detail-title">${escapeHtml(booking.name)}</h2>
        <p class="detail-created">Requested ${escapeHtml(formatCreated(booking.createdAt))} · ${escapeHtml(timeAgo(booking.createdAt))}</p>
      </div>
      <div class="detail-head-actions">
        <button class="detail-close" type="button" data-close aria-label="Close booking details">${icon('close')}</button>
      </div>
    </header>
    <div class="detail-body">
      <section class="detail-when" aria-label="Appointment">
        <div class="detail-when-main">
          <span class="detail-when-icon">${icon('calendar')}</span>
          <span>
            <strong>${escapeHtml(formatFullDate(booking.date))}</strong>
            <small>${escapeHtml(booking.timeLabel || formatTime(booking.time))} · arrival window · West Africa Time</small>
          </span>
        </div>
        ${statusPill(booking.status)}
      </section>

      <div class="detail-grid">
        <section class="detail-card">
          <h3>${icon('users')} Guest</h3>
          <dl class="detail-rows">
            <div class="detail-row">
              <dt>Name</dt>
              <dd>${escapeHtml(booking.name)}</dd>
            </div>
            <div class="detail-row">
              <dt>Phone / WhatsApp</dt>
              <dd><a href="${escapeHtml(phoneHref(booking.phone))}">${escapeHtml(booking.phone)}</a></dd>
            </div>
            <div class="detail-row">
              <dt>Email</dt>
              <dd>${booking.email ? `<a href="mailto:${escapeHtml(booking.email)}?subject=${encodeURIComponent(emailSubject)}&amp;body=${encodeURIComponent(emailBody)}">${escapeHtml(booking.email)}</a>` : '<span class="muted-value">Not provided</span>'}</dd>
            </div>
            <div class="detail-row">
              <dt>Service address</dt>
              <dd>${escapeHtml(booking.address || 'Not provided')}</dd>
            </div>
          </dl>
          <div class="contact-actions">
            <a class="btn btn-quiet" href="${escapeHtml(phoneHref(booking.phone))}">${icon('phone')} Call</a>
            <a class="btn btn-quiet" href="${escapeHtml(whatsappHref(booking, waMessage))}" target="_blank" rel="noopener">${icon('whatsapp')} WhatsApp</a>
            ${booking.email ? `<a class="btn btn-quiet" href="mailto:${escapeHtml(booking.email)}?subject=${encodeURIComponent(emailSubject)}&amp;body=${encodeURIComponent(emailBody)}">${icon('mail')} Email</a>` : ''}
          </div>
        </section>

        <section class="detail-card">
          <h3>${icon('sparkles')} The clean</h3>
          <dl class="detail-rows">
            <div class="detail-row">
              <dt>Service</dt>
              <dd>${escapeHtml(booking.serviceName)}</dd>
            </div>
            ${booking.variantLabel ? `<div class="detail-row">
              <dt>Clean type</dt>
              <dd>${escapeHtml(booking.variantLabel)}</dd>
            </div>` : ''}
            <div class="detail-row">
              <dt>Size</dt>
              <dd>${escapeHtml(booking.sizeLabel)}</dd>
            </div>
            <div class="detail-row">
              <dt>Frequency</dt>
              <dd>${escapeHtml(frequency)}</dd>
            </div>
          </dl>
          <div class="detail-addons">
            ${addonLines}
          </div>
          <div class="detail-quote">
            ${quoteLines.join('')}
            <div class="detail-quote-total">
              <span>Estimated total</span>
              <strong>${escapeHtml(booking.totalLabel || money(quote.total || 0))}</strong>
            </div>
          </div>
        </section>
      </div>

      ${booking.notes ? `
        <div class="detail-notes">
          ${icon('note')}
          <div><strong>Guest note</strong>${escapeHtml(booking.notes)}</div>
        </div>
      ` : ''}

      <div class="detail-status-bar">
        <p>Update status</p>
        <div class="status-actions" role="group" aria-label="Booking status">
          ${Object.entries(STATUS_LABELS).map(([status, label]) => `
            <button
              class="status-action ${status === booking.status ? 'is-current' : ''}"
              type="button"
              data-status="${status}"
              ${status === booking.status ? 'disabled aria-current="true"' : ''}
            >${label}</button>
          `).join('')}
        </div>
      </div>

      <footer class="detail-foot">
        <span class="detail-foot-note">${icon('check-circle')} Guest agreed to be contacted · ${escapeHtml(frequency === 'One-time' ? 'single visit' : 'recurring plan')}</span>
        <button class="btn btn-ghost btn-sm" type="button" data-copy-summary>${icon('copy')} Copy summary</button>
      </footer>
    </div>
  `;
}

function renderDetail(booking) {
  if (!booking) return;
  activeDetailRef = booking.reference;
  detailContent.innerHTML = detailMarkup(booking);
  if (!dialog.open) {
    dialog.showModal();
    $('[data-close]', detailContent)?.focus({ preventScroll: true });
  }
}

function openDetail(reference) {
  const booking = bookings.find((entry) => entry.reference === reference);
  if (!booking) return;
  renderDetail(booking);
}

function renderDashboardChrome() {
  renderSeasonPill();
  $('#dash-title').textContent = greeting();
  $('#today-label').textContent = todayLabel();
}

/* -------------------------------------------------------------------- auth */

function showLock() {
  dashboard.hidden = true;
  lockScreen.hidden = false;
  signOutButton.hidden = true;
  loading = false;
  refreshButton.classList.remove('is-loading');
  renderSeasonPill();
}

function showDashboard(key, { skipFetch = false } = {}) {
  activeKey = key;
  lockError.hidden = true;
  keyInput.removeAttribute('aria-invalid');
  keyInput.value = '';
  lockScreen.hidden = true;
  dashboard.hidden = false;
  signOutButton.hidden = false;
  renderDashboardChrome();

  if (skipFetch && bookings.length) {
    renderStats();
    renderList();
    setSync(`Updated ${new Intl.DateTimeFormat('en-GB', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
      timeZone: 'Africa/Lagos'
    }).format(new Date())}`);
    return;
  }

  setSync('Loading bookings…');
  listEl.innerHTML = `
    <div class="skeleton-list" aria-hidden="true">
      <div class="skeleton-row"></div>
      <div class="skeleton-row"></div>
      <div class="skeleton-row"></div>
    </div>
  `;
  emptyState.hidden = true;
  listError.hidden = true;
  loadBookings();
}

function storeKey(key, remember) {
  window.sessionStorage.removeItem(KEY_SESSION);
  window.localStorage.removeItem(KEY_LOCAL);
  if (remember) window.localStorage.setItem(KEY_LOCAL, key);
  else window.sessionStorage.setItem(KEY_SESSION, key);
}

async function trySignIn(key, remember) {
  const previousKey = activeKey;
  activeKey = key;
  loginSubmit.disabled = true;
  loginSubmit.classList.add('is-loading');
  loginSubmit.dataset.label = loginSubmit.innerHTML;
  loginSubmit.textContent = 'Checking the key…';
  lockError.hidden = true;
  keyInput.removeAttribute('aria-invalid');

  try {
    const response = await fetch(apiUrl('/api/admin/bookings'), {
      headers: { Accept: 'application/json' }
    });
    if (response.status === 401) {
      activeKey = previousKey;
      keyInput.setAttribute('aria-invalid', 'true');
      lockError.hidden = false;
      lockError.textContent = 'That key was not accepted. Check it and try again.';
      keyInput.focus();
      keyInput.select();
      return;
    }
    const data = await response.json().catch(() => null);
    if (!response.ok || !data?.ok) {
      throw new Error(data?.error || 'The booking desk is not responding right now.');
    }

    storeKey(key, remember);
    bookings = Array.isArray(data.bookings) ? data.bookings : [];
    stats = data.stats || null;
    lastUpdated = Date.now();
    showDashboard(key, { skipFetch: true });
  } catch (error) {
    lockError.hidden = false;
    lockError.textContent = error.message || 'Could not reach the server. Please try again.';
  } finally {
    loginSubmit.disabled = false;
    loginSubmit.classList.remove('is-loading');
    if (loginSubmit.dataset.label) {
      loginSubmit.innerHTML = loginSubmit.dataset.label;
      delete loginSubmit.dataset.label;
    }
  }
}

/* ------------------------------------------------------------------- csv */

function csvCell(value) {
  let text = String(value ?? '');
  if (/^[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

function exportCsv() {
  const rows = getFilteredBookings();
  if (!rows.length) return;

  const header = [
    'Reference', 'Status', 'Date', 'Time', 'Guest', 'Phone', 'Email', 'Address',
    'Service', 'Clean type', 'Size', 'Frequency', 'Add-ons', 'Estimate (NGN)', 'Requested at'
  ];
  const lines = [header.map(csvCell).join(',')];

  for (const booking of rows) {
    lines.push([
      booking.reference,
      STATUS_LABELS[booking.status] || booking.status,
      booking.date,
      booking.timeLabel || formatTime(booking.time),
      booking.name,
      booking.phone,
      booking.email || '',
      booking.address || '',
      booking.serviceName,
      booking.variantLabel || '',
      booking.sizeLabel,
      booking.frequencyLabel || 'One-time',
      (booking.addons || []).map((addon) => addon.name).join('; '),
      booking.quote?.total ?? 0,
      booking.createdAt || ''
    ].map(csvCell).join(','));
  }

  const blob = new Blob([`\uFEFF${lines.join('\r\n')}`], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `clean-the-world-bookings-${todayISO()}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  showToast(`${rows.length} ${rows.length === 1 ? 'booking' : 'bookings'} exported.`);
}

/* ----------------------------------------------------------------- events */

function setupEvents() {
  loginForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const key = keyInput.value.trim();
    if (key.length < 4) {
      lockError.hidden = false;
      lockError.textContent = 'Enter the full admin key.';
      keyInput.setAttribute('aria-invalid', 'true');
      keyInput.focus();
      return;
    }
    trySignIn(key, rememberInput.checked);
  });

  keyToggle.addEventListener('click', () => {
    const showing = keyInput.type === 'text';
    keyInput.type = showing ? 'password' : 'text';
    keyToggle.textContent = showing ? 'Show' : 'Hide';
    keyToggle.setAttribute('aria-pressed', String(!showing));
    keyToggle.setAttribute('aria-label', showing ? 'Show admin key' : 'Hide admin key');
    keyInput.focus();
  });

  keyInput.addEventListener('input', () => {
    keyInput.removeAttribute('aria-invalid');
    lockError.hidden = true;
  });

  signOutButton.addEventListener('click', () => {
    handleAuthFailure('You have signed out. Enter your key to open the desk again.');
  });

  searchInput.addEventListener('input', () => {
    clearSearch.hidden = !searchInput.value;
    renderList();
  });

  searchInput.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && searchInput.value) {
      searchInput.value = '';
      clearSearch.hidden = true;
      renderList();
    }
  });

  clearSearch.addEventListener('click', () => {
    searchInput.value = '';
    clearSearch.hidden = true;
    searchInput.focus();
    renderList();
  });

  statusFilter.addEventListener('change', renderList);
  periodFilter.addEventListener('change', renderList);

  refreshButton.addEventListener('click', () => loadBookings());

  $('#retry').addEventListener('click', () => loadBookings());

  exportButton.addEventListener('click', exportCsv);

  emptyReset.addEventListener('click', () => {
    searchInput.value = '';
    clearSearch.hidden = true;
    statusFilter.value = 'all';
    periodFilter.value = 'all';
    renderList();
  });

  listEl.addEventListener('click', (event) => {
    const row = event.target.closest('.booking-row');
    if (row) openDetail(row.dataset.ref);
  });

  detailContent.addEventListener('click', (event) => {
    if (event.target.closest('[data-close]')) {
      dialog.close();
      return;
    }
    const copyButton = event.target.closest('[data-copy-summary]');
    if (copyButton) {
      const booking = bookings.find((entry) => entry.reference === activeDetailRef);
      if (!booking) return;
      copyText(summaryText(booking)).then((copied) => {
        showToast(copied ? 'Booking summary copied.' : 'Could not copy — try selecting the text instead.');
      });
      return;
    }
    const statusButton = event.target.closest('[data-status]');
    if (statusButton && activeDetailRef) {
      updateStatus(activeDetailRef, statusButton.dataset.status);
    }
  });

  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close();
  });

  dialog.addEventListener('close', () => {
    activeDetailRef = '';
    detailContent.innerHTML = '';
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden || !activeKey) return;
    if (Date.now() - lastUpdated > 60_000 && !dialog.open) loadBookings({ quiet: true });
  });

  window.setInterval(() => {
    if (!activeKey || document.hidden || loading || dialog.open) return;
    if (Date.now() - lastUpdated > 55_000) loadBookings({ quiet: true });
  }, 60_000);
}

/* ------------------------------------------------------------------- init */

function init() {
  setupEvents();
  renderSeasonPill();

  const url = new URL(window.location.href);
  const urlKey = url.searchParams.get('key');
  if (urlKey) {
    window.sessionStorage.setItem(KEY_SESSION, urlKey);
    url.searchParams.delete('key');
    window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
  }

  const storedKey = window.sessionStorage.getItem(KEY_SESSION) || window.localStorage.getItem(KEY_LOCAL);
  if (storedKey) {
    showDashboard(storedKey);
  } else {
    showLock();
    keyInput.focus();
  }
}

init();
