# Supabase conversion candidate

Start with [SUPABASE_SETUP.md](SUPABASE_SETUP.md). Read [SUPABASE_STATUS.md](SUPABASE_STATUS.md) for executed tests and release blockers. This candidate is not approved for commercial release. The MySQL documentation below is retained for the original backend and rollback.

---

# SuryaVayu — Consolidated single-company pilot candidate

Version1.3.1-pilot.1. Read the [follow-up release review](docs/phase3-hardening/RELEASE-REVIEW.md) and [upgrade/backup/rollback guide](docs/phase3-hardening/UPGRADE-AND-RECOVERY.md) first. Phase3 documents below describe the preserved earlier release. Start with [Phase3 setup](docs/phase3/SETUP-DEPLOYMENT-ROLLBACK.md), [repair checklist](docs/phase3/REPAIR-CHECKLIST.md), [coverage limits](docs/phase3/COVERAGE-GAPS.md), and [domain assumptions](docs/phase3/DOMAIN-SOURCES.md). Earlier Phase2 reports are retained as history.

This release combines the repaired security base with scoped Customer360, properties, CRM, booking review and field reporting. It is not an approved public release. Real delivery credentials, chosen-host recovery and the release-gate review are required before customer use. No government, lender, payment, physical telemetry or wind-engineering integration is certified. Each company requires separate application, database, storage and secrets.

Use Node22/24 and MySQL8.4. `npm ci --ignore-scripts`, configure private `.env` from `.env.example`, run `npm run db:migrate`, bootstrap your own administrator, then `npm start`. Never use original uploaded secrets or embedded database backups.

`npm test` runs static/unit/DOM regressions. HTTP/database audit scripts require guarded disposable test databases; read the setup guide before executing. Do not point tests at customer data.

## Demo / test data (December 2026)

- Demo data is optional and local-only. The server never seeds demo rows on start, and the live hosted app starts with an empty database. `npm run demo:seed` refuses to run when `HOSTED_DEMO_MODE=true` or `RENDER=true`.
- Load realistic demo data in every main area (MySQL and Postgres): `npm run demo:seed`.
- Remove only the demo rows, keeping your boss account and all real data: `npm run demo:clear`.
- Demo users use phone numbers starting with `90000` and emails ending in `@demo.suryavayu.in`. Demo staff password is `DemoStaff-2026!`. Demo IoT device `DEMO-SOLAR-001` is in Demo mode only and writes no IoT rows to `solar_readings`. The seed is safe to run again; it refreshes its own demo rows first.

## Final live changes (December 2026)

- **Boss and starter accounts:** the Render blueprint creates the boss account (`9484855042`) and starter staff/customer accounts from host environment passwords on first start. Passwords are never stored in this repo. Staff roles cover site engineer, accountant, operations, sales, subsidy, technician and manager.
- **Admin staff controls:** **Field Engineers** has Rename, Set Password, Deactivate and Remove. Removed staff lose login access; past work entries stay visible. Self-registered staff still need boss approval.
- **Customer accounts:** customer sign up asks only name, mobile, email and a password, then verifies the email with an OTP. Customers can sign in later with mobile **or** email plus password, and can reset the password by email OTP.
- **Brevo email OTP:** set `EMAIL_PROVIDER=brevo`, `BREVO_API_KEY` and `NOTIFICATION_FROM_EMAIL` to send OTP to any address. Free Brevo sends 300 emails/day and needs only a verified Gmail sender, no domain. Resend still works with `EMAIL_PROVIDER=resend`. See `deploy/HOSTING-FREE.md` for beginner steps.
- **Employee work entries:** **My Work Entries** lets staff save site visits, work notes, bookings, customers, payments and petrol entries. Rows are stored in `employee_work_entries` under the employee's own account and shown to the boss per employee. Migration `009` (MySQL) / `20261228000002_accounts_work_entries.sql` (Postgres) adds the tables.
- **No live demo data:** no demo seed runs on the server, and no demo rows are inserted on first start. A device shows Connected only while fresh real readings arrive.

## Fix Pass 1 (December 2026)

