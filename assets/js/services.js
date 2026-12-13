/* Clean The World — shared brand, service and pricing configuration.
 * Used by the browser (assets/js/app.js) and by the Node booking server.
 * Edit prices, contact details and the seasonal offer in this one file.
 */

export const BUSINESS = {
  name: 'Clean The World',
  tagline: 'Cleaning Beyond The Surface',
  currency: 'NGN',
  city: 'Enugu',
  region: 'Enugu & surrounding areas',
  phoneDisplay: '+234 915 406 4903',
  phoneHref: 'tel:+2349154064903',
  whatsappNumber: '2349154064903',
  email: 'cleantheworld426@gmail.com',
  address: 'Berlima Building, UNN, Enugu, Nigeria',
  hours: [
    { days: 'Monday – Friday', time: '8:00 am – 6:00 pm' },
    { days: 'Saturday', time: '8:00 am – 5:00 pm' },
    { days: 'Sunday', time: 'Closed' }
  ],
  serviceAreas: ['Nsukka', 'Enugu city', 'GRA', 'Independence Layout', 'New Haven', 'Ogui', 'Trans-Ekulu', 'Uwani'],
  socials: [
    {
      label: 'Instagram',
      handle: '@cleantheworld0',
      href: 'https://www.instagram.com/cleantheworld0/',
      icon: 'icon-instagram'
    },
    {
      label: 'TikTok',
      handle: '@cleantheworld5',
      href: 'https://www.tiktok.com/@cleantheworld5',
      icon: 'icon-tiktok'
    }
  ]
};

export const SEASONAL = {
  enabled: true,
  startDate: '2026-12-01',
  endDate: '2026-12-31',
  discount: 0.15,
  code: 'FESTIVE15',
  shortLabel: 'Festive offer',
  headline: '15% off every December clean',
  detail:
    'Choose any service for a date in December and 15% comes off your estimate — our little gift to your home.',
  ribbon: 'Festive offer · 15% off December cleans'
};

