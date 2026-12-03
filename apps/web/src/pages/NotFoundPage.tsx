import { Link } from 'react-router-dom';

export default function NotFoundPage({ inShell = false }: { inShell?: boolean }) {
  return (
    <div className={`grid place-items-center p-6 text-center ${inShell ? 'min-h-[60vh]' : 'min-h-dvh'}`}>
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Page not found</h1>
        <p className="mt-1 mb-4 text-muted">The page you are looking for does not exist.</p>
        <Link to="/dashboard" className="font-medium text-primary underline-offset-4 hover:underline">
          Go to dashboard
        </Link>
      </div>
    </div>
  );
}
