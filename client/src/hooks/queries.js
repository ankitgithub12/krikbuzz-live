import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useAuth } from '@/stores/auth';

const matchUrl = (matchId, path) => `/matches/${matchId}/${path}`;

export const useMatches = () =>
  useQuery({ queryKey: ['matches'], queryFn: () => api.get('/matches').then((d) => d.matches), refetchInterval: 10_000 });

export const useScorecard = (matchId) =>
  useQuery({ queryKey: ['scorecard', matchId], queryFn: () => api.get(matchUrl(matchId, 'scorecard')) });

export const usePlayer = (matchId, playerId) =>
  useQuery({
    queryKey: ['player', matchId, playerId],
    queryFn: () => api.get(matchUrl(matchId, `players/${playerId}`)).then((d) => d.player),
    enabled: Boolean(playerId),
  });

export const useSquads = (matchId) =>
  useQuery({ queryKey: ['squads', matchId], queryFn: () => api.get(matchUrl(matchId, 'squads')), staleTime: Infinity });

export const useCrowd = (matchId, next) =>
  useQuery({
    queryKey: ['crowd', matchId, next?.innings, next?.over],
    queryFn: () => api.get(matchUrl(matchId, `crowd?innings=${next.innings}&over=${next.over}`)),
    enabled: Boolean(next),
    refetchInterval: 5_000,
  });

/** All games by default, or one game. */
export const useLeaderboard = (matchId, game) => {
  const userId = useAuth((s) => s.user?.id);
  return useQuery({
    queryKey: ['leaderboard', matchId, userId, game ?? 'all'],
    queryFn: () => api.get(matchUrl(matchId, game ? `leaderboard?game=${game}` : 'leaderboard')),
  });
};

export const usePredictions = (matchId) => {
  const userId = useAuth((s) => s.user?.id);
  return useQuery({
    queryKey: ['predictions', matchId, userId],
    queryFn: () => api.get(matchUrl(matchId, 'predictions')),
    enabled: Boolean(userId),
  });
};

export const useChat = (matchId) => {
  // Which reactions are mine depends on who is asking.
  const userId = useAuth((s) => s.user?.id);
  return useQuery({ queryKey: ['chat', matchId, userId], queryFn: () => api.get(matchUrl(matchId, 'chat')).then((d) => d.messages) });
};

export function useReact(matchId) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ messageId, kind }) => api.post(matchUrl(matchId, `chat/${messageId}/reactions`), { kind }),
    onSuccess: ({ reactions, mine }, { messageId }) =>
      queryClient.setQueriesData({ queryKey: ['chat', matchId] }, (old) => old?.map((m) => (m.id === messageId ? { ...m, reactions, mine } : m))),
  });
}

export const useSummaries = (matchId, inningsState) =>
  useQuery({
    queryKey: ['summaries', matchId, inningsState],
    queryFn: () => api.get(matchUrl(matchId, 'summaries')).then((d) => d.summaries),
    placeholderData: (previous) => previous,
  });

export const useOnline = (matchId) =>
  useQuery({ queryKey: ['online', matchId], queryFn: () => api.get(matchUrl(matchId, 'online')).then((d) => d.online), refetchInterval: 10_000 });

export const useQuestions = (matchId) => {
  const userId = useAuth((s) => s.user?.id);
  return useQuery({
    queryKey: ['questions', matchId, userId],
    queryFn: () => api.get(matchUrl(matchId, 'questions')).then((d) => d.questions),
    refetchInterval: 5_000,
  });
};

export function usePick(matchId) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body) => api.post(matchUrl(matchId, 'picks'), body),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['questions', matchId] }),
  });
}

export const useProviders = () => useQuery({ queryKey: ['providers'], queryFn: () => api.get('/auth/providers'), staleTime: Infinity });

export const usePushKey = () => useQuery({ queryKey: ['push-key'], queryFn: () => api.get('/push/key').then((d) => d.publicKey), staleTime: Infinity });

export function usePredict(matchId) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body) => api.post(matchUrl(matchId, 'predictions'), body),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['predictions', matchId] });
      queryClient.invalidateQueries({ queryKey: ['crowd', matchId] });
    },
  });
}

export const useSendMessage = (matchId) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body) => api.post(matchUrl(matchId, 'chat'), body),
    // The socket usually delivers it first; whichever comes second is ignored.
    onSuccess: ({ message }) =>
      queryClient.setQueriesData({ queryKey: ['chat', matchId] }, (old) =>
        !old || old.some((m) => m.id === message.id) ? old : [...old, message],
      ),
  });
};

export const useAsk = (matchId) =>
  useMutation({ mutationFn: (question) => api.post(matchUrl(matchId, 'ask'), { question }) });

export const useSimulate = (matchId) =>
  useMutation({ mutationFn: (body) => api.post(matchUrl(matchId, 'simulate'), body) });

export const useOverview = (matchId) =>
  useQuery({ queryKey: ['admin-overview', matchId], queryFn: () => api.get(`/admin/matches/${matchId}/overview`), refetchInterval: 5_000 });

export const useUsers = (search) =>
  useQuery({ queryKey: ['admin-users', search], queryFn: () => api.get('/admin/users', { params: { search } }).then((d) => d.users) });

export function useMute() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, muted }) => api.put(`/admin/users/${userId}/mute`, { muted }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin-users'] }),
  });
}

export function useRemoveMessage(matchId) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (messageId) => api.delete(`/admin/matches/${matchId}/messages/${messageId}`),
    onSuccess: (_, messageId) => queryClient.setQueriesData({ queryKey: ['chat', matchId] }, (old) => old?.filter((m) => m.id !== messageId)),
  });
}

export function useSetSpeed(matchId) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (ballIntervalMs) => api.put(`/admin/matches/${matchId}/speed`, { ballIntervalMs }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin-overview', matchId] }),
  });
}
