import type { Metadata } from 'next';
import Link from 'next/link';
import {
  Activity, ArrowRight, BedDouble, Building2, Check, ChevronDown, ClipboardCheck, Database, FileClock, FlaskConical, HeartPulse, KeyRound,
  LineChart, Lock, Pill, Receipt, ShieldCheck, Siren, Sparkles, TrendingUp, UserRound, UsersRound,
} from 'lucide-react';
import { buttonVariants } from '@/components/ui/button';
import { Logo } from '@/components/app/logo';
import { cn } from '@/lib/utils';

export const metadata: Metadata = {
  title: { absolute: 'IntelliCare — Clinical intelligence for modern hospitals' },
  description:
    'Real-time NEWS2 early warning, bed management, e-prescribing with interaction checks, labs, billing and a patient portal. Multi-tenant, audited and secured with row-level security on Supabase.',
};

const NAV = [
  { href: '#features', label: 'Features' },
  { href: '#how-it-works', label: 'How it works' },
  { href: '#security', label: 'Security' },
  { href: '#pricing', label: 'Pricing' },
  { href: '#faq', label: 'FAQ' },
];

const CAPABILITIES = [
  'NEWS2 scoring in the database',
  'Realtime alerts',
  'Trend detection',
  'Drug-interaction checks',
  'Row-level security',
  'Append-only audit trail',
  'Patient portal',
  'Runs on Vercel + Supabase',
];

const FEATURES = [
  { icon: Siren, title: 'NEWS2 early warning', body: 'Every observation is scored the moment it is saved. High and emergency scores raise alerts with a response deadline and escalate if nobody acknowledges.' },
  { icon: TrendingUp, title: 'Trend detection', body: 'Least-squares trends over recent readings catch a patient drifting the wrong way before any single value crosses a limit.' },
  { icon: BedDouble, title: 'Live bed board', body: 'Wards, ICU and bed status at a glance. Admit, transfer and discharge in a few clicks, with vacated beds flagged for cleaning automatically.' },
  { icon: Pill, title: 'E-prescribing', body: 'Prescribe from a shared formulary with diagnosis-based suggestions and interaction checks before the order is signed.' },
  { icon: FlaskConical, title: 'Labs', body: 'Order tests, track collection and turnaround, and enter results with abnormal values flagged for the whole team.' },
  { icon: Receipt, title: 'Billing', body: 'Generate invoices from the stay itself: room days, medicines and tests, with tax, discounts and print-ready bills.' },
  { icon: UserRound, title: 'Patient portal', body: 'Invite patients to see their own vitals, medications, results, appointments and bills in plain language.' },
  { icon: FileClock, title: 'Audit trail', body: 'Database triggers record who changed what and when, with a field-level diff for every update.' },
  { icon: KeyRound, title: 'Multi-tenant RBAC', body: 'Admins, doctors, nurses, lab and front-desk roles, enforced by Postgres policies for every workspace.' },
];

const STEPS = [
  { icon: Building2, title: 'Create your workspace', body: 'Sign up, name your hospital or clinic and you are in. Load the demo hospital to explore with realistic data in one click.' },
  { icon: UsersRound, title: 'Invite your team', body: 'Add colleagues by email with the right role. They join automatically the first time they sign in.' },
  { icon: Activity, title: 'Monitor and act', body: 'Record vitals at the bedside, watch scores update live and respond to alerts before deterioration becomes an emergency.' },
];

const SECURITY = [
  { icon: Lock, title: 'Row-level security per tenant', body: 'Every table is deny-by-default. Postgres policies scope each query to the workspace and role of the person asking.' },
  { icon: FileClock, title: 'Append-only audit log', body: 'Changes to patients, admissions, prescriptions, results, invoices and access are written by database triggers, never by the browser.' },
  { icon: ShieldCheck, title: 'Role-based access', body: 'The interface only offers what a role may do, and the database refuses anything else, even through the API.' },
  { icon: Database, title: 'Your data, your project', body: 'Records live in your own Supabase project. Back it up, export it or move it whenever you want.' },
];