- **Staff approval flow:** staff request access on `public/pages/login.html`. The request is stored in `staff_access_requests` and creates no `users` row until a boss approves it in **Command Center → Employees → Staff Access Requests** and chooses role and designation. Apply the migration before starting the app: MySQL `database/migrations/006_staff_approval.sql`; Postgres `supabase/migrations/20261217000000_staff_approval.sql`.
- **Password rule:** every password path now requires at least 12 characters and at most 72 bytes.
- **Safe staff directory:** `GET /api/employees/directory` returns names and work roles only for staff. The full employee, salary and payroll list stays boss-only.
- **Booking actions:** the admin and operations tables show only valid actions per status. The server rejects `assigned → approved` and other invalid moves with HTTP 409.
- **Other fixes:** Field Ops summary SQL works on MySQL and Postgres; staff are redirected away from the customer dashboard; booking confirmation uses a real bullet; login page is redesigned without demo credentials.
- **Security:** this release removes the demo admin hint from the login page. Rotate all old database, session and provider keys, and remove old credentials files from any shared location. Never commit `.env` or secrets.
- **Tests:** `npm run check`, `npm test`, and `node scripts/test-postgres.cjs` cover the fixes. New tests are `tests/fix-pass1.test.js` and `tests/fix-pass1-http.test.js`.

## Customer email OTP login (December 2026)

- **Login:** on `public/pages/login.html`, customers choose **Mobile** or **Email**. Email login sends a 6-digit code, valid for 5 minutes. A new email address creates a customer account on first login. Staff still sign in with their password. Phone OTP is unchanged.
- **Database migration:** apply before starting the app. MySQL: `database/migrations/008_email_otp_login.sql`; Postgres: `supabase/migrations/20261219000000_email_otp_login.sql`. It makes `users.email` unique and nullable-safe, lets `phone` be empty for email-only customers, and widens the `otp_challenges` key to hold an email.
- **Free email setup (Brevo, recommended so OTP reaches any address):** create a free Brevo account, verify your Gmail as a sender, create an API key, and set `EMAIL_PROVIDER=brevo`, `BREVO_API_KEY=...` and `NOTIFICATION_FROM_EMAIL=yourverified@gmail.com`. Email OTP sends even when `NOTIFICATION_MODE=disabled`. `NOTIFICATION_MODE=live` is still needed for other email/SMS notices and phone OTP.
- **Resend option:** set `EMAIL_PROVIDER=resend`, `RESEND_API_KEY=re_...` and `NOTIFICATION_FROM_EMAIL=onboarding@resend.dev`. Without your own verified domain, Resend sends only to the email address of the Resend account owner. Use Brevo to reach any customer email without a domain.
- **Development test code:** with `NODE_ENV=development` and `ALLOW_DEV_OTP=true`, and no Resend keys set, both phone and email OTP use code `123456`. This is disabled outside development.
- **Tests:** static/UI checks are in `tests/email-otp.test.js` (included in `npm test`); HTTP send/verify checks are in `tests/integration.test.js` (run with `node scripts/test-postgres.cjs`).

## Free online hosting (December 2026)

- Freebuff Sites can only host static pages and Workers. It cannot run this Node.js + Express app. Use the free Node host steps in [deploy/HOSTING-FREE.md](deploy/HOSTING-FREE.md): a Render free web service and a separate free Neon Postgres database.
- The Render blueprint is in `render.yaml`. It uses the public source repo at `https://suryavayu-energy-download-cb7ej0.freebuff.site/repo.git`, so no GitHub upload is needed. `RENDER_EXTERNAL_URL` supplies the public HTTPS address; `APP_BASE_URL` is optional there. The blueprint runs migrations `001` to `009`, creates the boss and starter staff/customer accounts from Render Environment passwords, uses Brevo for email OTP, and sets no demo rows.
- `HOSTED_DEMO_MODE=true` keeps the HTTPS, session and document rules, but allows `NOTIFICATION_MODE=disabled` so the free site needs no paid SMS keys. Staff and boss sign in with mobile number and password. Customer email OTP works when `EMAIL_PROVIDER=brevo` with `BREVO_API_KEY` (or `EMAIL_PROVIDER=resend` with `RESEND_API_KEY`) and `NOTIFICATION_FROM_EMAIL` are set. Phone OTP and other SMS notices need Twilio and `NOTIFICATION_MODE=live`.
- `RUN_MIGRATIONS_ON_START=true` applies all SQL migrations (001 to 009) on a fresh hosted database. `BOOTSTRAP_ADMIN_*`, `BOOTSTRAP_ACCOUNTS=true` and `BOOTSTRAP_STAFF_PASSWORD` / `BOOTSTRAP_CUSTOMER_PASSWORD` create the first boss and starter accounts once. Set these in the host env settings only, never in a file.
- Do not run these migrations on the Solar CRM database. Use a separate free database; the app keeps its tables in the `suryavayu` schema.
- The ESP32 sketch points to `https://YOUR-SERVICE.onrender.com/api/iot/readings` when the app is live. Use only the server address field; keep the device token from the IoT Solar Monitor page private.

