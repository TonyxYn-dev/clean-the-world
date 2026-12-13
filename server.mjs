import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  StorageNotConfiguredError,
  mutateStore,
  readStore,
  storageConfigured,
  storageMode
} from './lib/store.mjs';
import {
  ADDONS,
  BUSINESS,
  FREQUENCIES,
  SERVICES,
  SLOT_CAPACITY,
  SLOT_TIMES,
  SEASONAL,
  addDaysISO,
  calculateQuote,
  formatTime,
  isSunday,
  isValidDateISO,
  isWithinBookingWindow,
  money,
  serviceById,
  todayISO
} from './assets/js/services.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = __dirname;
const PORT = Number(process.env.PORT || 4173);
const HOST = process.env.HOST || '0.0.0.0';
const DEFAULT_ADMIN_KEY = 'festive-admin';
const ADMIN_KEY = process.env.ADMIN_KEY || DEFAULT_ADMIN_KEY;
const DEPLOYED = Boolean(process.env.VERCEL || process.env.VERCEL_ENV);
const ADMIN_KEY_CONFIGURED = Boolean(process.env.ADMIN_KEY) || !DEPLOYED;
const MAX_BODY_BYTES = 32 * 1024;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.pdf': 'application/pdf'
};

const STATUSES = ['pending', 'confirmed', 'completed', 'cancelled'];
const rateBuckets = new Map();

/* ------------------------------------------------------------------ data */

/* The booking store lives in lib/store.mjs. Locally it is an atomic JSON file;
 * on Vercel it is Upstash Redis, because the function filesystem is temporary. */

/* ------------------------------------------------------------- utilities */

function json(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff'
  });
  res.end(body);
}

function html(res, status, body) {
  res.writeHead(status, {
    'Content-Type': 'text/html; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store'
  });
  res.end(body);
}

async function readJsonBody(req) {
  if (Object.prototype.hasOwnProperty.call(req, 'body') && req.body !== undefined) {
    try {
      const body = req.body;
      if (Buffer.isBuffer(body)) return body.length ? JSON.parse(body.toString('utf8')) : {};
      if (typeof body === 'string') return body.trim() ? JSON.parse(body) : {};
      if (body && typeof body === 'object') return body;
    } catch {
      throw Object.assign(new Error('Invalid JSON body'), { status: 400 });
    }
  }

  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(Object.assign(new Error('Request body too large'), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(Object.assign(new Error('Invalid JSON body'), { status: 400 }));
      }
    });
    req.on('error', reject);
  });
}

function clientIp(req) {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.length) return forwarded.split(',')[0].trim();
  return req.socket.remoteAddress || 'unknown';
}

function rateLimit(key, limit, windowMs) {
  const now = Date.now();
  const bucket = rateBuckets.get(key) || [];
  const fresh = bucket.filter((timestamp) => now - timestamp < windowMs);
  if (fresh.length >= limit) {
    rateBuckets.set(key, fresh);
    return false;
  }
  fresh.push(now);
  rateBuckets.set(key, fresh);
  if (rateBuckets.size > 5000) {
    for (const [mapKey, entries] of rateBuckets) {
      if (!entries.some((timestamp) => now - timestamp < windowMs)) rateBuckets.delete(mapKey);
    }
  }
  return true;
}

function safeEqual(a = '', b = '') {
  const first = createHash('sha256').update(String(a)).digest();
  const second = createHash('sha256').update(String(b)).digest();
  return timingSafeEqual(first, second);
}

function authorized(url) {
  return ADMIN_KEY_CONFIGURED && safeEqual(url.searchParams.get('key') || '', ADMIN_KEY);
}

function adminGuard(res, url) {
  if (!ADMIN_KEY_CONFIGURED) {
    json(res, 503, {
      ok: false,
      error: 'Admin access is not configured. Set the ADMIN_KEY environment variable and redeploy.'
    });
    return false;
  }
  if (!authorized(url)) {
    json(res, 401, { ok: false, error: 'Invalid admin key.' });
    return false;
  }
  return true;
}

