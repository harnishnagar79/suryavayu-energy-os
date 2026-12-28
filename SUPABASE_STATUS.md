# SuryaVayu PostgreSQL conversion — 29 October 2026

## Decision

**FAIL for commercial release; development candidate delivered.** Database schema installation succeeded, and the executed local regression tests passed. The actual Node-to-Supabase TLS/pooler connection, production runtime privileges, native concurrency, hosted workflows, backup restoration and browser/mobile checks are not yet verified. This verdict does not mean the schema installation failed.

## Preserved source

Original ZIP: `SuryaVayu_1.3.1_Pilot_QA1(1).zip`.
SHA-256: `d7371cb56f287e1b8f5582d8b6beba5505792614b32905503105478ac55845c2`.
Preserved baseline commit: `223b3ce`. Working branch: `migration/supabase-development`.
The original archive was never edited. No production or TC project was modified. No legacy customer data was imported. The existing frontend, business workflows and authorization model are retained.

## Implemented

1. PostgreSQL driver alongside the retained MySQL driver; bound parameters, transaction lifecycle, queue limits, TLS certificate validation and India business timezone.
2. Explicit dialect-specific upserts, intervals, telemetry grouping, numeric flags, summary aggregates and alias preservation. SQL data remains parameterized.
3. PostgreSQL session store preserving existing secure cookies, session rotation, identity refresh, CSRF and rate limiting.
4. Fresh PostgreSQL migration: 38 business/support tables plus migration ledger, foreign keys, uniqueness constraints, enums expressed as checks, indexes and timestamp-update triggers. Schema-only future modules remain schema-only; table existence is not feature completion.
5. Private `suryavayu` schema. All 39 tables have RLS enabled. `anon` and `authenticated` cannot use the schema. There are intentionally no browser policies. Application authorization remains in Express; a restricted runtime database role must be provisioned before a pilot.
6. Transactional migrations with advisory locking and checksum validation; matching migration ledger on Supabase.
7. Separate environment template and non-overwriting setup command generating random keys locally.
8. MySQL backup commands explicitly reject PostgreSQL; documented native PostgreSQL recovery path, still unverified.
9. Updated the vulnerable transitive qs package using npm's compatible dependency resolution. Final npm audit returned zero reported vulnerabilities; this is not a comprehensive security guarantee.

## Executed evidence

| Scope | Actual result | Evidence |
|---|---|---|
| Existing unit/DOM/security/domain tests | 65 PASS, 0 FAIL | `evidence/supabase/unit-final.txt` |
| PostgreSQL adapter/migration safety tests PG-01 through PG-04 | 4 PASS | `evidence/supabase/postgres-final.txt` |
| Existing HTTP integration suite on PostgreSQL WASM | 20 PASS, 0 FAIL, 1 SKIPPED (MySQL backup) | same log |
| Subsidy, Customer 360/CRM and field workflow suites | 3 PASS, 0 FAIL | same log |
| npm dependency advisory scan | 0 reported vulnerabilities | `evidence/supabase/npm-audit-final.json` |
| Hosted Supabase migration | Applied successfully on PostgreSQL 17.11 | `evidence/supabase/hosted-checks.md` |
| Hosted SQL invariants | Unique phone, role check, customer FK, genuine zero, RLS and browser schema restrictions checked; transaction rolled back; 0 users left | same report |
| Supabase security advisor | 39 INFO findings: RLS enabled with no policies; intentional private-schema denial | same report |

Total local test cases executed in the final run: **92 PASS, 0 FAIL, 1 SKIPPED**. These are the 65 current package tests plus 4 adapter tests and 24 HTTP cases; they are NOT a rerun of all historical 66/84 audit finding IDs. Historical audit reports packaged with the source describe their original MySQL version only.

Before query/flag fixes, the first completed PostgreSQL HTTP attempt had 10 PASS, 10 FAIL, 1 SKIPPED. The failure log is retained. These failures included PostgreSQL/MySQL flag incompatibility, dependent workflow failures and missing isolated document keys. The final run uses generated test-only encryption keys, explicitly ported SQL and PostgreSQL failure-injection triggers. Assertions were preserved; no backend failures were hidden with UI messaging.

## Workflow interpretation

Verified locally through real HTTP and isolated database records: OTP lifecycle with test provider responses, admin/employee authentication, session rotation and app recreation, CSRF/origin rejection, record-scoped monitoring, booking/dispatch/report/review/completion, service assignment/completion, subsidy review, encrypted document upload/download and denial, Customer 360/properties/CRM, expenses and daily reporting, forced transaction-failure rollback.

PGlite is a real PostgreSQL WASM engine but serializes connections. Consequently, concurrent booking HTTP checks in this harness do not prove native PostgreSQL multi-session lock behavior. Hosted SQL tests verify only the stated constraints, not full hosted workflows. Test SMS/email are stubbed, telemetry is synthetic input, and there is no verified physical inverter, government portal, payment or real delivery integration.

## Remaining blockers / acceptance checks

P0 before any client pilot:
- Configure the database password privately, then verify Node pg → Supabase session pooler with verified TLS, migration/readiness and actual CRUD workflows. No hosted app credentials were available in this execution.
- Provision a least-privilege backend database role and policies; verify it cannot access other schemas or perform DDL. Do not use the bootstrap postgres role as a commercial runtime credential.
- Test real independent PostgreSQL connections: duplicate booking lock contention, rate limiting, OTP single consumption, deadlocks, transaction failure and connection recovery. Run controlled load only after correctness passes.
- Restore a native PostgreSQL backup and matching encrypted document snapshot into a separate recovery installation and prove rollback/recovery.
- Verify real customer OTP/email delivery. Disabled mode intentionally prevents delivery; no bypass was added.
- Run actual supported browser/mobile workflows against the hosted backend, including admin and field forms, and verify secure cookie/proxy behavior over HTTPS.
- Reconcile and rerun all historical audit checks and the 28 gaps against this exact version. Full audit-ID coverage has not been completed by this conversion.

P1 before paid launch:
- Revalidate current official subsidy rules and domain assumptions; existing calculation logic/tests were retained, not newly policy-certified by this database conversion.
- Review previously identified UI claims, inline-script CSP limitations, notification durability and financial-calculator presentation issues.
- Confirm persistent private storage, monitored failures, backup retention, deployment rollback, support and licensing arrangements.

## What this means

The database is installed in a separate Supabase development project and the existing application has a tested PostgreSQL implementation. It is not yet a fully hosted, verified website. Follow `SUPABASE_SETUP.md` to configure your local connection without XAMPP. Do not accept customer payment based solely on these test results.