## IoT Solar Monitoring (December 2026)

This pass builds on the existing `routes/iot.js`, `services/iotEngine.js`, `iot_devices` and `iot_telemetry_logs`. It adds real low-voltage DC solar readings from an ESP32 DevKit V1 + INA219 sensor.

- **Database migration:** apply before starting the app. MySQL: `database/migrations/007_iot_solar_monitoring.sql`; Postgres: `supabase/migrations/20261217000001_iot_solar_monitoring.sql`. The migration adds `device_name` and `connection_status` to the existing `iot_devices` table, and adds IoT columns (`device_id`, `voltage`, `current`, `power`, `energy_wh`, `reading_timestamp`) to the existing `solar_readings` table. Manual daily readings stay unchanged; IoT rows use `source='iot'` and keep `solar_system_id`/`reading_date` empty. A unique index on `(device_id, reading_timestamp)` blocks duplicate readings on MySQL and Postgres.
- **Register a device (boss):** open **Admin → IoT Solar Monitor** or **IoT Solar Monitor** from the customer dashboard. Boss clicks **Register device**. The token is shown once and only a SHA-256 hash is stored. Device lists never return the token or hash.
- **Ingest endpoint:** `POST /api/iot/readings` accepts JSON with `device_id`, `voltage` (V), `current` (mA), `power` (mW = V x mA), `energy_wh` and ISO `timestamp`. Send the device token in `X-Device-Key` (also `X-Device-Token` or `Authorization: Bearer`). Bad tokens, missing fields, out-of-range values, mismatched power, future timestamps, duplicates (HTTP 409) and older-than-latest timestamps are refused. The existing legacy ESP payload (`energy_today` shape) still works.
- **Read endpoints:** `GET /api/iot/solar/devices`, `GET /api/iot/solar/live/:deviceId`, `GET /api/iot/solar/status/:deviceId`, `GET /api/iot/solar/history/:deviceId?range=today|7d|30d|all`. They follow the existing access model: boss sees all, customers see their own devices, employees see devices of assigned customers. The old `/api/iot/devices`, `/api/iot/live`, `/api/iot/history` and `/api/iot/stream` endpoints keep working.
- **Energy maths:** server integrates energy in Wh between successive readings with the trapezoid rule. Duplicate/stale timestamps add nothing, and gaps longer than `IOT_MAX_ENERGY_GAP_SECONDS` (default 60 s) are not counted as energy because power during the gap is unknown.
- **States:** **Connected** when the latest real reading is within `IOT_OFFLINE_TIMEOUT_SECONDS` (default 60 s), **Disconnected** otherwise (last saved reading stays visible, never marked live), and **Demo mode** for simulation devices. Demo values are labelled and never written to `solar_readings`.
- **Firmware:** `firmware/esp32_ina219_solar/esp32_ina219_solar.ino` and the simple wiring/setup guide in `firmware/README.md`. Low-voltage DC only. The sketch has placeholder Wi-Fi and token values; never commit real secrets.
- **Tests:** `tests/iot-solar.test.js` (included in `npm test`) and `tests/iot-solar-http.test.js` (included in `node scripts/test-postgres.cjs`).
