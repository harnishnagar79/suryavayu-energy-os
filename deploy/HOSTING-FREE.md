# Put SuryaVayu Energy OS online for free

Freebuff Sites can only serve static pages and small Worker scripts. It cannot run this Node.js + Express server, database sessions, file uploads or the IoT endpoints. This app needs a Node host. The free option below keeps the full server running.

## Recommended free setup: Render web service + Neon Postgres

Both are free and need no credit card. The Energy OS tables live in their own `suryavayu` schema in a NEW free Neon database. Do not point this app at the existing Solar CRM Supabase project or its tables.

The live app uses:

- **Boss:** mobile number + password.
- **Staff:** mobile number + password. Self-registered staff still wait for boss approval.
- **Customers:** sign up with name, mobile, email and a password; verify the email with a 6-digit OTP. After that they sign in with their mobile **or** email plus password, and can reset the password by email OTP.
- **Email OTP:** Brevo (free 300 emails/day) by default. Resend still works if you set `EMAIL_PROVIDER=resend`.
- **No demo data:** a fresh live database gets no demo bookings, customers, payments or IoT readings. Demo scripts are local-only.
- **Employee work log:** every staff account can save site visits, work notes, bookings, customers, payments and petrol entries. The boss sees all entries by employee.

### What you need

1. A free Neon account for the separate Postgres database.
2. A free Render account (sign up with GitHub or email).
3. A free Brevo account and your Gmail address as a verified sender.

### Step 1 - Make the online database (Neon)

1. Open https://console.neon.tech and sign up or log in.
2. Click **New Project**. Name it `suryavayu-energy`. Pick the region nearest to India (for example Singapore).
3. Open the new project and click **Connect** (or **Connection Details**). Turn **Connection pooling** OFF so you copy the **Direct connection** string, then copy the full `postgresql://...` value. This app uses a database session option that Neon's pooler rejects; the direct connection works with Render and Neon Free.
4. Keep it private. You will paste it into Render as `DATABASE_URL` in Step 3. Never put it in a file or chat.

### Step 2 - Open the free Render blueprint

The source code and `render.yaml` are already public at the download site, so you do not need to upload code to GitHub.

1. Open https://render.com/deploy?repo=https://suryavayu-energy-download-cb7ej0.freebuff.site/repo.git and sign in to Render.
2. If the page does not open a blueprint, go to https://dashboard.render.com, click **New +**, choose **Blueprint**, choose **Public Git Repository**, paste `https://suryavayu-energy-download-cb7ej0.freebuff.site/repo.git`, and click **Connect**.
3. Keep the service name `suryavayu-energy-os`, plan **Free**, and click **Apply** or **Deploy**.

### Step 3 - Fill the blueprint values

Render asks for values that are not stored in the public source. Use the 12+ character passwords you chose (the boss, staff and customer starter passwords are given to you privately in chat, not in this repo).

| Key | Value |
| --- | --- |
| `DATABASE_URL` | your Neon **Direct connection** string from Step 1 |
| `BOOTSTRAP_ADMIN_PASSWORD` | the boss password (12+ characters) |
| `BOOTSTRAP_STAFF_PASSWORD` | the shared starter staff password (12+ characters) |
| `BOOTSTRAP_CUSTOMER_PASSWORD` | the shared starter customer password (12+ characters) |
| `NOTIFICATION_FROM_EMAIL` | your verified Gmail sender address (for example `yourname@gmail.com`) |
| `BREVO_API_KEY` | your Brevo API key from Step 4 |

The blueprint already sets: `BOOTSTRAP_ADMIN_PHONE=9484855042`, `BOOTSTRAP_ADMIN_NAME=Harnish`, `BOOTSTRAP_ACCOUNTS=true`, Node 24.22.1, `NODE_ENV=production`, `HOSTED_DEMO_MODE=true`, `DB_DRIVER=postgres`, `RUN_MIGRATIONS_ON_START=true`, `NOTIFICATION_MODE=disabled`, `EMAIL_PROVIDER=brevo`, `ALLOW_SIMULATION=false`, the IoT timeouts, and `TRUST_PROXY_HOPS=1`. It generates `SESSION_SECRET` and `DOCUMENT_ENCRYPTION_KEY` for you. The app gets its public HTTPS address from Render's `RENDER_EXTERNAL_URL`.

On the first good start, the server applies Postgres migrations `001` to `009`, creates the boss account, and creates these starter accounts once (existing rows are skipped):

**Starter staff** (all use `BOOTSTRAP_STAFF_PASSWORD`):

| Name | Mobile | Designation |
| --- | --- | --- |
| Site Engineer | 8800000001 | Site Engineer |
| Accountant | 8800000002 | Accountant |
| Operations Manager | 8800000003 | Operations |
| Sales Executive | 8800000004 | Sales |
| Subsidy Officer | 8800000005 | Subsidy |
| Service Technician | 8800000006 | Technician |
| Manager | 8800000007 | Manager |

