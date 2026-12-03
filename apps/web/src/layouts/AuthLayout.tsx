import type { ReactNode } from 'react';

export function AuthLayout({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-2">
      <section className="bg-primary p-8 text-white lg:flex lg:flex-col lg:justify-between lg:p-12 dark:text-bg">
        <div className="text-lg font-semibold">Risiti</div>
        <div className="my-8 max-w-md lg:my-0">
          <h2 className="text-4xl font-bold leading-[1.1] tracking-tight">Every expense, documented.</h2>
          <ul className="mt-6 space-y-3 text-base text-white/90 dark:text-bg/90">
            <li>Record purchases from suppliers who do not issue eTIMS invoices.</li>
            <li>Issue vouchers with withholding tax worked out for you.</li>
            <li>See how much tax each undocumented expense puts at risk.</li>
          </ul>
        </div>
        <p className="hidden text-sm text-white/80 lg:block dark:text-bg/80">Built for Kenyan small businesses.</p>
      </section>
      <section className="flex items-center justify-center p-6">
        <div className="w-full max-w-sm">
          <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
          <p className="mt-1 mb-6 text-muted">{subtitle}</p>
          {children}
        </div>
      </section>
    </div>
  );
}
