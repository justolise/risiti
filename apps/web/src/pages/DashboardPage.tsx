import { DisclaimerBanner } from '../components/ui/Banner';
import { StatusPill } from '../components/ui/StatusPill';
import { useAuth } from '../lib/auth';
import { formatKes } from '../lib/format';

export default function DashboardPage() {
  const { user } = useAuth();
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Hello, {user?.fullName.split(' ')[0]}</h1>
        <p className="text-muted">Your tax exposure dashboard will appear here once you record expenses.</p>
      </div>
      <section className="rounded-lg border border-border bg-surface p-5 shadow-sm">
        <h2 className="text-xl font-semibold">How expenses are labelled</h2>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <StatusPill status="COMPLIANT" />
          <StatusPill status="SUPPORTED" />
          <StatusPill status="AT_RISK" />
        </div>
        <p className="money mt-4 text-muted">Example amount: {formatKes(12500)}</p>
      </section>
      <DisclaimerBanner />
    </div>
  );
}
