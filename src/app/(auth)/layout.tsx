import Link from 'next/link';
import { Activity, ShieldCheck, Zap } from 'lucide-react';
import { Logo } from '@/components/app/logo';

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="flex flex-col px-6 py-8 sm:px-12">
        <Link href="/" className="w-fit">
          <Logo />
        </Link>
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-10">{children}</div>
        <p className="text-xs text-muted-foreground">IntelliCare · Clinical decision support, not a substitute for clinical judgement.</p>
      </div>
      <div className="relative hidden overflow-hidden bg-gradient-to-br from-teal-700 via-cyan-800 to-slate-900 lg:block">
        <div className="absolute inset-0 opacity-20 [background-image:radial-gradient(circle_at_1px_1px,white_1px,transparent_0)] [background-size:24px_24px]" />
        <div className="relative flex h-full flex-col justify-end p-12 text-white">
          <svg viewBox="0 0 600 120" className="mb-10 w-full text-teal-200/70" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden>
            <path d="M0 60h150l20-40 25 80 25-60 15 20h120l20-45 25 90 25-70 15 25h160" />
          </svg>
          <h2 className="max-w-md text-3xl font-semibold leading-tight tracking-tight">See deterioration before it becomes an emergency.</h2>
          <p className="mt-3 max-w-md text-teal-100/80">Live NEWS2 scoring, trend detection and smart escalation for every bed in your hospital.</p>
          <ul className="mt-8 grid gap-3 text-sm text-teal-50/90">
            <li className="flex items-center gap-2"><Activity className="size-4" /> Real-time vitals and early-warning alerts</li>
            <li className="flex items-center gap-2"><ShieldCheck className="size-4" /> Row-level security and full audit trail</li>
            <li className="flex items-center gap-2"><Zap className="size-4" /> Set up a workspace in under a minute</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
