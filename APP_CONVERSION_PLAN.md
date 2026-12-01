# Plan: turn the client dashboard into an app

## Where things stand

| Piece | Today |
|---|---|
| JD-Style dashboard (this repo) | Plain HTML/CSS/JS. `js/store.js` keeps everything in `localStorage` (clients, invoices, subscriptions, settings, pricing catalog). No server, no login, simulated or PayPal-sandbox payments. |
| Pages | `dashboard.html` (Overview, Invoices, Subscriptions, Clients, Pricing, Settings), `portal.html` (client view), `invoice.html` (pay page), `quiz.html` (lead intake and estimate), `index.html` and `terms.html` (public site). |
| The Service Place repo | Node 22 + Express + SQLite, staff login with two-step sign-in, rate limits, email alerts. `dashboard/admin.js` is a bookings dashboard. |
| Javanie's Studio repo | Static marketing site only. Nothing to convert. |

Main gap: the data lives in one browser. An app needs shared data, real sign-in and server-side payments.

## Recommended route: PWA first, then store apps

1. **Phase 1 – Installable web app (PWA).** Add a manifest, icons and a service worker. Works on phone and desktop, no app store, fastest win.
2. **Phase 2 – Real backend.** Move data off `localStorage`.
3. **Phase 3 – Native wrapper (Capacitor).** Only if you need App Store or Play Store listing, push notifications on iOS, or camera and file features. It wraps the same web code.

Skipped: a full React Native or Flutter rewrite. About 5,000 lines of working JS would be thrown away for little gain at this size.

## Phase 1 – PWA (about 1–2 days)

- `manifest.webmanifest` (name, icons 192/512 plus maskable, `display: standalone`, `start_url: dashboard.html`, gold accent as theme colour).
- `sw.js`: cache the shell (HTML, CSS, JS, fonts) so it opens offline. Never cache payment or API calls.
- Self-host the Google Fonts so offline works.
- Mobile pass on `dashboard.css`: the sidebar already becomes a top bar on phones. Move it to a bottom tab bar, enlarge tap targets, add safe-area padding.
- Separate entry points: `dashboard.html` (staff) and `portal.html` (clients) get their own manifests, so they install as two apps.
- Export/import button for the current `localStorage` data, so nothing is lost when Phase 2 starts.

## Phase 2 – Backend (about 1–2 weeks)

Reuse what The Service Place already built rather than starting fresh:

- **Stack:** Node + Express + SQLite, copying `server/auth.js`, `twostep.js`, `db.js`, rate limiting and helmet. Move to Postgres only if you outgrow one server.
- **API:** replace each `Store.*` function with an endpoint. `store.js` already has a clean surface (`addClient`, `createInvoice`, `createSubscription`, `runSubscriptions`, `findInvoice`, `totals`, …), so the dashboard code changes little if you keep a `Store`-shaped client wrapper that calls `fetch`.
- **Tables:** `settings`, `clients`, `invoices` (plus `events`), `subscriptions`, `users`, `sessions`.
- **Auth:** staff sign in with password plus two-step. Clients get a magic-link or client-ID plus emailed code for the portal (today the `JD-XXXXXX` ID is the only secret, which is too weak once real data is behind it).
- **Payments:** card and PayPal confirmed server-side via webhooks. Never trust the browser's "paid" flag. Keep bank transfer and Lynk as "client marks sent, staff confirms".
- **Jobs:** `runSubscriptions` (recurring billing) moves to a scheduled server job. Add email for invoice sent, reminder and receipt (`notify.js` and `email-template.js` are reusable).
- **Security:** bank details in Settings move to server-side storage, shown to clients only on their own invoices.

## Phase 3 – Native wrapper (about 2–3 days plus store review)

- Capacitor project pointing at the built web app, with the API base URL from config.
- Push notifications (new lead from the quiz, invoice paid), biometric unlock, share/save invoice PDF.
- Apple needs a developer account (US$99/yr), Google Play a one-time US$25. Apple rejects thin web wrappers, so the push and biometric features matter.

## Making it "multi-purpose"

The same dashboard is meant to serve more than one business. Do this in Phase 2, not later:

- Add a `tenant_id` to every table and put business name, logo, accent colour, currency, terms and catalog under per-tenant settings (they are already in `DEFAULT_SETTINGS`).
- Make the work type configurable. Today the catalog is website-building. The Service Place needs bookings and a calendar, which is a different module. Treat modules as switches: invoicing, subscriptions, clients, bookings.
- One codebase, one deploy, branding by tenant. Avoid forking per client.

## Suggested order and milestones

1. PWA shell and mobile layout, demo-installable on your phone.
2. Backend with login and clients and invoices only.
3. Move subscriptions, pricing and settings, then data import.
4. Real payments plus webhooks, email.
5. Client portal login.
6. Tenant support, bookings module merged from The Service Place.
7. Capacitor build and store submission.

## Decisions I need from you

1. Is the app for **just you** (staff only), or will **clients** install it too?
2. Hosting budget: free tier (Render/Fly/Railway) or a small VPS?
3. App store listing needed, or is "install from the website" enough?
4. Should The Service Place and JD-Style become **one shared platform**, or stay as two separate apps?

## Risks

- `localStorage` data is unprotected and lost if the browser is cleared, so build the export first.
- Payment code must not go live before server-side verification exists.
- `js/quiz.js` (1,900 lines) and `js/dashboard.js` (1,300 lines) are large single files. Split them as you move calls to the API, or the migration gets painful.
