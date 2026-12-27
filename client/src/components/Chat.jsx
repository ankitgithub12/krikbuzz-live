import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { Icon } from '@/components/Layout';
import { QueryState } from '@/components/States';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useChat, useReact, useSendMessage } from '@/hooks/queries';
import { cn, initials } from '@/lib/utils';
import { useAuth } from '@/stores/auth';
import { useMatch } from '@/stores/match';
import { usePrefs } from '@/stores/prefs';

const MAX = 280;
const time = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });
const AVATARS = ['bg-light-secondary text-light-on-secondary', 'bg-light-tertiary text-light-on-tertiary', 'bg-light-surface-variant text-light-primary', 'bg-light-surface-container-highest text-light-on-surface'];
/** The same fan always gets the same colour. */
const avatar = (id) => AVATARS[[...id].reduce((sum, c) => sum + c.charCodeAt(0), 0) % AVATARS.length];

const REACTIONS = [['fire', 'local_fire_department', 'Fire'], ['like', 'thumb_up', 'Like'], ['cricket', 'sports_cricket', 'Great cricket']];

function Reactions({ message, matchId, signedIn }) {
  const react = useReact(matchId);
  return (
    <div className="flex flex-wrap gap-gutter-sm pt-gutter-xs">
      {REACTIONS.map(([kind, icon, label]) => {
        const count = message.reactions?.[kind] ?? 0;
        return (
          <button key={kind} type="button" aria-label={`${label}, ${count}`} aria-pressed={message.mine?.includes(kind) ?? false}
            disabled={!signedIn || react.isPending} onClick={() => react.mutate({ messageId: message.id, kind })}
            className="inline-flex items-center gap-gutter-xs rounded-full border border-light-outline-variant/60 bg-light-surface-container-lowest px-gutter-sm py-gutter-xs text-light-on-surface-variant enabled:hover:border-light-primary aria-pressed:border-light-primary aria-pressed:text-light-primary">
            <Icon name={icon} className="text-label-md" />
            <span className="font-mono text-mono-sm tabular-nums">{count}</span>
          </button>
        );
      })}
    </div>
  );
}

function Messages({ messages, userId, matchId, teams }) {
  const list = useRef(null);
  /** Follow new messages only while the reader is at the bottom. */
  const following = useRef(true);
  const [unseen, setUnseen] = useState(false);
  const newest = messages.at(-1)?.id;

  const toBottom = () => {
    list.current.scrollTop = list.current.scrollHeight;
  };
  useEffect(() => {
    if (!list.current) return;
    if (following.current) toBottom();
    else setUnseen(true);
  }, [newest]);

  if (messages.length === 0) {
    return <p className="py-section text-center text-body-md text-light-on-surface-variant">No messages yet. Say something about the last ball.</p>;
  }
  return (
    <div className="relative">
      <ol ref={list} aria-label="Messages" role="log" tabIndex={0}
        onScroll={({ currentTarget: el }) => {
          following.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
          if (following.current) setUnseen(false);
        }}
        className="flex max-h-[28rem] flex-col gap-gutter-sm overflow-y-auto overscroll-contain">
        {messages.map((m) => (
          <li key={m.id} className={cn('flex items-start gap-gutter-sm rounded-md px-gutter-md py-gutter-sm',
            m.user.id === userId ? 'border border-light-primary/20 bg-light-surface-variant/40' : 'bg-light-surface-container-low')}>
            <span aria-hidden="true" className={cn('inline-flex size-8 shrink-0 items-center justify-center rounded-full font-headline text-label-sm', avatar(m.user.id))}>{initials(m.user.name)}</span>
            <div className="flex min-w-0 flex-1 flex-col gap-gutter-xs">
              <p className="flex items-center justify-between gap-gutter-sm">
                <span className="flex min-w-0 items-center gap-gutter-xs">
                  <span className="truncate font-title text-title-md">{m.user.id === userId ? 'You' : m.user.name}</span>
                  {teams.filter((t) => t.id === m.teamId).map((t) => (
                    <span key={t.id} className="shrink-0 rounded-full bg-light-secondary-container/40 px-gutter-sm py-gutter-xs text-label-sm text-light-on-secondary-container">{initials(t.name)}</span>
                  ))}
                </span>
                <time dateTime={m.createdAt} className="shrink-0 font-mono text-mono-sm text-light-on-surface-variant tabular-nums">{time.format(new Date(m.createdAt))}</time>
              </p>
              <p className="text-body-md break-words">{m.text}</p>
              <Reactions message={m} matchId={matchId} signedIn={Boolean(userId)} />
            </div>
          </li>
        ))}
      </ol>
      {unseen && (
        <Button variant="outline" onClick={toBottom} className="absolute bottom-2 left-1/2 -translate-x-1/2 bg-light-surface-container-lowest">
          <Icon name="arrow_downward" /> New messages
        </Button>
      )}
    </div>
  );
}

/** `room` is a team id for that side's dugout, or null for everyone. */
export function Chat({ matchId, game, room }) {
  const { pathname } = useLocation();
  const user = useAuth((s) => s.user);
  const query = useChat(matchId);
  const send = useSendMessage(matchId);
  const [text, setText] = useState('');
  const teams = useMatch((s) => s.snapshot?.teams) ?? [];
  const followed = usePrefs((s) => s.followed);
  // In a dugout you post for that side; otherwise for the team you follow.
  const teamId = room ?? teams.find((t) => followed.includes(t.id))?.id ?? null;

  function submit(event) {
    event.preventDefault();
    const message = text.trim();
    if (!message || send.isPending) return;
    // Keep the text if it is refused, so it can be edited.
    send.mutate({ text: message, teamId }, { onSuccess: () => setText('') });
  }

  return (
    <>
      <QueryState query={query}>
        {(messages) => <Messages messages={room ? messages.filter((m) => m.teamId === room) : messages} userId={user?.id} matchId={matchId} teams={teams} />}
      </QueryState>
      <div className="border-t border-light-outline-variant/60 pt-gutter-sm">
        {user ? (
          <form onSubmit={submit}>
            <div className="flex gap-gutter-sm">
              <Input aria-label="Message" aria-describedby="chat-status" aria-invalid={send.isError} value={text} maxLength={MAX} autoComplete="off" className="rounded-full"
                placeholder={game ? `Join the Game ${game} banter` : 'Message other fans'} onChange={(e) => { setText(e.target.value); if (send.isError) send.reset(); }} />
              <Button type="submit" className="shrink-0" disabled={!text.trim() || send.isPending}>Send <Icon name="send" /></Button>
            </div>
            <p id="chat-status" role="status" className={cn('mt-gutter-sm min-h-5 text-body-sm text-light-on-surface-variant', send.isError && 'text-light-error')}>
              {send.isError ? send.error.message : send.isPending ? 'Checking your message' : text.length > MAX - 60 ? `${MAX - text.length} characters left` : ''}
            </p>
          </form>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-gutter-md">
            <p className="text-body-md text-light-on-surface-variant">Log in to join the chat.</p>
            <Button asChild><Link to="/login" state={{ from: pathname }}>Log in</Link></Button>
          </div>
        )}
      </div>
    </>
  );
}