const PLANS = [
  {
    name: 'Starter',
    price: 'Free',
    blurb: 'For clinics and pilots getting started.',
    cta: { label: 'Start free', href: '/signup' },
    features: ['NEWS2 early warning and alerts', 'Patients, admissions and bed board', 'Prescribing, labs and billing', 'Patient portal and audit log', 'Demo hospital for training'],
  },
  {
    name: 'Growth',
    price: 'Talk to us',
    blurb: 'For hospitals rolling IntelliCare out across wards.',
    cta: { label: 'Start free', href: '/signup' },
    features: ['Everything in Starter', 'Guided onboarding and staff training', 'Help tuning escalation rules', 'Priority support'],
    featured: true,
  },
  {
    name: 'Enterprise',
    price: 'Custom',
    blurb: 'For groups with several sites and strict governance.',
    cta: { label: 'Sign in', href: '/login' },
    features: ['Everything in Growth', 'Multiple workspaces across sites', 'Security review support', 'Custom integrations'],
  },
];

const FAQ = [
  {
    q: 'Is IntelliCare a replacement for clinical judgement?',
    a: 'No. IntelliCare is clinical decision support. Scores, alerts and suggestions help teams notice and prioritise, but every decision stays with qualified clinicians and your local protocols.',
  },
  {
    q: 'Where is our data stored?',
    a: 'In your own Supabase Postgres project. The web app is a Next.js application that deploys to Vercel, so there is no separate server to run or patch.',
  },
  {
    q: 'Can we try it with realistic data?',
    a: 'Yes. Any admin can load a demo hospital into an empty workspace: wards and beds, inpatients with vitals history, prescriptions, lab results, appointments and invoices.',
  },
  {
    q: 'Can we change the escalation thresholds?',
    a: 'Yes. Admins can set the NEWS2 scores that trigger high and emergency alerts, the response window before escalation, the alert cooldown and the hard limits for each vital sign.',
  },
  {
    q: 'How do patients get access to the portal?',
    a: 'Staff invite a patient from their record. When the patient signs up or signs in with that email, they see only their own information, enforced by the database.',
  },
  {
    q: 'Who can see the audit log?',
    a: 'Workspace admins. Entries are written by database triggers and cannot be edited or deleted from the application.',
  },
];

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <SiteHeader />
      <main>
        <Hero />
        <CapabilityStrip />
        <Features />
        <News2Explainer />
        <HowItWorks />
        <Security />
        <Pricing />
        <Faq />
        <FinalCta />
      </main>
      <SiteFooter />
    </div>
  );
}

function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-border/70 bg-background/80 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-6 px-4 sm:px-6">
        <Link href="/" aria-label="IntelliCare home">
          <Logo />
        </Link>
        <nav aria-label="Main" className="hidden flex-1 items-center gap-1 md:flex">
          {NAV.map((n) => (
            <a key={n.href} href={n.href} className="rounded-md px-3 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground">
              {n.label}
            </a>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <Link href="/login" className={buttonVariants({ variant: 'ghost', size: 'sm' })}>Sign in</Link>
          <Link href="/signup" className={buttonVariants({ size: 'sm' })}>
              Start free <ArrowRight />
            </Link>
        </div>
      </div>
    </header>
  );
}

function Hero() {
  return (
    <section className="relative overflow-hidden">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_80%_60%_at_50%_-10%,color-mix(in_oklch,var(--primary)_22%,transparent),transparent_70%)]"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-[0.35] [background-image:radial-gradient(circle_at_1px_1px,var(--border)_1px,transparent_0)] [background-size:28px_28px] [mask-image:linear-gradient(to_bottom,black,transparent_75%)]"
      />
      <div className="relative mx-auto max-w-6xl px-4 pb-16 pt-16 sm:px-6 sm:pt-24 lg:pb-24">
        <div className="mx-auto max-w-3xl text-center">
          <a
            href="#news2"
            className="inline-flex items-center gap-2 rounded-full border border-border bg-card/80 px-3 py-1 text-xs font-medium text-muted-foreground shadow-xs transition hover:text-foreground"
          >
            <Sparkles className="size-3.5 text-primary" /> NEWS2 early warning, built into the database
            <ArrowRight className="size-3" />
          </a>
          <h1 className="mt-6 text-balance text-4xl font-semibold tracking-tight sm:text-5xl lg:text-6xl">
            See deterioration <span className="text-primary">before</span> it becomes an emergency
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-pretty text-base text-muted-foreground sm:text-lg">
            IntelliCare is the clinical command centre for hospitals and clinics: live early-warning scores, bed management, prescribing, labs, billing and a
            patient portal in one secure, multi-tenant workspace.
          </p>
          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Link href="/signup" className={buttonVariants({ size: 'lg' })}>
                Start free <ArrowRight />
              </Link>
            <a href="#how-it-works" className={buttonVariants({ variant: 'outline', size: 'lg' })}>See how it works</a>
          </div>
          <p className="mt-4 text-xs text-muted-foreground">Set up a workspace in under a minute. Load a demo hospital to explore.</p>
        </div>
        <ProductMock />
      </div>
    </section>
  );
}

