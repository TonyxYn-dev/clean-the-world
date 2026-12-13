# Clean The World

A complete cleaning-services website with real online booking, a private booking desk and a restrained festive-season layer. Everything runs on Node's standard library — no install step and no third-party dependencies.

**Public site:** five services, live quotes, date/time availability, booking confirmation, WhatsApp hand-off and calendar download.
**Booking desk:** key-protected dashboard for confirming, completing, cancelling, searching and exporting requests.

---

## Run it

Requires **Node.js 20 or newer**.

```bash
npm start
```

| URL | What it is |
| --- | --- |
| `http://localhost:4173` | Public site |
| `http://localhost:4173/admin` | Booking desk |
| `http://localhost:4173/api/health` | Health check |

The default admin key is `festive-admin`. **Set your own key before the site is reachable by anyone else:**

```bash
ADMIN_KEY='a-long-private-passphrase' npm start
```

For development with automatic restarts:

```bash
npm run dev
```

### Configuration

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `4173` | HTTP port |
| `HOST` | `0.0.0.0` | Bind address; use `127.0.0.1` behind a local reverse proxy |
| `ADMIN_KEY` | `festive-admin` | Shared key for the booking desk and admin API |
| `DATA_DIR` | `./data` | Directory holding `bookings.json`; useful for a mounted volume or tests |

Bookings are written atomically to `data/bookings.json`. Back that file up and keep it on persistent storage. Serverless platforms with an ephemeral filesystem are not suitable unless `DATA_DIR` points at a durable volume.

---

## What's included

- **Five bookable services** — house cleaning, post-construction cleaning, laundry, sofa & couch cleaning, and lawn care & fumigation.
- **Normal and deep house cleans** — normal cleaning from ₦15,000 and deep cleaning from ₦20,000, with both tiers scaled by the size of the space.
- **Three-step wizard** — service and extras → date/time and visit frequency → contact details. Live estimate on every step.
- **Server-side re-pricing** — the browser never decides the final price. The server validates every id and recalculates the quote with the shared pricing engine.
- **Availability** — five arrival windows per day, two bookings per slot. Sundays are closed. Bookings open from tomorrow through 60 days ahead, Africa/Lagos time.
- **Idempotent submissions** — each wizard attempt carries a `requestId`; retries return the original booking instead of creating a duplicate.
- **Booking reference** — e.g. `CTW-2A1CC`, with a WhatsApp hand-off link and an `.ics` calendar download.
- **Festive layer** — snowfall toggle, champagne-gold accents, a December 15% discount applied automatically to service dates in December, and a festive seal/ribbon. All motion respects `prefers-reduced-motion`.
- **Admin desk** — lock screen with optional “remember this device”, dashboard stats, search, status/period filters, booking detail dialog, status updates, CSV export and copy-summary.
- **Accessibility & privacy basics** — skip link, labelled controls, focus-visible styles, dialog semantics, self-hosted fonts/images, `no-store` API responses, strict CSP, `X-Frame-Options: DENY`, body-size limits and rate limiting.

---

## Project layout

```
index.html               Public page and inline icon sprite
admin.html               Booking desk shell and icon sprite
server.mjs               Static server + booking/admin API
package.json             start / dev / test scripts
robots.txt               Keeps the admin desk and API out of search
assets/
  css/styles.css         Public-site styles
  css/admin.css          Booking-desk styles
  js/services.js         Brand, services, prices, seasonal offer, quote + date helpers
  js/app.js              Public booking wizard and page interactions
  js/admin.js            Booking-desk authentication, filtering, updates and export
  js/boot.js             Early reveal/JS fail-safe
  img/                   Logo, hero, service and section images (WebP/JPEG)
  fonts/                 Self-hosted Sora and Plus Jakarta Sans (WOFF2)
data/bookings.json       Local booking store (git-ignored)
tests/                   Node test-runner suites for pricing and the API
```

### Customise the business

Edit **`assets/js/services.js`** — it is the single source of truth for both the browser and the server:

- `BUSINESS` — name, tagline, phone, WhatsApp number, email, address, opening hours, service areas and social links.
- `SERVICES` — names, blurbs, base prices, optional clean-type variants, size multipliers, add-ons and whether a service supports recurring visits.
- `ADDONS` — extras and which services they belong to.
- `FREQUENCIES` — recurring options and their discounts.
- `SEASONAL` — offer dates, discount, code, copy and ribbon. Set `enabled: false` to switch the offer and seasonal pricing off.
- `SLOT_TIMES`, `SLOT_CAPACITY`, `BOOKING_WINDOW_DAYS` — diary behaviour.

