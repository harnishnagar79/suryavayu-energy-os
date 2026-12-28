# SuryaVayu — Supabase development setup

This is the existing SuryaVayu application adapted to PostgreSQL. It is a development migration candidate, not an approved commercial release. No XAMPP or phpMyAdmin is needed for this setup.

## 1. Extract into a NEW folder

Keep your original ZIP and current installation. Extract this ZIP to a new directory, for example `C:\SuryaVayu-Supabase`. Open PowerShell in its inner `SuryaVayu` folder (the folder containing `package.json`). Use supported Node.js 22 or 24.

```powershell
npm ci
npm run setup:supabase
notepad .env
```

The setup command creates private random session and encryption keys. It refuses to overwrite an existing `.env`. Do not regenerate encryption keys after storing documents. Keep a protected backup of `.env` and `storage/private`.

## 2. Set the database connection privately

Open https://supabase.com/dashboard/project/lovgvbwrwfaeboopijiw

Project: **SuryaVayu Development**, Mumbai, in **harnishnagar79's Org**. Its schema has already been installed. Do not select TC Development.

In this project's **Connect** dialog, choose **Session pooler** and copy its PostgreSQL URI into `DATABASE_URL=` in your local `.env`. Replace the password placeholder with this project's database password. If you do not know it, set/reset the database password in this project's Database settings first. The application cannot use a Supabase API key instead of the database password. Do not send the password or full connection URI in chat.

URL-encode special characters in the password. Preserve the host, port and username exactly as provided in Connect; do not guess them. Session pooling supports typical IPv4 Windows connections. Do not choose Transaction pooler for this setup.

Keep:

```dotenv
DB_DRIVER=postgres
DB_SSL=true
NOTIFICATION_MODE=disabled
ALLOW_SIMULATION=false
```

If certificate validation fails, download the database CA certificate from Supabase and set `DB_SSL_CA_FILE` to its absolute local path. Do not disable TLS certificate verification.

The dashboard's initial postgres connection is for development/bootstrap only. Before a client pilot, provision and verify a dedicated server runtime role with permissions only on `suryavayu`, plus matching backend-only RLS policies; keep migration credentials separately. Current tables deny non-owner roles unless explicitly authorized. Never grant schema access to `anon` or `authenticated` to fix a permission error.

## 3. Verify and start

```powershell
npm run db:migrate
npm start
```

On the project already created here, migration verifies checksums and should make no schema changes. On a fresh empty PostgreSQL database it creates the schema transactionally. Existing untracked application tables stop migration for review. `BACKUP_CONFIRMED=yes` is only appropriate AFTER a real backup and restore verification for an existing tracked database upgrade. It is not needed for an unchanged migration.

Open http://localhost:3000 and http://localhost:3000/api/health . A healthy API returns `ok: true`. A rendered homepage alone does not establish working login or database workflows.

If startup fails, share only the error code and any non-secret message. Never share `.env` or the connection URI.

## 4. Create your admin account locally

No demo admin/password is seeded. In a SECOND PowerShell window in the project folder:

```powershell
$adminName = Read-Host "Admin name"
$adminPhone = Read-Host "Indian mobile number (10 digits)"
$secretPassword = Read-Host "Admin password (12+ characters)" -AsSecureString
$plainPassword = [System.Net.NetworkCredential]::new("", $secretPassword).Password
@{name=$adminName; phone=$adminPhone; password=$plainPassword} | ConvertTo-Json -Compress | npm run admin:bootstrap
Remove-Variable plainPassword,secretPassword
```

Use that phone number and password for staff/admin login. Customer OTP login requires a separately configured and tested delivery provider. With `NOTIFICATION_MODE=disabled`, customer OTP delivery is unavailable by design. There is no fixed demo OTP or bypass. Supabase Auth does not automatically replace this application's authentication.

## Tests you can repeat

```powershell
npm test
npm run test:postgres
npm audit
```

The PostgreSQL test command starts real Express HTTP servers against isolated PostgreSQL WASM databases and synthetic accounts. It stubs SMS/email; it never uses your Supabase database. Its database connections are serialized, so simultaneous HTTP requests do NOT certify multi-connection PostgreSQL locking, network behavior or load capacity. Read `SUPABASE_STATUS.md` for exact results and limitations.

## Hosting and documents

Supabase now stores the database. It does not by itself host this Node/Express website. To run beyond your computer, choose a Node host with HTTPS, verified TLS access to Supabase and a persistent private disk for `DOCUMENT_STORAGE_PATH`. No public deployment was performed.

Encrypted document bytes still live in `storage/private`; only document metadata is in PostgreSQL. Supabase Storage has not been integrated. Do not deploy this version on ephemeral disk or claim uploads are backed up by a database-only backup. Preserve the document encryption key separately from encrypted bytes.

Production continues to require HTTPS, a persistent session secret, document encryption key and verified live OTP/email credentials. Restrict origins, set the correct trusted proxy count, confirm resource limits, and test role/record access from real browsers before admitting clients.

## PostgreSQL backups and recovery — NOT YET VERIFIED

`npm run backup:create` and `backup:restore-test` are preserved MySQL commands. They now refuse PostgreSQL rather than produce a misleading backup.

Use PostgreSQL 17-compatible `pg_dump`/`pg_restore` tools (same major version as the hosted server or an officially supported newer client). Store backups on encrypted, access-controlled storage. A raw custom-format pg_dump is NOT encrypted by the application's BACKUP_ENCRYPTION_KEY.

Example structure only; replace connection placeholders with the values in Connect. `--password` prompts privately rather than including a password in shell history:

```powershell
$env:PGSSLMODE = "verify-full"
$env:PGSSLROOTCERT = "C:\secure\supabase-ca.crt"
pg_dump --host=YOUR_SESSION_POOLER_HOST --port=5432 --username=YOUR_DATABASE_USERNAME --dbname=postgres --schema=suryavayu --format=custom --no-owner --file="C:\encrypted-backups\suryavayu.dump" --password
```

Validate the command exit code. Restore with `pg_restore --exit-on-error --single-transaction --no-owner --no-acl` into a SEPARATE, empty recovery database/project. Never restore over this development database or a customer database. Restore document bytes and their original key too. Verify row counts, ownership/access, migrations, login, booking history and document hashes/downloads using a separate test app. Native backup/restore was not executable in this environment and remains a release blocker. Retention, schedule, recovery time and remote off-site storage must be established before a pilot.

## Rollback

No original MySQL data was migrated or deleted. To return to your old setup, stop this Node process and start the untouched original project with its original MySQL `.env` and database. Keep the Supabase database for review; do not drop it. Do not point old MySQL code at PostgreSQL. New records entered into Supabase are not automatically copied back to MySQL; exporting/reconciling them requires a reviewed migration before rollback after real use.

Within this candidate, `DB_DRIVER=mysql` retains the prior driver, schema and migration files, but full MySQL integration tests were not rerun here. The untouched original ZIP is the rollback baseline.

## Sources checked on 29 October 2026

- https://supabase.com/docs/guides/database/connecting-to-postgres
- https://supabase.com/docs/guides/database/postgres/roles
- https://supabase.com/changelog.md

The project creation quote was $0/month at creation. This is not a guarantee that future usage, add-ons or commercial hosting are free.