export const SERVICES = [
  {
    id: 'house',
    name: 'House cleaning',
    icon: 'icon-house',
    image: 'assets/img/service-house.webp',
    alt: 'A freshly cleaned, light-filled bathroom',
    tag: 'Most booked',
    blurb:
      'Normal upkeep from ₦15,000, or a top-to-bottom deep reset from ₦20,000. Every room, surface and skirting board, finished with care.',
    price: 15000,
    unit: 'per visit',
    recurring: true,
    variants: [
      {
        id: 'normal',
        label: 'Normal clean',
        note: 'Regular upkeep, dusting and a fresh surface clean'
      },
      {
        id: 'deep',
        label: 'Deep clean',
        price: 20000,
        note: 'Top-to-bottom reset for built-up grime and seasonal refresh'
      }
    ],
    includes: ['All rooms, kitchen & bathrooms', 'Dusting, vacuuming & mopping', 'High-touch points sanitised'],
    sizes: [
      { id: 'studio-1', label: 'Studio / 1 bedroom', multiplier: 1 },
      { id: 'bed-2-3', label: '2–3 bedrooms', multiplier: 1 },
      { id: 'bed-4-5', label: '4–5 bedrooms', multiplier: 1.35 },
      { id: 'bed-6-plus', label: '6+ bedrooms', multiplier: 1.7 }
    ]
  },
  {
    id: 'post-construction',
    name: 'Post-construction cleaning',
    icon: 'icon-hammer',
    image: 'assets/img/service-construction.webp',
    alt: 'A construction site mid-build before the final clean',
    tag: 'Move-in ready',
    blurb:
      'Dust, paint splatter, cement film and debris removed — so your new space is truly ready to live in.',
    price: 85000,
    unit: 'per project',
    recurring: false,
    includes: ['Fine dust & debris removal', 'Paint, grout & cement film', 'Final handover-ready finish'],
    sizes: [
      { id: 'sqm-under-100', label: 'Under 100 m²', multiplier: 1 },
      { id: 'sqm-100-250', label: '100–250 m²', multiplier: 1.45 },
      { id: 'sqm-250-500', label: '250–500 m²', multiplier: 2 },
      { id: 'sqm-500-plus', label: '500+ m²', multiplier: 2.6 }
    ]
  },
  {
    id: 'laundry',
    name: 'Laundry services',
    icon: 'icon-washer',
    image: 'assets/img/service-laundry.webp',
    alt: 'Folded clean towels and blankets being carried',
    tag: 'Same-week pickup',
    blurb:
      'Wash, dry, fold and press with careful fabric care. Collected from your door and returned fresh.',
    price: 8000,
    unit: 'per basket',
    recurring: true,
    includes: ['Wash, dry & fold', 'Fabric-sorted care', 'Pickup & delivery'],
    sizes: [
      { id: 'items-10', label: 'Up to 10 items', multiplier: 1 },
      { id: 'items-11-25', label: '11–25 items', multiplier: 1.6 },
      { id: 'items-26-40', label: '26–40 items', multiplier: 2.3 },
      { id: 'items-40-plus', label: '40+ items', multiplier: 3 }
    ]
  },
  {
    id: 'sofa',
    name: 'Sofa & couch cleaning',
    icon: 'icon-sofa',
    image: 'assets/img/service-sofa.webp',
    alt: 'A bright, comfortable living room with a clean sofa',
    tag: 'Deep refresh',
    blurb:
      'Upholstery deep-cleaned to lift stains, pet odours and everyday grime — without harsh residue.',
    price: 18000,
    unit: 'per sofa',
    recurring: true,
    includes: ['Fabric-safe deep clean', 'Stain & odour treatment', 'Pet- and family-safe products'],
    sizes: [
      { id: 'seats-1-2', label: '1–2 seats', multiplier: 1 },
      { id: 'seats-3', label: '3 seats', multiplier: 1.35 },
      { id: 'seats-4-6', label: '4–6 seats', multiplier: 1.8 },
      { id: 'seats-7-plus', label: '7+ seats / sectional', multiplier: 2.4 }
    ]
  },
  {
    id: 'lawn',
    name: 'Lawn care & fumigation',
    icon: 'icon-leaf',
    image: 'assets/img/service-lawn.webp',
    alt: 'A lush green garden with freshly cut grass',
    tag: 'Seasonal pick',
    blurb:
      'Sharp, tidy grass cutting plus safe fumigation to keep your outdoor space healthy and pest-free.',
    price: 20000,
    unit: 'per visit',
    recurring: true,
    includes: ['Grass cutting & edging', 'Green-waste removal', 'Targeted, pet-safe fumigation'],
    sizes: [
      { id: 'plot-small', label: 'Small compound', multiplier: 1 },
      { id: 'plot-medium', label: 'Medium compound', multiplier: 1.5 },
      { id: 'plot-large', label: 'Large compound', multiplier: 2.1 },
      { id: 'plot-estate', label: 'Estate / commercial', multiplier: 3.2 }
    ]
  }
];

export const ADDONS = [
  { id: 'fridge', name: 'Inside the fridge', price: 5000, services: ['house', 'post-construction'] },
  { id: 'oven', name: 'Inside the oven', price: 6000, services: ['house', 'post-construction'] },
  { id: 'windows', name: 'Interior windows', price: 7000, services: ['house', 'post-construction'] },
  { id: 'curtains', name: 'Curtains & drapes', price: 9000, services: ['house', 'laundry', 'sofa'] },
  { id: 'patio', name: 'Balcony & patio', price: 8000, services: ['house', 'post-construction', 'lawn'] }
];

export const FREQUENCIES = [
  { id: 'one-time', label: 'One-time', discount: 0, note: 'Just this once' },
  { id: 'weekly', label: 'Weekly', discount: 0.15, note: 'Save 15%' },
  { id: 'biweekly', label: 'Every 2 weeks', discount: 0.1, note: 'Save 10%' },
  { id: 'monthly', label: 'Monthly', discount: 0.05, note: 'Save 5%' }
];

