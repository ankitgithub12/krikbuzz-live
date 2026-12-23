import { Sparkles } from 'lucide-react';
import { useState } from 'react';
import { LoginPrompt } from '@/components/LoginPrompt';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { useAsk } from '@/hooks/queries';
import { useAuth } from '@/stores/auth';

const SUGGESTIONS = ['Who is the top scorer?', 'How many wickets have fallen?', 'What is the current run rate?', 'How many runs did the last over produce?', 'Who is currently batting?'];

export function AskPanel({ matchId }) {
  const user = useAuth((s) => s.user);
  const ask = useAsk(matchId);
  const [question, setQuestion] = useState('');
  const [history, setHistory] = useState([]);

  function submit(text) {
    const asked = text.trim();
    if (asked.length < 3 || ask.isPending) return;
    ask.mutate(asked, {
      onSuccess: ({ answer }) => {
        setHistory((old) => [{ id: Date.now(), question: asked, answer }, ...old].slice(0, 20));
        setQuestion('');
      },
    });
  }

  return (
    <section aria-labelledby="ask-title" className="space-y-4 p-4 sm:p-5">
      <div>
        <h2 id="ask-title" className="flex items-center gap-2 font-semibold"><Sparkles aria-hidden="true" className="size-4 text-pitch" /> Ask the Match</h2>
        <p className="mt-1 text-sm text-muted">Answers use this game's recorded balls and nothing else.</p>
      </div>
      {!user ? (
        <LoginPrompt>Log in to ask a question.</LoginPrompt>
      ) : (
        <>
          <form onSubmit={(e) => { e.preventDefault(); submit(question); }} className="flex gap-2">
            <Input aria-label="Your question" placeholder="Ask about this game" value={question} maxLength={300} onChange={(e) => setQuestion(e.target.value)} />
            <Button type="submit" disabled={question.trim().length < 3 || ask.isPending}>Ask</Button>
          </form>
          <div className="flex flex-wrap gap-2">
            {SUGGESTIONS.map((s) => (
              <button key={s} type="button" disabled={ask.isPending} onClick={() => submit(s)}
                className="min-h-10 rounded-full border border-line px-3.5 text-sm text-muted transition-colors hover:border-pitch hover:text-ink disabled:opacity-50">{s}</button>
            ))}
          </div>
        </>
      )}
      {ask.isError && <p role="alert" className="text-sm text-wicket">{ask.error.message}</p>}
      <div aria-live="polite" className="space-y-4">
        {ask.isPending && <div><p className="text-sm text-muted">{ask.variables}</p><Skeleton className="mt-2 h-5 w-72 max-w-full" /></div>}
        {history.map((h) => (
          <div key={h.id} className="border-l-2 border-pitch/60 pl-4"><p className="text-sm text-muted">{h.question}</p><p className="mt-0.5 max-w-prose text-pretty">{h.answer}</p></div>
        ))}
      </div>
    </section>
  );
}
