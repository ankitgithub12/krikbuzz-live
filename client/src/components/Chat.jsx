import { ArrowDown, MessagesSquare, SendHorizontal } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { LoginPrompt } from '@/components/LoginPrompt';
import { EmptyState, QueryState } from '@/components/States';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useChat, useSendMessage } from '@/hooks/queries';
import { cn } from '@/lib/utils';
import { useAuth } from '@/stores/auth';

const MAX = 280;
const time = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });

function Messages({ messages, userId }) {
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
    return <EmptyState icon={MessagesSquare} title="No messages yet">Say something about the last ball.</EmptyState>;
  }
  return (
    <div className="relative min-h-0 flex-1">
      <ol ref={list} aria-label="Messages" role="log" tabIndex={0}
        onScroll={({ currentTarget: el }) => {
          following.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
          if (following.current) setUnseen(false);
        }}
        className="h-full space-y-3 overflow-y-auto overscroll-contain p-4 sm:p-5">
        {messages.map((m) => (
          <li key={m.id} className={cn('max-w-[85%]', m.user.id === userId && 'ml-auto')}>
            <p className="mb-1 flex gap-2 text-xs text-muted">
              <span className="truncate font-semibold text-ink">{m.user.id === userId ? 'You' : m.user.name}</span>
              <time dateTime={m.createdAt} className="shrink-0">{time.format(new Date(m.createdAt))}</time>
            </p>
            <p className={cn('w-fit rounded-xl px-3 py-2 text-sm break-words', m.user.id === userId ? 'bg-pitch/15' : 'bg-raised')}>{m.text}</p>
          </li>
        ))}
      </ol>
      {unseen && (
        <Button variant="outline" onClick={toBottom} className="absolute bottom-3 left-1/2 -translate-x-1/2 bg-raised">
          <ArrowDown aria-hidden="true" /> New messages
        </Button>
      )}
    </div>
  );
}

export function Chat({ matchId, className }) {
  const user = useAuth((s) => s.user);
  const query = useChat(matchId);
  const send = useSendMessage(matchId);
  const [text, setText] = useState('');

  function submit(event) {
    event.preventDefault();
    const message = text.trim();
    if (!message || send.isPending) return;
    // Keep the text if it is refused, so it can be edited.
    send.mutate(message, { onSuccess: () => setText('') });
  }

  return (
    <section aria-label="Fan chat" className={cn('panel flex flex-col overflow-hidden', className)}>
      <div className="flex min-h-0 flex-1 flex-col">
        <QueryState query={query}>{(messages) => <Messages messages={messages} userId={user?.id} />}</QueryState>
      </div>
      <div className="border-t border-line/70 p-3 sm:p-4">
        {user ? (
          <form onSubmit={submit}>
            <div className="flex gap-2">
              <Input aria-label="Message" aria-describedby="chat-status" aria-invalid={send.isError} value={text} maxLength={MAX} autoComplete="off"
                placeholder="Message other fans" onChange={(e) => { setText(e.target.value); if (send.isError) send.reset(); }} />
              <Button type="submit" aria-label="Send message" disabled={!text.trim() || send.isPending}><SendHorizontal aria-hidden="true" /></Button>
            </div>
            <p id="chat-status" role="status" className={cn('mt-2 min-h-4 text-xs text-muted', send.isError && 'text-wicket')}>
              {send.isError ? send.error.message : send.isPending ? 'Checking your message' : text.length > MAX - 60 ? `${MAX - text.length} characters left` : ''}
            </p>
          </form>
        ) : (
          <LoginPrompt>Log in to join the chat.</LoginPrompt>
        )}
      </div>
    </section>
  );
}
