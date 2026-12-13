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
| `PORT` | `4173` | Local HTTP port |
| `HOST` | `0.0.0.0` | Local bind address; use `127.0.0.1` behind a local reverse proxy |
| `ADMIN_KEY` | `festive-admin` locally; required on Vercel | Shared key for the booking desk and admin API |
| `DATA_DIR` | `./data` | Local directory holding `bookings.json`; useful for a mounted volume or tests |
| `KV_REST_API_URL` + `KV_REST_API_TOKEN` | — | Upstash Redis REST credentials on Vercel |
| `UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN` | — | Alternative Upstash variable names |
| `BOOKINGS_KV_KEY` | `clean-the-world:bookings` | Redis key that holds the booking store |

On Vercel the admin key has no working default: set `ADMIN_KEY` or the desk and admin API stay disabled. Rate limits are held in memory per function instance, so they are best-effort on serverless.

### Booking storage

| Environment | Storage |
| --- | --- |
| Local / self-hosted | Atomic writes to `data/bookings.json`; back that file up and keep it on persistent storage |
| Vercel with Upstash | Upstash Redis over its REST API |
| Vercel without Upstash | Booking endpoints return `503` with a setup message instead of losing data |

The store is selected automatically from the environment. Upstash's Vercel Marketplace integration injects `KV_REST_API_URL` and `KV_REST_API_TOKEN`; the native `UPSTASH_REDIS_REST_*` names also work.

---

## Deploy on Vercel

The project is a static site plus five Node functions under `api/`, with no build step and no third-party packages.

1. Push this directory to a Git repository and import it into Vercel.
2. If the repository contains this project in a subfolder such as `Clean/`, set **Root Directory** to `Clean`.
3. Choose the **Other** framework preset, leave the build command empty, and keep the output directory at the project root.
4. Add **Upstash Redis** to the project from the Vercel Marketplace so bookings persist across deployments.
5. Add an `ADMIN_KEY` environment variable for the booking desk.
6. Deploy.

From this directory, the CLI equivalent is:

```bash
npx vercel --prod
```

`vercel.json` adds the `/admin` rewrite and the same security headers the local server sends. `data/` and `tests/` are excluded from deployments by `.vercelignore`. The API lives at `/api/health`, `/api/availability`, `/api/bookings`, `/api/admin/bookings` and `/api/admin/bookings/:reference`.

The booking diary is stored as one Redis value, guarded by a short-lived lock, which suits a single-desk cleaning business. It is not designed for thousands of simultaneous bookings.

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
server.mjs               Static server + booking/admin API router
lib/store.mjs            Booking storage: local JSON file or Upstash Redis
api/                     Vercel functions that reuse the API router
vercel.json              Vercel rewrites and security headers
.vercelignore            Keeps local data and tests out of deployments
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

> **Brand details are live.** WhatsApp and phone: `+234 915 406 4903`; email: `cleantheworld426@gmail.com`; Instagram: `@cleantheworld0`; TikTok: `@cleantheworld5`. The address is `Berlima Building, UNN, Enugu, Nigeria`, and the published service areas are centred on Nsukka and Enugu. House cleaning starts at ₦15,000 for a normal clean and ₦20,000 for a deep clean; the size multiplier applies to both.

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
  "address": "Berlima Building, UNN, Enugu, Nigeria",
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
