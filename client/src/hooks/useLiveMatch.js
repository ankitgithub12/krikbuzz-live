import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { io } from 'socket.io-client';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { plural } from '@/lib/utils';
import { useAuth } from '@/stores/auth';
import { useMatch } from '@/stores/match';

/** Balls shown when the page opens. They arrive through the same replay as missed balls. */
const HISTORY = 40;

/** Keeps the match store in step with the server. Mounted once, in the layout. */
export function useLiveMatch(matchId) {
  const token = useAuth((state) => state.token);
  const queryClient = useQueryClient();

  useEffect(() => {
    const store = useMatch.getState();
    const keys = (name) => ({ queryKey: [name, matchId] });
    let retry;
    let closed = false;

    const socket = io({
      path: '/ws',
      autoConnect: false,
      query: { matchId },
      reconnectionDelay: 500,
      reconnectionDelayMax: 3000,
      // WebSocket first; long polling only where a network blocks it.
      transports: ['websocket', 'polling'],
      tryAllTransports: true,
      // Called on every attempt, so `since` is always the last ball we have.
      auth: (send) => send({ matchId, since: useMatch.getState().lastSeq, token }),
    });

    async function begin() {
      try {
        const { match } = await api.get(`/matches/${matchId}`);
        if (closed) return;
        store.applySnapshot(match);
        if (useMatch.getState().lastSeq === null) store.startFrom(Math.max(0, match.lastSeq - HISTORY));
        socket.connect();
      } catch {
        if (closed) return;
        store.setConnection('reconnecting');
        retry = setTimeout(begin, 3000);
      }
    }

    socket.on('ready', ({ lastSeq }) => {
      if (lastSeq < useMatch.getState().lastSeq) {
        // The server's match was reset. Drop what we have and start again.
        store.reset();
        socket.disconnect();
        begin();
        return;
      }
      store.setConnection('live');
      // Chat, tables and commentary are not replayed, so fetch what we may have missed.
      for (const name of ['chat', 'leaderboard', 'scorecard', 'predictions', 'questions', 'summaries']) queryClient.invalidateQueries(keys(name));
    });
    socket.on('disconnect', () => !closed && store.setConnection('reconnecting'));
    socket.on('connect_error', () => {
      store.setConnection('reconnecting');
      // Socket.IO does not retry when the server itself refuses the handshake.
      if (!socket.active && !closed) retry = setTimeout(() => socket.connect(), 3000);
    });
    socket.on('resync', ({ fromSeq }) => store.startFrom(fromSeq));

    socket.on('ball', store.applyBall);
    socket.on('score', ({ snapshot }) => {
      store.applySnapshot(snapshot);
      // Only refetches while a scorecard or chart is open.
      queryClient.invalidateQueries(keys('scorecard'));
    });
    socket.on('commentary', store.applyCommentary);
    socket.on('chat', ({ message }) =>
      queryClient.setQueriesData({ queryKey: ['chat', matchId] }, (old) =>
        !old || old.some((m) => m.id === message.id) ? old : [...old, message].slice(-200),
      ),
    );
    socket.on('chat-removed', ({ messageId }) =>
      queryClient.setQueriesData({ queryKey: ['chat', matchId] }, (old) => old?.filter((m) => m.id !== messageId)),
    );
    socket.on('summary', () => queryClient.invalidateQueries(keys('summaries')));
    socket.on('reaction', ({ messageId, reactions }) =>
      // Counts only: which ones are mine does not change when someone else reacts.
      queryClient.setQueriesData({ queryKey: ['chat', matchId] }, (old) =>
        old?.map((m) => (m.id === messageId ? { ...m, reactions } : m)),
      ),
    );
    socket.on('leaderboard', () => queryClient.invalidateQueries(keys('leaderboard')));
    socket.on('prediction', ({ over, points, actualRuns }) => {
      queryClient.invalidateQueries(keys('predictions'));
      queryClient.invalidateQueries(keys('questions'));
      const outcome = `Over ${over} went for ${plural(actualRuns, 'run')}.`;
      if (points > 0) toast.success(`You scored ${plural(points, 'point')}. ${outcome}`);
      else toast(`No points this time. ${outcome}`);
    });

    begin();
    return () => {
      closed = true;
      clearTimeout(retry);
      socket.disconnect();
    };
  }, [matchId, token, queryClient]);
}
