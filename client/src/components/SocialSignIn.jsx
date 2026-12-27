import { useMutation } from '@tanstack/react-query';
import { useCallback, useEffect, useRef } from 'react';
import { useProviders } from '@/hooks/queries';
import { api } from '@/lib/api';
import { useAuth } from '@/stores/auth';

const GOOGLE_SCRIPT = 'https://accounts.google.com/gsi/client';
const APPLE_SCRIPT = 'https://appleid.cdn-apple.com/appleauth/static/jsapi/appleid/1/en_US/appleid.auth.js';
const PILL = 'inline-flex h-10 w-full items-center justify-center rounded-full border border-light-outline-variant bg-light-surface-container-low px-gutter-md text-label-md enabled:hover:border-light-primary disabled:opacity-50';

function loadScript(src) {
  return new Promise((resolve, reject) => {
    let script = document.querySelector(`script[src="${src}"]`);
    if (script?.dataset.loaded) return resolve();
    if (!script) {
      script = Object.assign(document.createElement('script'), { src, async: true });
      document.head.append(script);
    }
    script.addEventListener('load', () => { script.dataset.loaded = 'true'; resolve(); });
    script.addEventListener('error', () => reject(new Error('blocked')));
  });
}

/** Google draws its own button, so give it a place to do that. */
function GoogleButton({ clientId, onToken }) {
  const box = useRef(null);
  useEffect(() => {
    let gone = false;
    loadScript(GOOGLE_SCRIPT).then(() => {
      if (gone) return;
      window.google.accounts.id.initialize({ client_id: clientId, callback: ({ credential }) => onToken('google', credential) });
      window.google.accounts.id.renderButton(box.current, { theme: 'outline', shape: 'pill', text: 'continue_with', width: box.current.clientWidth });
    }).catch(() => {});
    return () => { gone = true; };
  }, [clientId, onToken]);
  return <div ref={box} className="flex min-h-10 justify-center" />;
}

async function appleSignIn(clientId, onToken) {
  await loadScript(APPLE_SCRIPT);
  window.AppleID.auth.init({ clientId, scope: 'name email', redirectURI: `${window.location.origin}/login`, usePopup: true });
  // Rejects when the popup is closed, which needs no message.
  const result = await window.AppleID.auth.signIn().catch(() => null);
  if (result) onToken('apple', result.authorization.id_token);
}

export function SocialSignIn() {
  const providers = useProviders().data;
  const setSession = useAuth((s) => s.setSession);
  const submit = useMutation({ mutationFn: (body) => api.post('/auth/oauth', body), onSuccess: setSession });
  const { mutate } = submit;
  const onToken = useCallback((provider, idToken) => mutate({ provider, idToken }), [mutate]);
  const missing = providers && [!providers.google && 'Google', !providers.apple && 'Apple'].filter(Boolean);

  return (
    <div className="flex flex-col gap-gutter-md">
      <div className="flex items-center gap-gutter-md">
        <span aria-hidden="true" className="h-px flex-1 bg-light-outline-variant" />
        <span className="text-label-sm text-light-on-surface-variant">or continue with</span>
        <span aria-hidden="true" className="h-px flex-1 bg-light-outline-variant" />
      </div>
      <div className="grid grid-cols-2 gap-gutter-sm">
        {providers?.google ? <GoogleButton clientId={providers.google} onToken={onToken} /> : <button type="button" disabled className={PILL}>Google</button>}
        <button type="button" disabled={!providers?.apple} className={PILL} onClick={() => appleSignIn(providers.apple, onToken).catch(() => {})}>Apple</button>
      </div>
      {missing?.length > 0 && <p className="text-center text-body-sm text-light-on-surface-variant">{missing.join(' and ')} sign-in is not set up on this server yet.</p>}
      {submit.isError && <p role="alert" className="text-body-sm text-light-error">{submit.error.message}</p>}
    </div>
  );
}