const MOCK_PATIENTS = [
  { initials: 'AS', name: 'A. Sharma', where: 'ICU · ICU-03', note: 'Sepsis, urinary source', score: 7, tone: 'danger' as const, last: '2 min ago' },
  { initials: 'KR', name: 'K. Raman', where: 'Cardiac Care · CCU-02', note: 'Atrial fibrillation with RVR', score: 5, tone: 'danger' as const, last: '6 min ago' },
  { initials: 'MK', name: 'M. Krishnan', where: 'General Medicine A · GMA-07', note: 'COPD exacerbation', score: 3, tone: 'warning' as const, last: '18 min ago' },
  { initials: 'DI', name: 'D. Iyer', where: 'Surgical Ward · SUR-04', note: 'Post-op cholecystectomy', score: 1, tone: 'success' as const, last: '41 min ago' },
];

const SCORE_TONE = {
  danger: 'bg-danger-soft text-danger',
  warning: 'bg-warning-soft text-warning',
  success: 'bg-success-soft text-success',
};

function ProductMock() {
  return (
    <div className="relative mx-auto mt-14 max-w-5xl" aria-label="Illustration of the IntelliCare dashboard" role="img">
      <div aria-hidden className="absolute -inset-x-8 -bottom-8 top-12 rounded-[2rem] bg-primary/10 blur-3xl" />
      <div className="relative overflow-hidden rounded-2xl border border-border bg-card shadow-2xl">
        <div className="flex items-center gap-2 border-b border-border bg-muted/60 px-4 py-2.5">
          <span className="size-2.5 rounded-full bg-danger/60" />
          <span className="size-2.5 rounded-full bg-warning/60" />
          <span className="size-2.5 rounded-full bg-success/60" />
          <span className="mx-auto hidden rounded-md border border-border bg-card px-3 py-0.5 text-[11px] text-muted-foreground sm:block">IntelliCare · Overview</span>
        </div>
        <div className="flex">
          <div className="hidden w-44 shrink-0 border-r border-border bg-sidebar p-3 md:block">
            <Logo className="mb-4 scale-90 origin-left" />
            {['Overview', 'Live monitor', 'Alerts', 'Bed board', 'Patients', 'Prescriptions', 'Labs', 'Billing'].map((l, i) => (
              <div key={l} className={cn('mb-0.5 flex h-7 items-center gap-2 rounded-md px-2 text-xs', i === 0 ? 'bg-primary-soft font-medium text-primary' : 'text-muted-foreground')}>
                <span className={cn('size-1.5 rounded-full', i === 0 ? 'bg-primary' : 'bg-border')} />
                {l}
                {l === 'Alerts' && <span className="ml-auto rounded-full bg-danger px-1.5 text-[9px] font-semibold leading-4 text-white">3</span>}
              </div>
            ))}
          </div>
          <div className="min-w-0 flex-1 p-4 sm:p-5">
            <div className="mb-4 flex items-end justify-between gap-3">
              <div>
                <p className="text-[10px] font-medium uppercase tracking-wider text-primary">City General Hospital</p>
                <p className="text-base font-semibold tracking-tight">Good morning, Dr. Rao</p>
              </div>
              <span className="hidden items-center gap-1.5 rounded-full border border-border px-2 py-1 text-[10px] text-muted-foreground sm:inline-flex">
                <span className="size-1.5 animate-pulse rounded-full bg-success" /> Live
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
              <MockStat label="Inpatients" value="32" hint="148 registered" icon={UsersRound} tone="bg-primary-soft text-primary" />
              <MockStat label="Bed occupancy" value="76%" hint="32 of 42 beds" icon={BedDouble} tone="bg-info-soft text-info" />
              <MockStat label="Open alerts" value="3" hint="1 critical" icon={Siren} tone="bg-danger-soft text-danger" />
              <MockStat label="High NEWS2" value="4" hint="score ≥ 5" icon={HeartPulse} tone="bg-warning-soft text-warning" />
            </div>
            <div className="mt-3 grid gap-3 lg:grid-cols-5">
              <div className="rounded-xl border border-border lg:col-span-3">
                <p className="border-b border-border px-3 py-2 text-xs font-semibold">Patients needing attention</p>
                <ul className="divide-y divide-border">
                  {MOCK_PATIENTS.map((p) => (
                    <li key={p.name} className="flex items-center gap-2.5 px-3 py-2">
                      <span className={cn('flex size-7 shrink-0 items-center justify-center rounded-md text-xs font-semibold tabular', SCORE_TONE[p.tone])}>{p.score}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-xs font-medium">{p.name}</span>
                        <span className="block truncate text-[10px] text-muted-foreground">
                          {p.where} · {p.note}
                        </span>
                      </span>
                      <span className="hidden text-[10px] text-muted-foreground sm:block">{p.last}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="grid gap-3 lg:col-span-2">
                <div className="rounded-xl border border-danger/30 bg-danger-soft/50 p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold">A. Sharma · ICU-03</p>
                      <p className="text-[11px] text-muted-foreground">NEWS2 7 (urgent)</p>
                    </div>
                    <span className="rounded-md border border-danger/20 bg-danger-soft px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-danger">Critical</span>
                  </div>
                  <p className="mt-2 text-[11px]">Emergency response threshold reached. Review by a critical care team now.</p>
                  <div className="mt-2.5 flex items-center justify-between">
                    <span className="text-[10px] text-muted-foreground">Respond within 15 min</span>
                    <span className="rounded-md bg-primary px-2 py-1 text-[10px] font-medium text-primary-foreground">Acknowledge</span>
                  </div>
                </div>
                <div className="rounded-xl border border-border p-3">
                  <p className="text-xs font-semibold">Heart rate trend</p>
                  <svg viewBox="0 0 200 56" className="mt-2 h-14 w-full text-primary" fill="none" aria-hidden>
                    <path d="M0 44 L20 42 L40 43 L60 38 L80 36 L100 30 L120 28 L140 22 L160 18 L180 14 L200 10" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                    <path d="M0 44 L20 42 L40 43 L60 38 L80 36 L100 30 L120 28 L140 22 L160 18 L180 14 L200 10 V56 H0 Z" fill="currentColor" fillOpacity="0.1" />
                  </svg>
                  <p className="mt-1 text-[10px] text-warning">Rising steadily over the last 10 readings</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function MockStat({ label, value, hint, icon: Icon, tone }: { label: string; value: string; hint: string; icon: typeof Siren; tone: string }) {
  return (
    <div className="rounded-xl border border-border p-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-[10px] text-muted-foreground">{label}</p>
          <p className="mt-0.5 text-lg font-semibold tabular">{value}</p>
          <p className="text-[10px] text-muted-foreground">{hint}</p>
        </div>
        <span className={cn('flex size-7 items-center justify-center rounded-md', tone)}>
          <Icon className="size-3.5" />
        </span>
      </div>
    </div>
  );
}

function CapabilityStrip() {
  return (
    <section aria-label="Capabilities" className="border-y border-border bg-muted/40">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-2 px-4 py-6 sm:px-6">
        {CAPABILITIES.map((c) => (
          <span key={c} className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1 text-xs font-medium text-muted-foreground">
            <Check className="size-3.5 text-primary" /> {c}
          </span>
        ))}
      </div>
    </section>
  );
}

function SectionHeading({ eyebrow, title, body, className }: { eyebrow: string; title: string; body?: string; className?: string }) {
  return (
    <div className={cn('mx-auto max-w-2xl text-center', className)}>
      <p className="text-xs font-semibold uppercase tracking-wider text-primary">{eyebrow}</p>
      <h2 className="mt-2 text-balance text-3xl font-semibold tracking-tight sm:text-4xl">{title}</h2>
      {body && <p className="mt-4 text-pretty text-muted-foreground">{body}</p>}
    </div>
  );
}

function Features() {
  return (
    <section id="features" className="scroll-mt-20 py-20 sm:py-28">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <SectionHeading
          eyebrow="Features"
          title="Everything a ward needs, in one place"
          body="Built around the moments that matter: the next observation, the next alert, the next bed. Every module shares one patient record."
        />
        <div className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f) => (
            <div key={f.title} className="group rounded-2xl border border-border bg-card p-6 shadow-xs transition hover:-translate-y-0.5 hover:shadow-md">
              <span className="flex size-10 items-center justify-center rounded-xl bg-primary-soft text-primary">
                <f.icon className="size-5" />
              </span>
              <h3 className="mt-4 font-semibold tracking-tight">{f.title}</h3>
              <p className="mt-2 text-sm text-muted-foreground">{f.body}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

const EXAMPLE = [
  { label: 'Respiration rate', value: '22 /min', points: 2 },
  { label: 'SpO₂', value: '94%', points: 1 },
  { label: 'Air or oxygen', value: 'Air', points: 0 },
  { label: 'Systolic BP', value: '105 mmHg', points: 1 },
  { label: 'Pulse', value: '112 /min', points: 2 },
  { label: 'Consciousness', value: 'Alert', points: 0 },
  { label: 'Temperature', value: '38.4 °C', points: 1 },
];

const BANDS = [
  { label: 'Low', range: '0–2', body: 'Routine monitoring', tone: 'bg-success' },
  { label: 'Medium', range: '3–4 or a single 3', body: 'Prompt clinical review', tone: 'bg-warning' },
  { label: 'High', range: '5–6', body: 'Urgent ward-based response', tone: 'bg-danger/70' },
  { label: 'Urgent', range: '7+', body: 'Emergency response', tone: 'bg-danger' },
];

function News2Explainer() {
  const total = EXAMPLE.reduce((a, b) => a + b.points, 0);
  return (
    <section id="news2" className="scroll-mt-20 border-y border-border bg-muted/40 py-20 sm:py-28">
      <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-2">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-primary">NEWS2, explained</p>
          <h2 className="mt-2 text-balance text-3xl font-semibold tracking-tight sm:text-4xl">One number that tells you who to see first</h2>
          <p className="mt-4 text-muted-foreground">
            The National Early Warning Score 2 combines seven routine observations into a single score. Each parameter earns 0 to 3 points depending on how far it is
            from normal, and the total tells the team how urgently a patient needs review.
          </p>
          <p className="mt-4 text-muted-foreground">
            IntelliCare calculates it inside Postgres for every reading, stores each component for transparency, and raises an alert with a response deadline when
            the score crosses your thresholds.
          </p>
          <ul className="mt-8 grid gap-3 sm:grid-cols-2">
            {BANDS.map((b) => (
              <li key={b.label} className="flex items-start gap-3 rounded-xl border border-border bg-card p-3">
                <span className={cn('mt-1 size-2.5 shrink-0 rounded-full', b.tone)} />
                <span>
                  <span className="block text-sm font-medium">
                    {b.label} <span className="font-normal text-muted-foreground">· {b.range}</span>
                  </span>
                  <span className="block text-xs text-muted-foreground">{b.body}</span>
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-xs text-muted-foreground">Thresholds shown are the common defaults. Admins can tune them for each workspace.</p>
        </div>

        <div className="rounded-2xl border border-border bg-card p-6 shadow-lg">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-semibold">Worked example</p>
              <p className="text-xs text-muted-foreground">A single set of observations</p>
            </div>
            <LineChart className="size-5 text-muted-foreground" />
          </div>
          <ul className="mt-5 divide-y divide-border">
            {EXAMPLE.map((e) => (
              <li key={e.label} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                <span className="text-muted-foreground">{e.label}</span>
                <span className="flex items-center gap-3">
                  <span className="font-medium tabular">{e.value}</span>
                  <span
                    className={cn(
                      'flex size-7 items-center justify-center rounded-md text-xs font-semibold tabular',
                      e.points === 0 ? 'bg-muted text-muted-foreground' : e.points === 1 ? 'bg-warning-soft text-warning' : 'bg-danger-soft text-danger',
                    )}
                  >
                    +{e.points}
                  </span>
                </span>
              </li>
            ))}
          </ul>
          <div className="mt-4 flex items-center justify-between rounded-xl border border-danger/30 bg-danger-soft p-4">
            <div>
              <p className="text-xs text-muted-foreground">Aggregate NEWS2</p>
              <p className="text-sm font-semibold text-danger">Urgent: emergency response</p>
            </div>
            <span className="text-3xl font-semibold tabular text-danger">{total}</span>
          </div>
        </div>
      </div>
    </section>
  );
}

function HowItWorks() {
  return (
    <section id="how-it-works" className="scroll-mt-20 py-20 sm:py-28">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <SectionHeading eyebrow="How it works" title="Live in an afternoon, not a quarter" body="No servers to provision and no long implementation project. Start small, then roll out ward by ward." />
        <ol className="mt-14 grid gap-4 md:grid-cols-3">
          {STEPS.map((s, i) => (
            <li key={s.title} className="relative rounded-2xl border border-border bg-card p-6 shadow-xs">
              <div className="flex items-center gap-3">
                <span className="flex size-10 items-center justify-center rounded-xl bg-primary-soft text-primary">
                  <s.icon className="size-5" />
                </span>
                <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Step {i + 1}</span>
              </div>
              <h3 className="mt-4 font-semibold tracking-tight">{s.title}</h3>
              <p className="mt-2 text-sm text-muted-foreground">{s.body}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function Security() {
  return (
    <section id="security" className="scroll-mt-20 border-y border-border bg-muted/40 py-20 sm:py-28">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="grid gap-12 lg:grid-cols-[1fr_1.4fr] lg:items-center">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-primary">Security</p>
            <h2 className="mt-2 text-balance text-3xl font-semibold tracking-tight sm:text-4xl">Security enforced by the database, not by hope</h2>
            <p className="mt-4 text-muted-foreground">
              Access rules live next to the data. Even a direct API call can only read and change what that person&apos;s role allows in their own workspace.
            </p>
            <div className="mt-6 flex items-center gap-2 text-sm text-muted-foreground">
              <ClipboardCheck className="size-4 text-primary" /> Changes to patients, admissions, prescriptions, results, invoices and team access are audited.
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {SECURITY.map((s) => (
              <div key={s.title} className="rounded-2xl border border-border bg-card p-5 shadow-xs">
                <s.icon className="size-5 text-primary" />
                <h3 className="mt-3 text-sm font-semibold">{s.title}</h3>
                <p className="mt-1.5 text-sm text-muted-foreground">{s.body}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

function Pricing() {
  return (
    <section id="pricing" className="scroll-mt-20 py-20 sm:py-28">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <SectionHeading eyebrow="Pricing" title="Start free, grow when you are ready" body="Every plan includes NEWS2 early warning and the patient portal. Talk to us about rolling out across your organization." />
        <div className="mt-14 grid gap-4 lg:grid-cols-3">
          {PLANS.map((p) => (
            <div
              key={p.name}
              className={cn(
                'relative flex flex-col rounded-2xl border bg-card p-6 shadow-xs',
                p.featured ? 'border-primary shadow-lg ring-1 ring-primary/30' : 'border-border',
              )}
            >
              {p.featured && (
                <span className="absolute -top-3 left-6 rounded-full bg-primary px-2.5 py-0.5 text-[11px] font-semibold text-primary-foreground">Recommended</span>
              )}
              <h3 className="font-semibold">{p.name}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{p.blurb}</p>
              <p className="mt-6 text-3xl font-semibold tracking-tight">{p.price}</p>
              <ul className="mt-6 grid flex-1 gap-2.5 text-sm">
                {p.features.map((f) => (
                  <li key={f} className="flex items-start gap-2">
                    <Check className="mt-0.5 size-4 shrink-0 text-primary" /> {f}
                  </li>
                ))}
              </ul>
              <Link href={p.cta.href} className={cn(buttonVariants({ variant: p.featured ? 'default' : 'outline' }), 'mt-8 w-full')}>{p.cta.label}</Link>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function Faq() {
  return (
    <section id="faq" className="scroll-mt-20 border-t border-border py-20 sm:py-28">
      <div className="mx-auto max-w-3xl px-4 sm:px-6">
        <SectionHeading eyebrow="FAQ" title="Questions, answered" />
        <div className="mt-12 divide-y divide-border rounded-2xl border border-border bg-card">
          {FAQ.map((f) => (
            <details key={f.q} className="group px-5 [&_summary::-webkit-details-marker]:hidden">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 text-sm font-medium">
                {f.q}
                <ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
              </summary>
              <p className="pb-5 text-sm text-muted-foreground">{f.a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

function FinalCta() {
  return (
    <section className="px-4 pb-20 sm:px-6 sm:pb-28">
      <div className="relative mx-auto max-w-6xl overflow-hidden rounded-3xl bg-gradient-to-br from-teal-700 via-cyan-800 to-slate-900 px-6 py-14 text-center text-white sm:px-12">
        <div aria-hidden className="absolute inset-0 opacity-20 [background-image:radial-gradient(circle_at_1px_1px,white_1px,transparent_0)] [background-size:24px_24px]" />
        <div className="relative">
          <h2 className="text-balance text-3xl font-semibold tracking-tight sm:text-4xl">Give every bed an early warning system</h2>
          <p className="mx-auto mt-4 max-w-xl text-teal-50/80">Create a workspace, load the demo hospital and see live NEWS2 scoring in minutes.</p>
          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Link href="/signup" className={cn(buttonVariants({ size: 'lg' }), 'bg-white text-slate-900 hover:bg-white/90')}>
                Start free <ArrowRight />
              </Link>
            <Link href="/login" className={cn(buttonVariants({ variant: 'ghost', size: 'lg' }), 'text-white hover:bg-white/10')}>Sign in</Link>
          </div>
        </div>
      </div>
    </section>
  );
}

function SiteFooter() {
  return (
    <footer className="border-t border-border">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:px-6 md:grid-cols-[1.5fr_1fr_1fr]">
        <div>
          <Logo />
          <p className="mt-3 max-w-sm text-sm text-muted-foreground">Clinical intelligence for modern hospitals and clinics.</p>
          <p className="mt-4 max-w-sm text-xs text-muted-foreground">
            IntelliCare provides clinical decision support. It is not a substitute for clinical judgement, and all care decisions remain the responsibility of qualified
            professionals.
          </p>
        </div>
        <div>
          <p className="text-sm font-semibold">Product</p>
          <ul className="mt-3 grid gap-2 text-sm text-muted-foreground">
            {NAV.slice(0, 4).map((n) => (
              <li key={n.href}>
                <a href={n.href} className="hover:text-foreground">
                  {n.label}
                </a>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <p className="text-sm font-semibold">Account</p>
          <ul className="mt-3 grid gap-2 text-sm text-muted-foreground">
            <li>
              <Link href="/signup" className="hover:text-foreground">
                Create a workspace
              </Link>
            </li>
            <li>
              <Link href="/login" className="hover:text-foreground">
                Sign in
              </Link>
            </li>
            <li>
              <Link href="/portal" className="hover:text-foreground">
                Patient portal
              </Link>
            </li>
          </ul>
        </div>
      </div>
      <div className="border-t border-border">
        <p className="mx-auto max-w-6xl px-4 py-5 text-xs text-muted-foreground sm:px-6">IntelliCare · Built on Next.js, Vercel and Supabase.</p>
      </div>
    </footer>
  );
}
