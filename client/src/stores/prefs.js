import { create } from 'zustand';
import { persist } from 'zustand/middleware';

/** Choices kept on this device only. */
export const usePrefs = create(
  persist(
    (set) => ({
      followed: [],
      alerts: { reminders: false, wickets: false, ranks: false },
      setAlerts: (alerts) => set({ alerts }),
      toggleFollow: (teamId) => set((s) => ({ followed: s.followed.includes(teamId) ? s.followed.filter((id) => id !== teamId) : [...s.followed, teamId] })),
      follow: (teamId) => set((s) => (s.followed.includes(teamId) ? s : { followed: [...s.followed, teamId] })),
    }),
    { name: 'krikbuzz-prefs' },
  ),
);