export const SLOT_TIMES = ['08:00', '10:00', '12:00', '14:00', '16:00'];
export const SLOT_CAPACITY = 2;
export const BOOKING_WINDOW_DAYS = 60;

export function money(value) {
  return new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency: BUSINESS.currency,
    maximumFractionDigits: 0
  }).format(value);
}

export function serviceById(id) {
  return SERVICES.find((service) => service.id === id);
}

export function todayISO(timeZone = 'Africa/Lagos') {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(new Date());
}

export function addDaysISO(dateISO, days) {
  const [year, month, day] = dateISO.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + days));
  return date.toISOString().slice(0, 10);
}

export function isValidDateISO(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

export function isSunday(dateISO) {
  const [year, month, day] = dateISO.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay() === 0;
}

export function isWithinBookingWindow(dateISO) {
  const today = todayISO();
  return dateISO >= addDaysISO(today, 1) && dateISO <= addDaysISO(today, BOOKING_WINDOW_DAYS);
}

export function isSeasonActive(dateISO = todayISO()) {
  return Boolean(
    SEASONAL.enabled &&
      typeof dateISO === 'string' &&
      dateISO >= SEASONAL.startDate &&
      dateISO <= SEASONAL.endDate
  );
}

export function formatDateLong(dateISO) {
  if (!isValidDateISO(dateISO)) return '';
  const [year, month, day] = dateISO.split('-').map(Number);
  return new Intl.DateTimeFormat('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC'
  }).format(new Date(Date.UTC(year, month - 1, day)));
}

export function formatTime(time) {
  const [hours, minutes] = time.split(':').map(Number);
  const suffix = hours >= 12 ? 'pm' : 'am';
  const displayHour = hours % 12 || 12;
  return `${displayHour}:${String(minutes).padStart(2, '0')} ${suffix}`;
}

/**
 * Build a server-safe quote. Unknown ids fall back gracefully so a stale
 * browser tab cannot submit a price that does not exist.
 */
export function calculateQuote({
  serviceId,
  sizeId,
  variantId,
  frequencyId = 'one-time',
  addonIds = [],
  date
} = {}) {
  const service = serviceById(serviceId);
  if (!service) throw new Error('Unknown service');

  const variant =
    service.variants?.find((option) => option.id === variantId) || service.variants?.[0] || null;
  const size = service.sizes.find((option) => option.id === sizeId) || service.sizes[1] || service.sizes[0];
  const frequency =
    (service.recurring && FREQUENCIES.find((option) => option.id === frequencyId)) ||
    FREQUENCIES.find((option) => option.id === 'one-time');

  const validAddonIds = Array.isArray(addonIds) ? addonIds : [];
  const addons = ADDONS.filter(
    (addon) => validAddonIds.includes(addon.id) && addon.services.includes(service.id)
  );

  const serviceTotal = Math.round((variant?.price ?? service.price) * size.multiplier);
  const addonTotal = addons.reduce((sum, addon) => sum + addon.price, 0);
  const frequencyDiscount = Math.round(serviceTotal * frequency.discount);
  const seasonalApplied = isSeasonActive(date);
  const seasonalDiscount = seasonalApplied
    ? Math.round((serviceTotal + addonTotal) * SEASONAL.discount)
    : 0;
  const total = Math.max(0, serviceTotal + addonTotal - frequencyDiscount - seasonalDiscount);

  return {
    serviceId: service.id,
    sizeId: size.id,
    variantId: variant?.id || null,
    frequencyId: frequency.id,
    addonIds: addons.map((addon) => addon.id),
    service,
    size,
    variant,
    frequency,
    addons,
    date,
    serviceTotal,
    addonTotal,
    frequencyDiscount,
    seasonalApplied,
    seasonalDiscount,
    total
  };
}
