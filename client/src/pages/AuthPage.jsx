import { useMutation } from '@tanstack/react-query';
import { Link, Navigate, useLocation } from 'react-router';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { api } from '@/lib/api';
import { useAuth } from '@/stores/auth';

const Field = ({ label, hint, ...props }) => (
  <label className="block">
    <span className="mb-1.5 block text-sm font-semibold">{label}</span>
    <Input required {...props} />
    {hint && <span className="mt-1.5 block text-xs text-muted">{hint}</span>}
  </label>
);

export function AuthPage({ mode }) {
  const isSignup = mode === 'signup';
  const { state } = useLocation();
  const { token, setSession } = useAuth();
  const submit = useMutation({ mutationFn: (body) => api.post(`/auth/${mode}`, body), onSuccess: setSession });

  if (token) return <Navigate to={state?.from ?? '/'} replace />;
  return (
    <div className="mx-auto max-w-md py-6 sm:py-12">
      <h1 className="text-3xl font-bold">{isSignup ? 'Create your account' : 'Log in'}</h1>
      <p className="mt-2 text-muted">Predict overs, chat with fans and ask about the match.</p>
      <form className="panel mt-6 space-y-5 p-5 sm:p-6"
        onSubmit={(e) => { e.preventDefault(); submit.mutate(Object.fromEntries(new FormData(e.currentTarget))); }}>
        {isSignup && <Field label="Name" name="name" autoComplete="nickname" minLength={2} maxLength={40} hint="Shown in chat and on the leaderboard." />}
        <Field label="Email" name="email" type="email" autoComplete="email" />
        <Field label="Password" name="password" type="password" autoComplete={isSignup ? 'new-password' : 'current-password'} minLength={isSignup ? 8 : 1} hint={isSignup ? 'At least 8 characters.' : undefined} />
        {submit.isError && <p role="alert" className="text-sm text-wicket">{submit.error.message}</p>}
        <Button type="submit" className="w-full" disabled={submit.isPending}>{isSignup ? 'Create account' : 'Log in'}</Button>
      </form>
      <p className="mt-5 text-sm text-muted">
        {isSignup ? 'Already have an account?' : 'New here?'}{' '}
        <Link to={isSignup ? '/login' : '/signup'} state={state} className="font-semibold text-pitch hover:underline">{isSignup ? 'Log in' : 'Create an account'}</Link>
      </p>
    </div>
  );
}
