import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft, LayoutDashboard } from 'lucide-react';
import { buttonVariants } from '@/components/ui/button';
import { Logo } from '@/components/app/logo';

export const metadata: Metadata = { title: 'Page not found' };

export default function NotFound() {
  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden px-6 py-16 text-center">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_60%_50%_at_50%_0%,color-mix(in_oklch,var(--primary)_16%,transparent),transparent_70%)]"
      />
      <div className="relative animate-fade-in">
        <Link href="/" aria-label="IntelliCare home" className="inline-flex">
          <Logo />
        </Link>
        <svg viewBox="0 0 320 80" className="mx-auto mt-10 h-16 w-72 text-primary" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M0 40h90l14-28 18 56 18-42 10 14h170" className="opacity-80" />
        </svg>
        <p className="mt-6 text-sm font-semibold uppercase tracking-wider text-primary">Error 404</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">We couldn&apos;t find that page</h1>
        <p className="mx-auto mt-3 max-w-md text-muted-foreground">
          The link may be out of date, or the page may have moved. Check the address, or head back to somewhere familiar.
        </p>
        <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <Link href="/app" className={buttonVariants()}>
              <LayoutDashboard /> Go to dashboard
            </Link>
          <Link href="/" className={buttonVariants({ variant: 'outline' })}>
              <ArrowLeft /> Back to home
            </Link>
        </div>
      </div>
    </div>
  );
}
