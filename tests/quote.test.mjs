import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ADDONS,
  FREQUENCIES,
  SEASONAL,
  SLOT_CAPACITY,
  addDaysISO,
  calculateQuote,
  formatDateLong,
  formatTime,
  isSeasonActive,
  isSunday,
  isWithinBookingWindow,
  money,
  serviceById,
  todayISO
} from '../assets/js/services.js';

test('quote: one-time house clean applies the December offer to the service subtotal', () => {
  const quote = calculateQuote({
    serviceId: 'house',
    sizeId: 'bed-2-3',
    frequencyId: 'one-time',
    addonIds: [],
    date: '2026-12-14'
  });

  assert.equal(quote.serviceTotal, 15000);
  assert.equal(quote.variantId, 'normal');
  assert.equal(quote.addonTotal, 0);
  assert.equal(quote.frequencyDiscount, 0);
  assert.equal(quote.seasonalApplied, true);
  assert.equal(quote.seasonalDiscount, 2250);
  assert.equal(quote.total, 12750);
});

test('quote: deep clean uses its own from-price before size and seasonal discounts', () => {
  const quote = calculateQuote({
    serviceId: 'house',
    variantId: 'deep',
    sizeId: 'studio-1',
    frequencyId: 'one-time',
    addonIds: [],
    date: '2026-12-14'
  });

  assert.equal(quote.variantId, 'deep');
  assert.equal(quote.serviceTotal, 20000);
  assert.equal(quote.seasonalDiscount, 3000);
  assert.equal(quote.total, 17000);
});

test('quote: recurring discount is applied before the festive discount', () => {
  const quote = calculateQuote({
    serviceId: 'house',
    sizeId: 'bed-2-3',
    frequencyId: 'weekly',
    addonIds: ['oven'],
    date: '2026-12-14'
  });

  assert.equal(quote.serviceTotal, 15000);
  assert.equal(quote.addonTotal, 6000);
  assert.equal(quote.frequencyDiscount, 2250);
  assert.equal(quote.frequency.discount, FREQUENCIES.find((entry) => entry.id === 'weekly').discount);
  // 15% of (15,000 + 6,000) = 3,150
  assert.equal(quote.seasonalDiscount, 3150);
  assert.equal(quote.total, 15600);
});

test('quote: festive discount does not apply outside December', () => {
  const quote = calculateQuote({
    serviceId: 'house',
    sizeId: 'bed-4-5',
    frequencyId: 'biweekly',
    addonIds: [],
    date: '2027-03-15'
  });

  assert.equal(quote.serviceTotal, 20250);
  assert.equal(quote.frequencyDiscount, 2025);
  assert.equal(quote.seasonalApplied, false);
  assert.equal(quote.seasonalDiscount, 0);
  assert.equal(quote.total, 18225);
});

test('quote: non-recurring services ignore a recurring frequency', () => {
  const quote = calculateQuote({
    serviceId: 'post-construction',
    sizeId: 'sqm-100-250',
    frequencyId: 'weekly',
    addonIds: [],
    date: '2026-12-20'
  });

  assert.equal(quote.frequency.id, 'one-time');
  assert.equal(quote.frequencyDiscount, 0);
  assert.equal(quote.serviceTotal, 123250);
  assert.equal(quote.seasonalDiscount, Math.round(123250 * SEASONAL.discount));
  assert.equal(quote.total, 123250 - Math.round(123250 * SEASONAL.discount));
});

test('quote: add-ons unavailable for a service are ignored', () => {
  const quote = calculateQuote({
    serviceId: 'laundry',
    sizeId: 'items-11-25',
    frequencyId: 'one-time',
    addonIds: ['oven', 'windows', 'curtains', 'curtains'],
    date: '2026-06-10'
  });

  assert.deepEqual(quote.addonIds, ['curtains']);
  assert.equal(quote.addonTotal, 9000);
  assert.equal(quote.serviceTotal, 12800);
  assert.equal(quote.seasonalApplied, false);
});

test('quote: unknown sizes fall back to the middle option and unknown services throw', () => {
  const quote = calculateQuote({
    serviceId: 'house',
    sizeId: 'not-a-size',
    frequencyId: 'one-time',
    addonIds: [],
    date: '2026-12-14'
  });

  assert.equal(quote.size.id, 'bed-2-3');
  assert.throws(() => calculateQuote({ serviceId: 'nope', sizeId: 'x' }), /Unknown service/);
});

test('date helpers: booking window, Sundays and seasonal bounds', () => {
  const today = todayISO();
  assert.equal(isWithinBookingWindow(addDaysISO(today, 1)), true);
  assert.equal(isWithinBookingWindow(today), false);
  assert.equal(isWithinBookingWindow(addDaysISO(today, 61)), false);
  assert.equal(isWithinBookingWindow('not-a-date'), false);

  assert.equal(isSunday('2026-12-13'), true);
  assert.equal(isSunday('2026-12-14'), false);

  assert.equal(isSeasonActive('2026-12-01'), true);
  assert.equal(isSeasonActive('2026-12-31'), true);
  assert.equal(isSeasonActive('2027-01-01'), false);
});

test('formatting: times, long dates and naira amounts', () => {
  assert.equal(formatTime('08:00'), '8:00 am');
  assert.equal(formatTime('12:00'), '12:00 pm');
  assert.equal(formatTime('16:30'), '4:30 pm');
  assert.equal(formatDateLong('2026-12-14'), 'Mon, 14 December 2026');
  assert.match(money(12750), /12,750/);
  assert.equal(SLOT_CAPACITY, 2);
  assert.ok(ADDONS.every((addon) => addon.services.length > 0));
  assert.equal(serviceById('sofa').name, 'Sofa & couch cleaning');
});
