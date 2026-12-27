import * as TabsPrimitive from '@radix-ui/react-tabs';
import { useState } from 'react';
import { toast } from 'sonner';
import { AdminControls } from '@/components/AdminControls';
import { Card, CardTitle } from '@/components/Card';
import { EmptyState, QueryState } from '@/components/States';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useChat, useMute, useOverview, useRemoveMessage, useSetSpeed, useUsers } from '@/hooks/queries';
import { cn, DEMO_MATCH_ID, plural } from '@/lib/utils';
import { useAuth } from '@/stores/auth';

const TABS = [['overview', 'Overview'], ['chat', 'Chat'], ['users', 'Users'], ['match', 'Match']];
const SPEEDS = [[1000, 'Every second'], [2000, 'Every 2 seconds'], [2500, 'Every 2.5 seconds'], [3000, 'Every 3 seconds']];
const CHAT = {
  ok: ['Messages are being checked by AI.', false],
  refusing: ['Chat is refusing messages: no AI provider is answering. Check your credit or daily limit.', true],
  'filter-only': ['AI is unreachable, so only the word filter is checking messages.', true],
  unknown: ['No message has needed the AI since the server started.', false],
};
const PROVIDERS = { gemini: 'Gemini', openrouter: 'OpenRouter (backup)' };

const notify = (done) => ({ onSuccess: () => toast.success(done), onError: (e) => toast.error(e.message) });

function Overview() {
  const query = useOverview(DEMO_MATCH_ID);
  return (
    <QueryState query={query}>
      {(data) => {
        const [message, warning] = CHAT[data.chat];
        return (
          <div className="flex flex-col gap-gutter-lg">
            <dl className="grid grid-cols-2 gap-gutter-md lg:grid-cols-4">
              {[['Fans signed up', data.fans], ['Online now', data.online], ['Chat messages', data.messages], ['Predictions', data.predictions]].map(([label, value]) => (
                <div key={label} className="rounded-lg border border-light-outline-variant bg-light-surface-container-lowest p-gutter-md shadow-sm">
                  <dt className="text-label-sm text-light-on-surface-variant">{label}</dt>
                  <dd className="font-headline text-headline-md tabular-nums">{value}</dd>
                </div>
              ))}
            </dl>
            <Card aria-label="AI status">
              <CardTitle>AI status</CardTitle>
              <p role={warning ? 'alert' : undefined} className={cn('text-body-md', warning && 'text-light-error')}>{message}</p>
              <p className="text-body-sm text-light-on-surface-variant">Latest answer from: {PROVIDERS[data.answeredBy] ?? 'none yet'}.</p>
            </Card>
          </div>
        );
      }}
    </QueryState>
  );
}

