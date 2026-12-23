/**
 * One hub per match per server process. It owns two guarantees:
 *
 * 1. Order. Events reach connected clients exactly once and in seq order, even
 *    if Pub/Sub duplicates, reorders or drops messages. Gaps are read back from
 *    PostgreSQL before anything newer is emitted.
 * 2. Replay-to-live. A connection is buffered while missed events are read from
 *    PostgreSQL, and only goes live once it has everything the hub has emitted.
 *
 * The hub knows nothing about Socket.IO: transports pass in callbacks.
 */
export class MatchHub {
  #queue = Promise.resolve();
  #buffering = new Set();

  /**
   * @param {object} deps
   * @param {(since: number, upTo: number, limit: number) => Promise<object[]>} deps.fetchEvents
   *   stored events with since < seq <= upTo, ascending
   * @param {() => Promise<number>} deps.latestSeq highest committed seq
   * @param {(event: object) => void} deps.emitLive send to every live connection
   */
  constructor({ fetchEvents, latestSeq, emitLive, onError = () => {}, batchSize = 500, maxReplay = 5000 }) {
    Object.assign(this, { fetchEvents, latestSeq, emitLive, onError, batchSize, maxReplay });
    this.lastSeq = null;
  }

  async start() {
    this.lastSeq = await this.latestSeq();
    return this;
  }

  /** Accept a ball event from the local engine or from Pub/Sub. */
  ingest(event) {
    return this.#enqueue(async () => {
      if (event.seq <= this.lastSeq) return;
      await this.#fillTo(event.seq - 1);
      this.#emit(event);
    });
  }

  /** Emit everything stored up to `seq` that this hub has not emitted yet. */
  catchUp(seq) {
    return this.#enqueue(() => this.#fillTo(seq));
  }

  /**
   * Bring a connection up to date and hand it over to live delivery.
   *
   * @param {object} connection
   * @param {number|null} connection.since last seq the client has; null for live only
   * @param {(event: object) => void} connection.send
   * @param {() => void} connection.goLive must synchronously add it to the live audience
   * @param {() => boolean} connection.isClosed
   */
  async attach({ since, send, goLive, isClosed }) {
    const buffer = [];
    this.#buffering.add(buffer); // 1. buffer before reading anything
    try {
      const highWater = await this.latestSeq(); // 2. replay high-water mark
      let cursor = since === null ? highWater : Math.min(since, highWater);
      let replayed = 0;
      const deliver = (event) => {
        if (event.seq <= cursor) return; // 6. deduplicate
        send(event);
        cursor = event.seq;
        replayed += 1;
      };

      if (highWater - cursor > this.maxReplay) {
        cursor = highWater - this.maxReplay;
        send({ type: 'resync', fromSeq: cursor });
      }

      // 3. missed events from the database
      while (cursor < highWater && !isClosed()) {
        const batch = await this.fetchEvents(cursor, highWater, this.batchSize);
        if (batch.length === 0) break;
        batch.forEach(deliver);
      }

      // 5. flush. The hub may be behind the database (Pub/Sub still in flight);
      // going live then would repeat events, so wait until both agree.
      while (!isClosed()) {
        buffer.splice(0).forEach(deliver);
        if (this.lastSeq >= cursor) {
          goLive(); // 7. same tick as the flush, so nothing can slip between
          return { replayed, lastSeq: cursor };
        }
        await this.catchUp(cursor);
      }
      return null;
    } finally {
      this.#buffering.delete(buffer);
    }
  }

  #enqueue(task) {
    const run = this.#queue.then(task);
    this.#queue = run.catch(this.onError);
    return run;
  }

  async #fillTo(seq) {
    while (this.lastSeq < seq) {
      const batch = await this.fetchEvents(this.lastSeq, seq, this.batchSize);
      if (batch.length === 0) return;
      batch.forEach((event) => this.#emit(event));
    }
  }

  #emit(event) {
    this.lastSeq = event.seq;
    this.emitLive(event);
    for (const buffer of this.#buffering) buffer.push(event); // 4. buffer live events
  }
}
