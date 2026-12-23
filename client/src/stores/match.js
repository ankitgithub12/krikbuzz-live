import { create } from 'zustand';

const KEEP_BALLS = 150;

const initial = {
  /** 'connecting' | 'live' | 'reconnecting' */
  connection: 'connecting',
  snapshot: null,
  /** Newest last, always in seq order without repeats. */
  balls: [],
  lastSeq: null,
};

/**
 * Live match state. The server sends the score; this store never adds runs.
 */
export const useMatch = create((set) => ({
  ...initial,
  reset: () => set(initial),
  setConnection: (connection) => set({ connection }),

  /** Start from `seq`; the socket then replays everything after it. */
  startFrom: (seq) => set({ lastSeq: seq, balls: [] }),

  applyBall: (event) =>
    set((state) =>
      state.lastSeq !== null && event.seq <= state.lastSeq
        ? state
        : { lastSeq: event.seq, balls: [...state.balls, event].slice(-KEEP_BALLS) },
    ),

  applyCommentary: ({ seq, text, source }) =>
    set((state) => ({
      balls: state.balls.map((ball) => (ball.seq === seq ? { ...ball, commentary: { text, source } } : ball)),
    })),

  /** Ignore a snapshot older than the one on screen. */
  applySnapshot: (snapshot) =>
    set((state) => (state.snapshot && snapshot.lastSeq < state.snapshot.lastSeq ? state : { snapshot })),
}));