function Moderation() {
  const query = useChat(DEMO_MATCH_ID);
  const remove = useRemoveMessage(DEMO_MATCH_ID);
  const mute = useMute();
  return (
    <Card aria-label="Chat messages">
      <CardTitle>Newest messages first</CardTitle>
      <QueryState query={query}>
        {(messages) => messages.length === 0 ? <EmptyState title="No messages yet" /> : (
          <ul className="divide-y divide-light-outline-variant/60">
            {[...messages].reverse().map((m) => (
              <li key={m.id} className="flex flex-wrap items-center justify-between gap-gutter-sm py-gutter-sm">
                <div className="min-w-0">
                  <p className="text-label-md">{m.user.name}</p>
                  <p className="text-body-md break-words">{m.text}</p>
                </div>
                <div className="flex gap-gutter-sm">
                  <Button variant="outline" disabled={mute.isPending} aria-label={`Mute ${m.user.name}`}
                    onClick={() => mute.mutate({ userId: m.user.id, muted: true }, notify(`${m.user.name} can no longer chat`))}>Mute fan</Button>
                  <Button variant="outline" disabled={remove.isPending} aria-label={`Delete message from ${m.user.name}`}
                    onClick={() => window.confirm('Delete this message for everyone?') && remove.mutate(m.id, notify('Message deleted'))}>Delete</Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </QueryState>
    </Card>
  );
}

function Users() {
  const [search, setSearch] = useState('');
  const query = useUsers(search.trim());
  const mute = useMute();
  return (
    <Card aria-label="Users">
      <CardTitle>Users</CardTitle>
      <Input type="search" aria-label="Search by name or full email" placeholder="Search by name or full email" value={search} maxLength={100} onChange={(e) => setSearch(e.target.value)} />
      <QueryState query={query}>
        {(users) => users.length === 0 ? <EmptyState title="Nobody matches that" /> : (
          <>
            <ul className="divide-y divide-light-outline-variant/60">
              {users.map((u) => (
                <li key={u.id} className="flex flex-wrap items-center justify-between gap-gutter-sm py-gutter-sm">
                  <div className="min-w-0">
                    <p className="text-label-lg">{u.name}{u.muted && <span className="ml-2 rounded-full bg-light-surface-variant px-gutter-sm py-gutter-xs text-label-sm">Muted</span>}</p>
                    <p className="text-body-sm break-all text-light-on-surface-variant">{u.email} • {u.role === 'ADMIN' ? 'Admin' : 'Fan'}</p>
                  </div>
                  {u.role !== 'ADMIN' && (
                    <Button variant="outline" disabled={mute.isPending} aria-label={`${u.muted ? 'Unmute' : 'Mute'} ${u.name}`}
                      onClick={() => mute.mutate({ userId: u.id, muted: !u.muted }, notify(u.muted ? `${u.name} can chat again` : `${u.name} can no longer chat`))}>
                      {u.muted ? 'Unmute' : 'Mute'}
                    </Button>
                  )}
                </li>
              ))}
            </ul>
            <p className="text-body-sm text-light-on-surface-variant">Showing {plural(users.length, 'user')}, newest first, 50 at most.</p>
          </>
        )}
      </QueryState>
    </Card>
  );
}

function MatchSettings() {
  const overview = useOverview(DEMO_MATCH_ID);
  const speed = useSetSpeed(DEMO_MATCH_ID);
  const current = overview.data?.ballIntervalMs;
  return (
    <div className="flex flex-col gap-gutter-lg">
      <AdminControls matchId={DEMO_MATCH_ID} />
      <Card aria-label="Ball speed">
        <CardTitle>Ball speed</CardTitle>
        <label htmlFor="speed" className="text-body-md">How often a ball is bowled</label>
        <select id="speed" value={current ?? ''} disabled={!current || speed.isPending}
          onChange={(e) => speed.mutate(Number(e.target.value), notify('Ball speed changed'))}
          className="h-11 max-w-xs rounded-xl border border-line bg-night px-3 text-sm">
          {current && !SPEEDS.some(([ms]) => ms === current) && <option value={current}>Every {current / 1000} seconds</option>}
          {SPEEDS.map(([ms, label]) => <option key={ms} value={ms}>{label}</option>)}
        </select>
      </Card>
    </div>
  );
}

/** Hidden from fans for tidiness only. The server checks the role on every request. */
export function AdminPage() {
  const role = useAuth((s) => s.user?.role);
  if (role !== 'ADMIN') return <EmptyState title="Admins only">Log in with an admin account to use this page.</EmptyState>;
  return (
    <TabsPrimitive.Root defaultValue="overview" className="flex flex-col gap-gutter-lg">
      <div className="flex flex-wrap items-center justify-between gap-gutter-md">
        <h1 className="font-headline text-headline-md">Admin</h1>
        <TabsPrimitive.List aria-label="Admin sections" className="flex max-w-full gap-gutter-xs overflow-x-auto">
          {TABS.map(([value, label]) => (
            <TabsPrimitive.Trigger key={value} value={value}
              className="min-h-11 rounded-full bg-light-surface-container-low px-gutter-md text-label-lg whitespace-nowrap text-light-on-surface-variant data-[state=active]:bg-light-primary data-[state=active]:text-light-on-primary">
              {label}
            </TabsPrimitive.Trigger>
          ))}
        </TabsPrimitive.List>
      </div>
      <TabsPrimitive.Content value="overview"><Overview /></TabsPrimitive.Content>
      <TabsPrimitive.Content value="chat"><Moderation /></TabsPrimitive.Content>
      <TabsPrimitive.Content value="users"><Users /></TabsPrimitive.Content>
      <TabsPrimitive.Content value="match"><MatchSettings /></TabsPrimitive.Content>
    </TabsPrimitive.Root>
  );
}