> **Brand details are live.** WhatsApp and phone: `+234 915 406 4903`; email: `cleantheworld426@gmail.com`; Instagram: `@cleantheworld0`; TikTok: `@cleantheworld5`. The address is shown as `Lagos, Nigeria` — add a full street address in `BUSINESS.address` if you want one published. House cleaning starts at ₦15,000 for a normal clean and ₦20,000 for a deep clean; the size multiplier applies to both.

Copy, imagery and section content live in `index.html`; visual tokens (navy, ice blue, gold, radii, shadows) live at the top of `assets/css/styles.css` and `assets/css/admin.css`. The logo assets are `assets/img/logo-emblem.jpg`, `logo-clean-the-world.webp` and `favicon.png`.

---

## API

All responses are JSON and sent with `Cache-Control: no-store`.

### `GET /api/health`

```json
{ "ok": true, "business": "Clean The World", "today": "2026-12-12", "seasonal": true }
```

### `GET /api/availability?date=YYYY-MM-DD`

Returns `closed`, `capacity` and the slot list with `time`, `label`, `remaining` and `available`.

### `POST /api/bookings`

```json
{
  "serviceId": "house",
  "variantId": "normal",
  "sizeId": "bed-2-3",
  "frequencyId": "weekly",
  "addonIds": ["oven"],
  "date": "2026-12-14",
  "time": "10:00",
  "name": "Ada Okafor",
  "phone": "+234 803 555 0142",
  "email": "ada@example.com",
  "address": "14 Admiralty Way, Lekki Phase 1, Lagos",
  "notes": "Please pay extra attention to the kitchen windows.",
  "consent": true,
  "requestId": "client-generated-uuid"
}
```

- `201` — booking created; response includes the public booking (no email/address/notes).
- `200` — the same `requestId` already exists; the original booking is returned.
- `409` — the slot filled up between selection and submission.
- `422` — validation failed; `errors` lists every problem.
- `429` — per-IP rate limit (8 booking attempts per 10 minutes).

The server recalculates the quote from `assets/js/services.js`, including recurring and December discounts, and stores the priced snapshot with the booking.

### Admin

The key can be passed as a query parameter or used by the dashboard, which stores it in session storage (or local storage when “remember” is checked).

```http
GET /api/admin/bookings?key=YOUR_KEY
GET /api/admin/bookings?key=…                → bookings + { total, pending, upcoming, estimatedValue }
PATCH /api/admin/bookings/CTW-2A1CC?key=…    → { "status": "confirmed" }
```

Valid statuses: `pending`, `confirmed`, `completed`, `cancelled`. Admin responses include the guest's email, address, notes, consent flag, source and `updatedAt`.

> The dashboard sends the key in the query string because it uses a simple same-origin fetch. Query strings can appear in reverse-proxy logs, so put the admin desk behind HTTPS and restrict `/admin` and `/api/admin/*` at the proxy if the site is public.

---

## Tests

```bash
npm test
```

The suites use Node's built-in test runner:

- `tests/quote.test.mjs` — pricing math, discount order, seasonal bounds, fallbacks, date helpers and formatting.
- `tests/api.test.mjs` — starts a real server on a free port with a temporary `DATA_DIR`, then verifies health, availability, validation, creation, idempotency, slot capacity, Sunday closure, admin authentication, guest-detail exposure, status persistence, stats, CSP, robots and that `data/bookings.json` is not publicly served.

No test writes to the live `data/bookings.json`.

---

## Deployment notes

1. Run behind a TLS-terminating reverse proxy (Caddy, nginx, a managed load balancer).
2. Set a strong `ADMIN_KEY`; never ship the default.
3. Point `DATA_DIR` at a persistent disk and back up `bookings.json` regularly. Writes are atomic within the directory but there is no database or multi-instance locking.
4. Keep Node 20+ and start with `npm start` (or a process manager such as systemd).
5. The server serves only known extensions, blocks `/data/` and `tmp-candidates/`, and applies security headers itself. If the proxy adds its own headers, keep the CSP and frame protections intact.
6. Analytics, payment or CRM integrations are intentionally absent — add them deliberately, and keep booking confirmation server-side.