function text(value, max = 200) {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

function makeReference(bookings) {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const token = randomBytes(3).toString('hex').toUpperCase().slice(0, 5);
    const reference = `CTW-${token}`;
    if (!bookings.some((booking) => booking.reference === reference)) return reference;
  }
  return `CTW-${Date.now().toString(36).toUpperCase()}`;
}

function slotsFor(date) {
  return SLOT_TIMES.map((time) => ({
    time,
    label: formatTime(time),
    remaining: SLOT_CAPACITY,
    available: true
  }));
}

function availabilityFor(date, bookings) {
  const closed = isSunday(date);
  const slots = slotsFor(date);
  if (closed) {
    return {
      date,
      closed: true,
      capacity: SLOT_CAPACITY,
      slots: slots.map((slot) => ({ ...slot, remaining: 0, available: false }))
    };
  }
  const active = bookings.filter(
    (booking) => booking.date === date && ['pending', 'confirmed'].includes(booking.status)
  );
  return {
    date,
    closed: false,
    capacity: SLOT_CAPACITY,
    slots: slots.map((slot) => {
      const used = active.filter((booking) => booking.time === slot.time).length;
      const remaining = Math.max(0, SLOT_CAPACITY - used);
      return { ...slot, remaining, available: remaining > 0 };
    })
  };
}

function publicBooking(booking) {
  return {
    reference: booking.reference,
    status: booking.status,
    date: booking.date,
    time: booking.time,
    timeLabel: formatTime(booking.time),
    serviceId: booking.serviceId,
    serviceName: booking.serviceName,
    variantId: booking.variantId || null,
    variantLabel: booking.variantLabel || null,
    sizeLabel: booking.sizeLabel,
    frequencyLabel: booking.frequencyLabel,
    addons: booking.addons.map((addon) => ({ id: addon.id, name: addon.name, price: addon.price })),
    quote: booking.quote,
    totalLabel: money(booking.quote.total),
    createdAt: booking.createdAt,
    name: booking.contact.name,
    phone: booking.contact.phone
  };
}

function adminBooking(booking) {
  return {
    ...publicBooking(booking),
    email: booking.contact.email,
    address: booking.contact.address,
    notes: booking.contact.notes,
    consent: Boolean(booking.contact.consent),
    updatedAt: booking.updatedAt || null,
    source: booking.source || 'website'
  };
}

/* ---------------------------------------------------------------- router */

