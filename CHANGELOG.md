# SuryaVayu upgrade changelog

## 2026-09-23

The shared frontend runtime now uses a 12-second request timeout, handles non-JSON responses and HTTP errors consistently, survives session-loading failures, generates path-safe links, provides a resilient logout flow, creates a Bootstrap toast when a page has no toast markup, surfaces unhandled promise failures, and supports native validation hooks.

The Express server now limits JSON and form payloads to 1 MB, hides the framework fingerprint, adds baseline security headers, exposes `GET /api/health`, returns structured JSON for unknown API routes, and centralizes unexpected error responses.

The visual system now has stronger focus states, mobile-first admin grids, touch-friendly controls, consistent form styling, skeleton and empty-state utilities, reduced-motion support, responsive hero behavior, and a keyboard skip link on the landing page. The project now includes `npm run check` and `npm test` verification scripts plus updated README guidance.

The app remains intentionally compatible with the original stack: HTML5, CSS3, Bootstrap 5, vanilla JavaScript, Express.js, MySQL, sessions, Chart.js, and Bootstrap Icons.

## 2026-09-23 — Customer journey and visual upgrade

- First-time customer OTP login now returns `isNewUser` and routes to the public home page with a welcome message instead of sending the customer directly to the dashboard.
- Existing boss and employee accounts can use their registered phone number and administrator-issued password through `/api/auth/password-login`; OTP login remains available for demo and recovery flows.
- Added a transparent solar plans section with real solar photography, indicative 1 kW, 3 kW, and 5 kW starting prices, subsidy notes, and booking CTAs.
- Extended `style.css` with a premium forest-green, solar-gold, and warm-sand visual system, responsive pricing cards, staff login panel styling, image hover treatments, and mobile polish.

## 1.1.0-commercial.1 - 2026-10-15

Commercial security development pass preserving the existing project. Fixed demo authentication bypasses, persisted/revalidated sessions, introduced CSRF/origin/rate limits, hardened assignments and transaction boundaries, isolated IoT access, hashed device keys, removed fabricated hardware history, added encrypted document APIs and advisory company/license metadata. Added explicit migrations, deployment/backup preparation, meaningful regression tests and commercial/support documentation. Detailed evidence and limitations are in docs/02-CHANGES-AND-SECURITY.md and docs/09-TEST-RESULTS-AND-LIMITATIONS.md. No production readiness certification or live deployment is claimed.
