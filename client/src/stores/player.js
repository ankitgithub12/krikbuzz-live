import { create } from 'zustand';

/** Which player's profile is open, if any. */
export const usePlayerModal = create((set) => ({
  playerId: null,
  open: (playerId) => set({ playerId }),
  close: () => set({ playerId: null }),
}));