async function handleApi(req, res, url) {
  if (!rateLimit(`api:${clientIp(req)}`, 60, 60_000)) {
    return json(res, 429, { ok: false, error: 'Too many requests. Please try again in a minute.' });
  }

  if (url.pathname === '/api/health' && req.method === 'GET') {
    return json(res, 200, {
      ok: true,
      business: BUSINESS.name,
      today: todayISO(),
      seasonal: SEASONAL.enabled
    });
  }

  if (url.pathname === '/api/availability' && req.method === 'GET') {
    const date = url.searchParams.get('date') || '';
    if (!isValidDateISO(date)) {
      return json(res, 400, { ok: false, error: 'Choose a valid date.' });
    }
    if (!isWithinBookingWindow(date)) {
      return json(res, 400, {
        ok: false,
        error: 'Bookings open from tomorrow up to 60 days ahead.',
        earliest: addDaysISO(todayISO(), 1)
      });
    }
    const store = await readStore();
    return json(res, 200, { ok: true, ...availabilityFor(date, store.bookings) });
  }

  if (url.pathname === '/api/bookings' && req.method === 'POST') {
    if (!rateLimit(`booking:${clientIp(req)}`, 8, 10 * 60_000)) {
      return json(res, 429, { ok: false, error: 'Too many booking attempts. Please call us instead.' });
    }

    let body;
    try {
      body = await readJsonBody(req);
    } catch (error) {
      return json(res, error.status || 400, { ok: false, error: error.message });
    }

    const errors = [];
    const service = serviceById(text(body.serviceId, 40));
    if (!service) errors.push('Choose a valid service.');

    const sizeId = text(body.sizeId, 60);
    if (service && !service.sizes.some((size) => size.id === sizeId)) errors.push('Choose a valid size.');

    const variantId = text(body.variantId, 40) || service?.variants?.[0]?.id || '';
    if (service?.variants && !service.variants.some((variant) => variant.id === variantId)) {
      errors.push('Choose a valid clean type.');
    }

    const requestedFrequency = text(body.frequencyId, 40) || 'one-time';
    const frequencyAllowed = !service || !service.recurring || requestedFrequency === 'one-time'
      ? FREQUENCIES.some((frequency) => frequency.id === 'one-time')
      : FREQUENCIES.some((frequency) => frequency.id === requestedFrequency);
    if (!frequencyAllowed) errors.push('Choose a valid visit frequency.');

    const addonIds = Array.isArray(body.addonIds)
      ? [...new Set(body.addonIds.filter((id) => typeof id === 'string').slice(0, 8))]
      : [];
    if (service && addonIds.some((id) => !ADDONS.some((addon) => addon.id === id && addon.services.includes(service.id)))) {
      errors.push('One of those extras is not available for this service.');
    }

    const date = text(body.date, 10);
    if (!isValidDateISO(date) || !isWithinBookingWindow(date)) {
      errors.push('Choose a date between tomorrow and 60 days from now.');
    } else if (isSunday(date)) {
      errors.push('We are closed on Sundays. Please choose another day.');
    }

    const time = text(body.time, 5);
    if (!SLOT_TIMES.includes(time)) errors.push('Choose an available time slot.');

    const name = text(body.name, 80);
    if (name.length < 2) errors.push('Enter your full name.');

    const phone = text(body.phone, 24);
    if (!/^\+?[\d\s()-]{7,20}$/.test(phone) || phone.replace(/\D/g, '').length < 7) {
      errors.push('Enter a valid phone number.');
    }

    const email = text(body.email, 120);
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) errors.push('Enter a valid email address.');

    const address = text(body.address, 220);
    if (address.length < 5) errors.push('Enter the service address.');

    const notes = text(body.notes, 500);
    const requestId = text(body.requestId, 64);
    if (body.consent !== true) errors.push('Please agree to be contacted about your booking.');

    if (errors.length) {
      return json(res, 422, { ok: false, error: errors[0], errors });
    }

    const result = await mutateStore(async (store) => {
      if (requestId) {
        const existing = store.bookings.find((booking) => booking.requestId === requestId);
        if (existing) return { duplicate: true, booking: existing };
      }

      const availability = availabilityFor(date, store.bookings);
      if (availability.closed) {
        return { error: 'We are closed on Sundays. Please choose another day.' };
      }
      const slot = availability.slots.find((entry) => entry.time === time);
      if (!slot || !slot.available) {
        return { error: 'That time was just taken. Please choose another slot.' };
      }

      const quote = calculateQuote({
        serviceId: service.id,
        sizeId,
        variantId,
        frequencyId: service.recurring ? requestedFrequency : 'one-time',
        addonIds,
        date
      });

      const booking = {
        reference: makeReference(store.bookings),
        status: 'pending',
        requestId: requestId || undefined,
        createdAt: new Date().toISOString(),
        date,
        time,
        serviceId: service.id,
        serviceName: service.name,
        variantId: quote.variantId,
        variantLabel: quote.variant?.label || null,
        sizeId: quote.sizeId,
        sizeLabel: quote.size.label,
        frequencyId: quote.frequencyId,
        frequencyLabel: quote.frequency.label,
        addons: quote.addons.map(({ id, name, price }) => ({ id, name, price })),
        contact: { name, phone, email, address, notes, consent: true },
        quote: {
          serviceTotal: quote.serviceTotal,
          addonTotal: quote.addonTotal,
          frequencyDiscount: quote.frequencyDiscount,
          seasonalApplied: quote.seasonalApplied,
          seasonalDiscount: quote.seasonalDiscount,
          total: quote.total,
          currency: BUSINESS.currency
        },
        source: 'website'
      };
      store.bookings.push(booking);
      return { booking };
    });

    if (result.error) return json(res, 409, { ok: false, error: result.error });
    const status = result.duplicate ? 200 : 201;
    return json(res, status, { ok: true, booking: publicBooking(result.booking) });
  }

  if (url.pathname === '/api/admin/bookings') {
    if (!adminGuard(res, url)) return;
    const store = await readStore();
    if (req.method === 'GET') {
      const sorted = [...store.bookings].sort((a, b) => {
        const aKey = `${a.date}T${a.time}`;
        const bKey = `${b.date}T${b.time}`;
        return b.createdAt.localeCompare(a.createdAt) || aKey.localeCompare(bKey);
      });
      const today = todayISO();
      const upcoming = sorted.filter(
        (booking) => booking.date >= today && !['cancelled', 'completed'].includes(booking.status)
      );
      const stats = {
        total: sorted.length,
        pending: sorted.filter((booking) => booking.status === 'pending').length,
        upcoming: upcoming.length,
        estimatedValue: sorted
          .filter((booking) => booking.status !== 'cancelled')
          .reduce((sum, booking) => sum + (booking.quote?.total || 0), 0)
      };
      return json(res, 200, { ok: true, bookings: sorted.map(adminBooking), stats });
    }
    return json(res, 405, { ok: false, error: 'Method not allowed.' });
  }

  const adminMatch = url.pathname.match(/^\/api\/admin\/bookings\/([A-Za-z0-9-]{3,32})$/);
  if (adminMatch) {
    if (!adminGuard(res, url)) return;
    if (req.method !== 'PATCH') return json(res, 405, { ok: false, error: 'Method not allowed.' });
    let body;
    try {
      body = await readJsonBody(req);
    } catch (error) {
      return json(res, error.status || 400, { ok: false, error: error.message });
    }
    if (!STATUSES.includes(body.status)) {
      return json(res, 422, { ok: false, error: 'Choose a valid status.' });
    }

    const updated = await mutateStore(async (store) => {
      const booking = store.bookings.find((item) => item.reference === adminMatch[1]);
      if (!booking) return null;
      booking.status = body.status;
      booking.updatedAt = new Date().toISOString();
      return booking;
    });

    if (!updated) return json(res, 404, { ok: false, error: 'Booking not found.' });
    return json(res, 200, { ok: true, booking: adminBooking(updated) });
  }

  return json(res, 404, { ok: false, error: 'API route not found.' });
}

