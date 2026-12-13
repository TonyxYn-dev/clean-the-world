import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  addDaysISO,
  calculateQuote,
  isSunday,
  todayISO
} from '../assets/js/services.js';

const projectRoot = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const ADMIN_KEY = 'test-admin-key';

function freePort() {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
}

function nextOpenDate(offset = 2) {
  let date = addDaysISO(todayISO(), offset);
  while (isSunday(date)) date = addDaysISO(date, 1);
  return date;
}

function nextSunday() {
  let date = addDaysISO(todayISO(), 1);
  while (!isSunday(date)) date = addDaysISO(date, 1);
  return date;
}

function seedBooking(reference, date, time, requestId) {
  return {
    reference,
    status: 'pending',
    requestId,
    createdAt: new Date().toISOString(),
    date,
    time,
    serviceId: 'house',
    serviceName: 'House cleaning',
    variantId: 'normal',
    variantLabel: 'Normal clean',
    sizeId: 'bed-2-3',
    sizeLabel: '2–3 bedrooms',
    frequencyId: 'one-time',
    frequencyLabel: 'One-time',
    addons: [],
    contact: {
      name: `Seed ${reference}`,
      phone: '0803 000 0000',
      email: `${reference.toLowerCase()}@example.com`,
      address: '1 Seed Street, Nsukka, Enugu',
      notes: 'Seeded by the test suite.',
      consent: true
    },
    quote: {
      serviceTotal: 15000,
      addonTotal: 0,
      frequencyDiscount: 0,
      seasonalApplied: true,
      seasonalDiscount: 2250,
      total: 12750,
      currency: 'NGN'
    },
    source: 'website'
  };
}

