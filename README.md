# IntelliCare

**Clinical intelligence for modern hospitals.** A multi-tenant SaaS command centre with real-time NEWS2 early warning, trend detection, bed management, e-prescribing with interaction checks, labs, billing and a patient portal.

Version 2 runs entirely on **Next.js (Vercel)** and **Supabase**. There is no separate API server to host: business logic lives in Postgres (triggers, RPCs and row level security), and the web app talks to Supabase directly.

> IntelliCare is clinical decision support. It does not replace clinical judgement.

---

## Features

| Area | What you get |
| --- | --- |
| **Command centre** | Live KPIs (census, occupancy, ICU, open/critical alerts, high-risk patients, pending labs), patients ranked by NEWS2, real-time alert feed, admissions trend, risk mix, ward occupancy, revenue and response times |
| **Early warning** | NEWS2 (RCP scale 1, incl. oxygen and ACVPU) scored in the database on every observation; hard-limit alerts from per-hospital thresholds; deterioration trends by least-squares regression; alert cooldowns, response deadlines and escalation |
| **Live monitor** | Bedside tiles for every inpatient with sparklines, out-of-range highlighting and a built-in vitals simulator for demos and training |
| **Patients** | Registry with search and paging; full chart with observations, NEWS2 history, trend analysis, prescribing, labs, diagnoses (ICD-10), clinical timeline and notes, stays and bills |
| **Flow** | Census with admit / transfer / discharge (bed locking, one active stay per patient), bed board with cleaning and maintenance states, ambulance fleet with a live map |
| **Care** | Medication rounds (MAR) with due times, lab queue with result entry and abnormal flags, specialist consults, shift handovers, appointments |
| **Billing** | Invoices generated from bed-days, medications and labs; discounts, tax, issue, mark paid, void, print |
| **Workspace** | Team management with roles and email invitations, audit log with field-level diffs, organization, clinical-threshold, billing and profile settings, one-click demo hospital |
| **Patient portal** | Patients invited by email see their own stay, vitals, medications, lab results, appointments and bills, nothing else |
| **Product polish** | Marketing site, sign up / sign in (email + Google), onboarding, ⌘K search, notifications, dark mode, responsive layout |

## Architecture

```mermaid
graph LR
  subgraph Vercel
    A[Next.js 16 App Router<br/>React 19 · Tailwind v4]
    P[proxy.ts<br/>session refresh + route guard]
  end
  subgraph Supabase
    Auth[Auth]
    DB[(Postgres<br/>RLS · triggers · RPCs)]
    RT[Realtime]
  end
  A -- supabase-js (publishable key + user JWT) --> DB
  A -- sign in / sign up --> Auth
  RT -- postgres_changes --> A
  P --> Auth
```

* **Tenancy and security.** Every row carries `organization_id`. Row level security policies decide what each role can read or write (admin, doctor, nurse, head nurse, lab technician, front desk, patient). The browser only ever holds the publishable key and the user's own session.
* **Logic in the database.** What used to be Express services is now SQL:
  * `vitals` triggers compute NEWS2, raise EWS / threshold / trend alerts and update the stay's latest score
  * `alerts` triggers notify the attending clinician, admins and head nurses and write the patient timeline
  * RPCs handle the transactional workflows: `admit_patient`, `transfer_patient`, `discharge_patient`, `generate_invoice`, `acknowledge_alert`, `resolve_alert`, `check_interactions`, `suggest_medications`, `vitals_trend`, `dashboard_stats`, `create_organization`, `accept_invitations`
  * Audit triggers record every change to patients, admissions, prescriptions, memberships, settings, invoices, alerts and lab results
* **Realtime.** Alerts, vitals, admissions, beds, ambulances, lab orders and notifications stream to the UI through Supabase Realtime, so nothing needs to poll.

### Data model (main tables)

`organizations`, `organization_settings`, `profiles`, `memberships`, `invitations`, `departments`, `wards`, `beds`, `patients`, `admissions`, `vitals`, `ews_scores`, `alerts`, `notifications`, `diagnoses`, `patient_events`, `medications`, `drug_interactions`, `medication_suggestions`, `prescriptions`, `medication_administrations`, `lab_tests`, `lab_orders`, `lab_results`, `appointments`, `consults`, `handovers`, `ambulances`, `invoices`, `invoice_items`, `audit_logs`.

All schema, policies and logic are in [`supabase/migrations`](supabase/migrations).

## Run it locally

Requirements: Node 22+, Docker (for the local Supabase stack).

