import { isValidKraPin, KRA_PIN_ERROR_MESSAGE, PASSWORD_MIN_LENGTH } from '@risiti/shared';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AuthLayout } from '../layouts/AuthLayout';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { useAuth } from '../lib/auth';

export default function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ fullName: '', email: '', password: '', businessName: '', kraPin: '' });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value });

  const pinError = form.kraPin && !isValidKraPin(form.kraPin) ? KRA_PIN_ERROR_MESSAGE : undefined;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (pinError) return;
    setBusy(true);
    setError(null);
    try {
      await register({ ...form, kraPin: form.kraPin || undefined });
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create the account');
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthLayout title="Create your account" subtitle="Set up your business in under a minute.">
      <form onSubmit={onSubmit} className="space-y-4">
        <Input label="Your full name" autoComplete="name" required value={form.fullName} onChange={set('fullName')} />
        <Input label="Email" type="email" autoComplete="email" required value={form.email} onChange={set('email')} />
        <Input
          label="Password"
          type="password"
          autoComplete="new-password"
          required
          minLength={PASSWORD_MIN_LENGTH}
          hint={`At least ${PASSWORD_MIN_LENGTH} characters.`}
          value={form.password}
          onChange={set('password')}
        />
        <Input label="Business name" required value={form.businessName} onChange={set('businessName')} />
        <Input label="Business KRA PIN (optional)" value={form.kraPin} onChange={set('kraPin')} error={pinError} className="font-mono uppercase" />
        {error && <p role="alert" className="rounded-md bg-danger-bg p-3 text-sm text-danger inset-ring inset-ring-danger/20">{error}</p>}
        <Button type="submit" size="lg" loading={busy} className="w-full">Create account</Button>
      </form>
      <p className="mt-6 text-sm text-muted">
        Already registered? <Link to="/login" className="font-medium text-primary underline-offset-4 hover:underline">Log in</Link>
      </p>
    </AuthLayout>
  );
}
