import { useMutation } from '@tanstack/react-query';
import { Link, Navigate, useSearchParams } from 'react-router';
import { Accent } from '@/components/Card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useProviders } from '@/hooks/queries';
import { api } from '@/lib/api';
import { useAuth } from '@/stores/auth';

const Shell = ({ title, children }) => (
  <section aria-labelledby="reset-title" className="relative mx-auto flex w-full max-w-md animate-enter flex-col gap-gutter-lg overflow-hidden rounded-xl border border-light-outline-variant bg-light-surface-container-lowest p-gutter-lg shadow-lg sm:my-gutter-lg sm:p-gutter-xl">
    <Accent />
    <h1 id="reset-title" className="font-headline text-headline-md">{title}</h1>
    {children}
    <Link to="/login" className="text-label-lg text-light-primary hover:underline">Back to log in</Link>
  </section>
);

function Form({ label, submitLabel, mutation, toBody, ...input }) {
  return (
    <form className="flex flex-col gap-gutter-md" onSubmit={(e) => { e.preventDefault(); mutation.mutate(toBody(new FormData(e.currentTarget).get('value'))); }}>
      <label className="flex flex-col gap-gutter-xs">
        <span className="text-label-md">{label}</span>
        <Input name="value" required {...input} />
      </label>
      {mutation.isError && <p role="alert" className="text-body-sm text-light-error">{mutation.error.message}</p>}
      <Button type="submit" disabled={mutation.isPending}>{submitLabel}</Button>
    </form>
  );
}

export function ForgotPage() {
  const providers = useProviders().data;
  const request = useMutation({ mutationFn: (body) => api.post('/auth/forgot', body) });
  return (
    <Shell title="Reset your password">
      {request.isSuccess ? (
        <p role="status" className="text-body-md">If an account uses that address, a reset link is on its way. It works for 30 minutes.</p>
      ) : providers && !providers.reset ? (
        <p role="status" className="text-body-md">Password reset emails are not set up on this server yet.</p>
      ) : (
        <Form label="Email address" type="email" autoComplete="email" submitLabel="Email me a link" mutation={request} toBody={(email) => ({ email })} />
      )}
    </Shell>
  );
}

export function ResetPage() {
  const [params] = useSearchParams();
  const token = params.get('token');
  const setSession = useAuth((s) => s.setSession);
  const reset = useMutation({ mutationFn: (body) => api.post('/auth/reset', body), onSuccess: setSession });
  if (reset.isSuccess) return <Navigate to="/profile" replace />;
  if (!token) return <Shell title="That link is incomplete"><Link to="/forgot-password" className="text-light-primary underline">Ask for a new one</Link></Shell>;
  return (
    <Shell title="Choose a new password">
      <Form label="New password" type="password" autoComplete="new-password" minLength={8} submitLabel="Save password" mutation={reset} toBody={(password) => ({ token, password })} />
    </Shell>
  );
}