/* ------------------------------------------------------------ static site */

async function serveStatic(req, res, url) {
  if (!['GET', 'HEAD'].includes(req.method)) {
    return json(res, 405, { ok: false, error: 'Method not allowed.' });
  }

  let pathname;
  try {
    pathname = decodeURIComponent(url.pathname);
  } catch {
    return html(res, 400, '<h1>Bad request</h1>');
  }
  if (pathname.includes('\0')) return html(res, 400, '<h1>Bad request</h1>');

  if (pathname === '/admin' || pathname === '/admin/') pathname = '/admin.html';
  if (pathname === '/') pathname = '/index.html';

  const filePath = path.resolve(PUBLIC_DIR, `.${pathname}`);
  if (!filePath.startsWith(PUBLIC_DIR + path.sep)) {
    return html(res, 403, '<h1>Forbidden</h1>');
  }

  const relativePath = path.relative(PUBLIC_DIR, filePath).split(path.sep).join('/');
  const isPublicFile =
    relativePath === 'index.html' ||
    relativePath === 'admin.html' ||
    relativePath === 'robots.txt' ||
    relativePath.startsWith('assets/');
  if (!isPublicFile) return html(res, 404, '<h1>Page not found</h1>');

  const ext = path.extname(filePath).toLowerCase();
  if (!MIME[ext] || pathname.startsWith('/data/') || pathname.includes('tmp-candidates')) {
    return html(res, 404, '<h1>Page not found</h1>');
  }

  try {
    const file = await readFile(filePath);
    const isHtml = ext === '.html';
    const isFont = ext === '.woff2';
    const isImage = ['.webp', '.jpg', '.jpeg', '.png', '.svg', '.ico'].includes(ext);
    res.writeHead(200, {
      'Content-Type': MIME[ext],
      'Content-Length': file.length,
      'Cache-Control': isHtml ? 'no-cache' : isImage || isFont ? 'public, max-age=604800' : 'public, max-age=3600',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'X-Frame-Options': 'DENY',
      'Content-Security-Policy': [
        "default-src 'self'",
        "img-src 'self' data:",
        "style-src 'self' 'unsafe-inline'",
        "script-src 'self'",
        "font-src 'self'",
        "connect-src 'self'",
        "base-uri 'none'",
        "form-action 'self'",
        "frame-ancestors 'none'"
      ].join('; ')
    });
    if (req.method === 'HEAD') return res.end();
    return res.end(file);
  } catch (error) {
    if (error.code === 'ENOENT') return html(res, 404, '<h1>Page not found</h1>');
    console.error('[static]', error);
    return html(res, 500, '<h1>Something went wrong</h1>');
  }
}

