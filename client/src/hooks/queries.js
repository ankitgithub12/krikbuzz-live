import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useAuth } from '@/stores/auth';

const matchUrl = (matchId, path) => `/matches/${matchId}/${path}`;

export const useMatches = () =>
  useQuery({ queryKey: ['matches'], queryFn: () => api.get('/matches').then((d) => d.matches), refetchInterval: 10_000 });

export const useScorecard = (matchId) =>
  useQuery({ queryKey: ['scorecard', matchId], queryFn: () => api.get(matchUrl(matchId, 'scorecard')) });

export const useLeaderboard = (matchId) => {
  const userId = useAuth((s) => s.user?.id);
  return useQuery({ queryKey: ['leaderboard', matchId, userId], queryFn: () => api.get(matchUrl(matchId, 'leaderboard')) });
};

export const usePredictions = (matchId) => {
  const userId = useAuth((s) => s.user?.id);
  return useQuery({
    queryKey: ['predictions', matchId, userId],
    queryFn: () => api.get(matchUrl(matchId, 'predictions')),
    enabled: Boolean(userId),
  });
};

export const useChat = (matchId) =>
  useQuery({ queryKey: ['chat', matchId], queryFn: () => api.get(matchUrl(matchId, 'chat')).then((d) => d.messages) });

export function usePredict(matchId) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body) => api.post(matchUrl(matchId, 'predictions'), body),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['predictions', matchId] }),
  });
}

export const useSendMessage = (matchId) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (text) => api.post(matchUrl(matchId, 'chat'), { text }),
    // The socket usually delivers it first; whichever comes second is ignored.
    onSuccess: ({ message }) =>
      queryClient.setQueryData(['chat', matchId], (old = []) =>
        old.some((m) => m.id === message.id) ? old : [...old, message],
      ),
  });
};

export const useAsk = (matchId) =>
  useMutation({ mutationFn: (question) => api.post(matchUrl(matchId, 'ask'), { question }) });

export const useSimulate = (matchId) =>
  useMutation({ mutationFn: (body) => api.post(matchUrl(matchId, 'simulate'), body) });
