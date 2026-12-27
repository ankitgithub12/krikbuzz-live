import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router';
import { Accent } from '@/components/Card';
import { BrandMark, Icon } from '@/components/Layout';
import { SocialSignIn } from '@/components/SocialSignIn';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { api } from '@/lib/api';
import { cn } from '@/lib/utils';
import { useAuth } from '@/stores/auth';
import { useMatch } from '@/stores/match';
import { usePrefs } from '@/stores/prefs';

const Field = ({ label, hint, children, ...props }) => (
  <label className="flex flex-col gap-gutter-xs">
    <span className="text-label-md">{label}</span>
    <span className="relative flex items-center">
      <Input required {...props} />
      {children}
    </span>
    {hint && <span className="text-body-sm text-light-on-surface-variant">{hint}</span>}
  </label>
);

const TAB = 'flex min-h-12 items-center justify-center rounded-full px-gutter-md text-label-lg text-light-on-surface-variant aria-[current=page]:bg-light-primary aria-[current=page]:text-light-on-primary';

export function AuthPage({ mode }) {
  const isSignup = mode === 'signup';
  const { state } = useLocation();
  const { token, setSession } = useAuth();
  const teams = useMatch((s) => s.snapshot?.teams);
  const game = useMatch((s) => s.snapshot?.game);
  const follow = usePrefs((s) => s.follow);
  const [dugout, setDugout] = useState(null);
  const [reveal, setReveal] = useState(false);
  const submit = useMutation({
    mutationFn: (body) => api.post(`/auth/${mode}`, body),
    onSuccess: (session) => {
      if (isSignup && dugout) follow(dugout);
      setSession(session);
    },
  });

  if (token) return <Navigate to={state?.from ?? '/'} replace />;
  return (
    <section aria-labelledby="auth-title" className="relative mx-auto flex w-full max-w-md animate-enter flex-col gap-gutter-lg overflow-hidden rounded-xl border border-light-outline-variant bg-light-surface-container-lowest p-gutter-lg shadow-lg sm:my-gutter-lg sm:p-gutter-xl">
      <Accent />
      <header className="flex items-start justify-between gap-gutter-md">
        <div className="flex items-center gap-gutter-sm">
          <BrandMark />
          <div className="flex flex-col">
            <h1 id="auth-title" className="font-headline text-headline-md">{isSignup ? 'Join Krikbuzz Live' : 'Welcome back'}</h1>
            <span className="text-body-sm text-light-on-surface-variant">Lock over picks and climb the {game ? `Game ${game} ` : ''}ranks</span>
          </div>
        </div>
        <Link to="/" aria-label="Close" className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-light-surface-container-low text-light-on-surface-variant hover:bg-light-surface-container">
          <Icon name="close" className="text-title-md" />
        </Link>
      </header>

      <nav aria-label="Authentication mode" className="grid grid-cols-2 gap-gutter-xs rounded-full border border-light-outline-variant bg-light-surface-container-low p-gutter-xs">
        {[['/login', 'Log in', !isSignup], ['/signup', 'Create account', isSignup]].map(([to, label, current]) => (
          <Link key={to} to={to} state={state} replace aria-current={current ? 'page' : undefined} className={TAB} onClick={() => submit.reset()}>{label}</Link>
        ))}
      </nav>

      <form key={mode} className="flex flex-col gap-gutter-md"
        onSubmit={(e) => { e.preventDefault(); submit.mutate(Object.fromEntries(new FormData(e.currentTarget))); }}>
        {isSignup && <Field label="Predictor handle" name="name" autoComplete="nickname" minLength={2} maxLength={40} hint="Shown in chat and on the leaderboard." />}
        <Field label="Email address" name="email" type="email" autoComplete="email" />
        <Field label="Password" name="password" type={reveal ? 'text' : 'password'} className="pr-11" autoComplete={isSignup ? 'new-password' : 'current-password'}
          minLength={isSignup ? 8 : 1} hint={isSignup ? 'At least 8 characters.' : undefined}>
          <button type="button" aria-label={reveal ? 'Hide password' : 'Show password'} onClick={() => setReveal(!reveal)}
            className="absolute right-1.5 inline-flex size-8 items-center justify-center rounded-full text-light-on-surface-variant hover:text-light-on-surface">
            <Icon name={reveal ? 'visibility_off' : 'visibility'} className="text-title-md" />
          </button>
        </Field>

        {isSignup && teams && (
          <div role="group" aria-label="Pick your dugout" className="flex flex-col gap-gutter-xs">
            <span className="text-label-md">Pick your dugout</span>
            <div className="grid grid-cols-2 gap-gutter-sm">
              {teams.map((team, i) => (
                <button key={team.id} type="button" aria-pressed={dugout === team.id} onClick={() => setDugout(dugout === team.id ? null : team.id)}
                  className="flex items-center gap-gutter-xs rounded-md border border-light-outline-variant bg-light-surface-container-low px-gutter-md py-gutter-sm text-label-md aria-pressed:border-light-primary aria-pressed:bg-light-surface-variant aria-pressed:text-light-primary">
                  <span aria-hidden="true" className={cn('size-2.5 shrink-0 rounded-full', i ? 'bg-light-tertiary' : 'bg-light-secondary')} />{team.name}
                </button>
              ))}
            </div>
          </div>
        )}

        {!isSignup && <Link to="/forgot-password" className="self-end text-label-sm text-light-primary hover:underline">Forgot password?</Link>}
        {submit.isError && <p role="alert" className="text-body-sm text-light-error">{submit.error.message}</p>}
        <Button type="submit" className="w-full" disabled={submit.isPending}>{isSignup ? 'Create account' : 'Log in & continue'}</Button>
      </form>
      <SocialSignIn />
    </section>
  );
}