/* --------------------------------------------------------------- handlers */

function handleError(res, error) {
  if (error instanceof StorageNotConfiguredError) {
    console.error('[store]', error.message);
    if (!res.headersSent) return json(res, 503, { ok: false, error: error.message });
    return res.end();
  }
  console.error('[server]', error);
  if (!res.headersSent) return json(res, 500, { ok: false, error: 'Something went wrong.' });
  return res.end();
}

/* Entry point used by the Vercel functions in api/. Only API routes. */
export async function handleApiRequest(req, res) {
  try {
    const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    return await handleApi(req, res, url);
  } catch (error) {
    return handleError(res, error);
  }
}

/* Full router used by the local Node server: API + static files. */
export async function handleRequest(req, res) {
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  try {
    if (url.pathname.startsWith('/api/')) {
      return await handleApi(req, res, url);
    }
    return await serveStatic(req, res, url);
  } catch (error) {
    return handleError(res, error);
  }
}

const isMain =
  Boolean(process.argv[1]) &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
  const server = createServer(handleRequest);

  server.listen(PORT, HOST, () => {
    const keyHint = !ADMIN_KEY_CONFIGURED
      ? 'DISABLED — set ADMIN_KEY in the deployment environment'
      : process.env.ADMIN_KEY
        ? 'set via ADMIN_KEY'
        : 'festive-admin — local default, change before launch';
    const storage = !storageConfigured()
      ? 'NOT CONFIGURED — add Upstash Redis in Vercel'
      : storageMode() === 'redis'
        ? 'Upstash Redis'
        : 'data/bookings.json';
    console.log(`\n  Clean The World is running`);
    console.log(`  → http://localhost:${PORT}`);
    console.log(`  → Admin: http://localhost:${PORT}/admin  (key: ${keyHint})`);
    console.log(`  → Storage: ${storage}`);
    console.log(`  → Seasonal offer: ${SEASONAL.enabled ? 'ON' : 'OFF'} (${SEASONAL.startDate} → ${SEASONAL.endDate})\n`);
  });

  const shutdown = () => {
    console.log('\n  Closing up. Sparkle you later.');
    server.close(() => process.exit(0));
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