**Starter customer accounts** (all use `BOOTSTRAP_CUSTOMER_PASSWORD`):

| Name | Mobile | Email |
| --- | --- | --- |
| Ramesh Patel | 8800000101 | ramesh.patel@example.com |
| Priya Shah | 8800000102 | priya.shah@example.com |
| Amit Desai | 8800000103 | amit.desai@example.com |

The starter customer emails are reserved placeholder inboxes. They work for password sign-in by mobile or email, but a real inbox (or a newly signed-up customer) is needed to receive a forgot-password OTP.

After the first good start, remove `BOOTSTRAP_ADMIN_PASSWORD`, `BOOTSTRAP_STAFF_PASSWORD` and `BOOTSTRAP_CUSTOMER_PASSWORD` from the Render Environment page and choose **Save and deploy**. Existing accounts keep their passwords. To add accounts later, log in as boss and use **Field Engineers**.

### Step 4 - Make a free Brevo account and verify your Gmail sender

Brevo free sends 300 emails a day and can send to any customer email without owning a domain.

1. Open https://www.brevo.com and click **Sign up free**. Use your Gmail address and verify the Brevo signup email.
2. In Brevo, open **Senders, Domains & Dedicated IPs** (or **Senders & IPs**), then click **Senders** and **Add a sender**.
3. Enter your name and your full Gmail address. Keep the sender type as a normal person/company sender. Save.
4. Brevo sends a verification email to that Gmail inbox. Open the email and click the verification link/code. The sender must show **Verified** before OTP emails will deliver.
5. In Brevo, click your account name at the top right, open **SMTP & API** (or **API Keys**), click **Generate a new API key**, name it `SuryaVayu Render`, and copy the key. Brevo shows it only once.
6. In Render, open the service, then **Environment**. Set:
   - `EMAIL_PROVIDER` = `brevo`
   - `NOTIFICATION_FROM_EMAIL` = your verified Gmail address
   - `BREVO_API_KEY` = the key you copied
7. Choose **Save and deploy**. Email OTP now reaches any customer address. Check `deploy/HOSTING-FREE.md` or the login page if a code does not arrive: the sender must be verified and the key must be copied without extra spaces.

**Using Resend instead:** set `EMAIL_PROVIDER=resend`, `RESEND_API_KEY=re_...`, and `NOTIFICATION_FROM_EMAIL`. On the Resend free plan without a verified domain, `onboarding@resend.dev` only sends to the Resend account owner's email, so a friend's email fails. Brevo avoids that limit.

### Step 5 - Check the live site

1. Open `https://suryavayu-energy-os.onrender.com/api/health`. It must show `{"ok":true,...}`. If the service has a different URL, use that URL from the Render page.
2. Open `https://suryavayu-energy-os.onrender.com/pages/login.html`.
3. Sign in as boss with mobile `9484855042` and your boss password.
4. Open **Field Engineers** and check the seven staff accounts. Use **Rename**, **Set Password**, **Deactivate** or **Remove** as needed.
5. Sign in as a staff member with the mobile number and staff password. Open **My Work Entries**, add a site visit, work note, booking, customer, payment or petrol entry, then sign out and in again. Sign in as boss to see the same entries.
6. Open a private/incognito window and create a new customer account on the login page. Use a real email inbox that can receive the Brevo code. Verify the code, then sign out and sign in again with either the mobile number or the email plus the chosen password. Test **Forgot password** with that email.
7. Open **Admin -> IoT Solar Monitor**. Click **Register device**. Copy the device token shown once. The device stays **Disconnected** until fresh real readings arrive.
8. In the ESP32 sketch, set the server address field to `https://YOUR-SERVICE.onrender.com/api/iot/readings` using your real Render service name. Keep the device token private.

## Limits to know

- Render free web services sleep after 15 minutes with no visitors. The first page load then takes about 1 minute. The free plan has 512 MB RAM and a temporary disk.
- Neon free has 1 GB storage, 100 compute hours per project each month, and scales to zero after 5 idle minutes. It does not expire after 30 days and needs no card.
- Uploaded private documents in `storage/private` are lost when Render restarts (the database rows stay). Keep `DOCUMENT_ENCRYPTION_KEY` safe.
- Free Render Postgres expires after 30 days. This is why the guide uses Neon, whose free database does not expire.
- Customer phone OTP needs Twilio and `NOTIFICATION_MODE=live` plus Twilio keys. In hosted mode staff and boss use mobile number and password; customer email OTP uses Brevo or Resend.
- Demo data scripts (`npm run demo:seed`) are local-only and refuse to run when `HOSTED_DEMO_MODE=true` or `RENDER=true`. A fresh live database has no demo rows.
- Freebuff Sites hosts only the zip download page and the public source repo. It does not run the app.
- Keep this app in its own Neon database with the `suryavayu` schema. Never run these migrations on the Solar CRM database.