```bash
npm install
npx supabase start            # starts Postgres, Auth, Realtime and applies the migrations
npx supabase status -o env    # copy API_URL and ANON_KEY
cp .env.example .env.local    # fill NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
npm run dev
```

Open http://localhost:3000, click **Start free**, create an account and a workspace. Leave **Load a demo hospital** switched on to get 5 wards, 42 beds and 32 patients with observations, labs, consults and invoices. Turn on **Live feed** in the top bar to stream simulated bedside readings.

## Deploy (Supabase + Vercel)

1. **Create a Supabase project** (any region; Mumbai `ap-south-1` is closest to India).
2. **Apply the schema** from this repo:
   ```bash
   npx supabase login
   npx supabase link --project-ref <your-project-ref>
   npx supabase db push
   ```
   Every IntelliCare table, function and type lives in its own Postgres schema, `intellicare`, so one Supabase project can host several apps side by side. The last migration adds `intellicare` to the Data API's exposed schemas without removing any others. If your project doesn't allow that from SQL, add it under *Project Settings → Data API → Exposed schemas*. Sign-in (`auth.users`) is shared by every app in the project, so IntelliCare only creates a profile for a user once they sign up or sign in here.
3. **Auth settings** (Supabase dashboard → Authentication → URL configuration): set *Site URL* to your Vercel domain (in a shared project, leave the existing one) and add `https://<your-domain>/auth/callback` and `https://<your-domain>/auth/confirm` to *Redirect URLs*, keeping the entries other apps need. Optionally enable the Google provider.
4. **Deploy to Vercel**: import the repository (framework preset: Next.js, root directory: repository root) and add the environment variables:

   | Variable | Value |
   | --- | --- |
   | `NEXT_PUBLIC_SUPABASE_URL` | `https://<project-ref>.supabase.co` |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | the project's publishable (or anon) key |
   | `NEXT_PUBLIC_SITE_URL` | `https://<your-domain>` |

   Or use the Supabase integration from the Vercel Marketplace, which sets the Supabase variables for you.
5. Open the site, sign up and create your workspace. `/api/health` returns `{"ok":true}` when the app can reach its schema.

No other services or secrets are required. Never expose a service-role key to the browser.

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` / `build` / `start` | Next.js |
| `npm run lint` / `typecheck` | ESLint / TypeScript |
| `npm run db:start` / `db:reset` | Local Supabase stack / re-apply migrations |
| `npm run db:types` | Regenerate `src/lib/supabase/database.types.ts` from the local schema |
| `npm run test:db` | Integration tests for tenancy, RLS, NEWS2, alerting, workflows and billing (local stack only) |

Run the database tests with the keys from `npx supabase status -o env`:

```bash
SUPABASE_URL=http://127.0.0.1:54321 SUPABASE_ANON_KEY=... SUPABASE_SERVICE_ROLE_KEY=... npm run test:db
```

## Project structure

```
src/
  app/
    page.tsx                 marketing site
    (auth)/                  login, signup, password reset
    auth/callback, confirm   Supabase auth landing routes
    onboarding/              create or join a workspace
    app/                     staff app: overview, patients, census, monitor, alerts, care, operations, workspace
    portal/                  patient portal
  components/ui/             design-system primitives (Radix + Tailwind)
  components/app/            shell, navigation, badges, shared app pieces
  lib/                       Supabase clients, org context, permissions, queries, utils
  proxy.ts                   session refresh and route protection
supabase/
  migrations/                schema, logic, RLS, reference data, demo data
scripts/test-db.mjs          database integration tests
```

## What changed from v1

* Express API, Socket.io and the Docker/AWS stack are replaced by Supabase (Postgres, Auth, Realtime) and Vercel. The previous version is still on the `main` branch.
* TimescaleDB hypertables and continuous aggregates are replaced by indexed Postgres tables (BRIN + B-tree), which Supabase supports everywhere.
* Custom JWT auth is replaced by Supabase Auth; the hand-written RBAC tables are replaced by memberships with roles enforced in RLS.
* NEWS2 now includes the supplemental-oxygen and ACVPU components, and the trend model uses Postgres `regr_slope` / `regr_r2`.
* New: SaaS onboarding and invitations, patient portal, ⌘K search, notifications, dark mode, audit diffs, printable invoices, demo workspace and simulator.

## Limitations

* Clinical thresholds, drug interactions and medication suggestions are illustrative reference data; review them with your clinical governance team before real use.
* Live monitoring uses manual entry or the built-in simulator; there is no medical-device integration.
* Billing has no payment gateway; invoices are marked paid manually.