test('booking API end-to-end', async (t) => {
  const dataDir = await mkdtemp(path.join(os.tmpdir(), 'ctw-test-'));
  const port = await freePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  const date = nextOpenDate();
  const sunday = nextSunday();

  await writeFile(
    path.join(dataDir, 'bookings.json'),
    JSON.stringify(
      { bookings: [seedBooking('CTW-SEED1', date, '08:00', 'seed-1'), seedBooking('CTW-SEED2', date, '08:00', 'seed-2')] },
      null,
      2
    ),
    'utf8'
  );

  const buildOutput = [];
  const child = spawn(process.execPath, ['server.mjs'], {
    cwd: projectRoot,
    env: {
      ...process.env,
      PORT: String(port),
      HOST: '127.0.0.1',
      ADMIN_KEY,
      DATA_DIR: dataDir
    },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  child.stdout.on('data', (chunk) => buildOutput.push(chunk.toString()));
  child.stderr.on('data', (chunk) => buildOutput.push(chunk.toString()));

  const api = async (pathname, options = {}) => {
    const response = await fetch(`${baseUrl}${pathname}`, options);
    const payload = await response.json().catch(() => null);
    return { response, payload };
  };

  const adminUrl = (pathname) => `${pathname}${pathname.includes('?') ? '&' : '?'}key=${encodeURIComponent(ADMIN_KEY)}`;

  try {
    let healthy = false;
    for (let attempt = 0; attempt < 80; attempt += 1) {
      try {
        const response = await fetch(`${baseUrl}/api/health`);
        if (response.ok) {
          healthy = true;
          break;
        }
      } catch {
        // Server not listening yet.
      }
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    assert.equal(healthy, true, `Server did not start:\n${buildOutput.join('')}`);

    await t.test('health and availability', async () => {
      const health = await api('/api/health');
      assert.equal(health.response.status, 200);
      assert.equal(health.payload.ok, true);
      assert.equal(health.payload.today, todayISO());

      const day = await api(`/api/availability?date=${date}`);
      assert.equal(day.response.status, 200);
      assert.equal(day.payload.closed, false);
      assert.equal(day.payload.capacity, 2);
      const eight = day.payload.slots.find((slot) => slot.time === '08:00');
      const ten = day.payload.slots.find((slot) => slot.time === '10:00');
      assert.equal(eight.available, false, 'seeded slot should be full');
      assert.equal(eight.remaining, 0);
      assert.equal(ten.available, true);

      const closed = await api(`/api/availability?date=${sunday}`);
      assert.equal(closed.response.status, 200);
      assert.equal(closed.payload.closed, true);
      assert.ok(closed.payload.slots.every((slot) => slot.available === false));

      const bad = await api('/api/availability?date=not-a-date');
      assert.equal(bad.response.status, 400);
      assert.equal(bad.payload.ok, false);
    });

    const validBooking = {
      serviceId: 'house',
      variantId: 'normal',
      sizeId: 'bed-2-3',
      frequencyId: 'weekly',
      addonIds: ['oven'],
      date,
      time: '10:00',
      name: 'API Test Guest',
      phone: '+234 803 555 0199',
      email: 'api@example.com',
      address: '1 Test Close, Nsukka, Enugu',
      notes: 'Please call on arrival.',
      consent: true,
      requestId: 'api-valid-1'
    };

    await t.test('validation rejects incomplete requests', async () => {
      const { response, payload } = await api('/api/bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ serviceId: 'house' })
      });
      assert.equal(response.status, 422);
      assert.equal(payload.ok, false);
      assert.ok(Array.isArray(payload.errors));
      assert.ok(payload.errors.length >= 3);
    });

    let createdReference = '';

    await t.test('rejects an invalid clean type', async () => {
      const { response, payload } = await api('/api/bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...validBooking,
          variantId: 'not-a-clean-type',
          requestId: 'api-bad-variant'
        })
      });
      assert.equal(response.status, 422);
      assert.match(payload.error, /clean type/i);
    });

    await t.test('creates a booking and re-prices on the server', async () => {
      const { response, payload } = await api('/api/bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(validBooking)
      });

      assert.equal(response.status, 201);
      assert.equal(payload.ok, true);
      assert.match(payload.booking.reference, /^CTW-[A-Z0-9]{3,}$/);
      assert.equal(payload.booking.status, 'pending');
      assert.equal(payload.booking.variantId, 'normal');
      assert.equal(payload.booking.variantLabel, 'Normal clean');
      assert.equal(payload.booking.email, undefined, 'public response must not leak contact details');

      const expected = calculateQuote({
        serviceId: 'house',
        sizeId: 'bed-2-3',
        frequencyId: 'weekly',
        addonIds: ['oven'],
        date
      });
      assert.equal(payload.booking.quote.total, expected.total);
      assert.equal(payload.booking.quote.seasonalDiscount, expected.seasonalDiscount);
      assert.equal(payload.booking.quote.frequencyDiscount, expected.frequencyDiscount);
      assert.equal(payload.booking.totalLabel, new Intl.NumberFormat('en-NG', {
        style: 'currency',
        currency: 'NGN',
        maximumFractionDigits: 0
      }).format(expected.total));

      createdReference = payload.booking.reference;
    });

    await t.test('idempotent retries return the same booking', async () => {
      const { response, payload } = await api('/api/bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(validBooking)
      });
      assert.equal(response.status, 200);
      assert.equal(payload.booking.reference, createdReference);
    });

    await t.test('rejects a full time slot', async () => {
      const { response, payload } = await api('/api/bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...validBooking,
          time: '08:00',
          requestId: 'api-capacity-1'
        })
      });
      assert.equal(response.status, 409);
      assert.match(payload.error, /just taken/i);
    });

    await t.test('rejects Sunday bookings', async () => {
      const { response, payload } = await api('/api/bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...validBooking,
          date: sunday,
          requestId: 'api-sunday-1'
        })
      });
      assert.equal(response.status, 422);
      assert.match(payload.error, /Sundays/i);
    });

    await t.test('admin authentication is required', async () => {
      const anonymous = await api('/api/admin/bookings');
      assert.equal(anonymous.response.status, 401);

      const wrong = await api('/api/admin/bookings?key=wrong-key');
      assert.equal(wrong.response.status, 401);
    });

    await t.test('admin list exposes guest details and accurate stats', async () => {
      const { response, payload } = await api(adminUrl('/api/admin/bookings'));
      assert.equal(response.status, 200);
      assert.equal(payload.bookings.length, 3);
      assert.equal(payload.stats.total, 3);
      assert.equal(payload.stats.pending, 3);

      const created = payload.bookings.find((booking) => booking.reference === createdReference);
      assert.equal(created.email, 'api@example.com');
      assert.equal(created.address, '1 Test Close, Nsukka, Enugu');
      assert.equal(created.notes, 'Please call on arrival.');
      assert.equal(created.consent, true);
      assert.equal(created.source, 'website');
      assert.equal(created.updatedAt, null);

      const expected = calculateQuote({
        serviceId: 'house',
        sizeId: 'bed-2-3',
        frequencyId: 'weekly',
        addonIds: ['oven'],
        date
      });
      assert.equal(payload.stats.estimatedValue, 12750 * 2 + expected.total);
    });

    await t.test('admin status updates are validated and persisted', async () => {
      const wrongKey = await api(`/api/admin/bookings/${createdReference}?key=wrong`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'confirmed' })
      });
      assert.equal(wrongKey.response.status, 401);

      const invalid = await api(adminUrl(`/api/admin/bookings/${createdReference}`), {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'lost' })
      });
      assert.equal(invalid.response.status, 422);

      const updated = await api(adminUrl(`/api/admin/bookings/${createdReference}`), {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'confirmed' })
      });
      assert.equal(updated.response.status, 200);
      assert.equal(updated.payload.booking.status, 'confirmed');
      assert.ok(updated.payload.booking.updatedAt);

      const missing = await api(adminUrl('/api/admin/bookings/CTW-NOPE'), {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'cancelled' })
      });
      assert.equal(missing.response.status, 404);

      const list = await api(adminUrl('/api/admin/bookings'));
      const persisted = list.payload.bookings.find((booking) => booking.reference === createdReference);
      assert.equal(persisted.status, 'confirmed');
      assert.equal(list.payload.stats.pending, 2);
    });

    await t.test('static site protects bookings and sends a strict CSP', async () => {
      const robots = await fetch(`${baseUrl}/robots.txt`);
      assert.equal(robots.status, 200);
      assert.match(await robots.text(), /Disallow: \/admin/);

      const admin = await fetch(`${baseUrl}/admin`);
      assert.equal(admin.status, 200);
      assert.match(admin.headers.get('content-security-policy'), /script-src 'self'/);
      assert.equal(admin.headers.get('x-frame-options'), 'DENY');

      const adminSlash = await fetch(`${baseUrl}/admin/`);
      assert.equal(adminSlash.status, 200);

      const privateData = await fetch(`${baseUrl}/data/bookings.json`);
      assert.equal(privateData.status, 404);

      const serverSource = await fetch(`${baseUrl}/server.mjs`);
      assert.equal(serverSource.status, 404);

      const storeSource = await fetch(`${baseUrl}/lib/store.mjs`);
      assert.equal(storeSource.status, 404);
    });
  } finally {
    child.kill('SIGTERM');
    await new Promise((resolve) => {
      const timer = setTimeout(() => {
        child.kill('SIGKILL');
        resolve();
      }, 2000);
      child.once('exit', () => {
        clearTimeout(timer);
        resolve();
      });
    });
    await rm(dataDir, { recursive: true, force: true });
  }
});
