export default function ComingSoonPage({ title }: { title: string }) {
  return (
    <div className="rounded-lg border border-dashed border-border bg-surface/50 p-10 text-center">
      <h1 className="text-2xl font-semibold">{title}</h1>
      <p className="mt-1 text-muted">This page is not built yet.</p>
    </div>
  );
}
