# Architecture

## Overview

```mermaid
flowchart LR
  fans["Fans' browsers<br/>React app, service worker"]
  subgraph server["App server, one or more"]
    api["REST API<br/>auth, predictions, chat, Ask"]
    live["Live delivery<br/>Socket.IO and /ws, replay"]
    engine["Match engine<br/>one ball every 2.5 s"]
    worker["Commentary worker"]
  end
  db[("PostgreSQL<br/>balls, users, picks")]
  redis[("Redis<br/>Pub/Sub, queue, rate limits, cache")]
  gemini["Gemini<br/>OpenRouter as backup"]
  push["Browser push service"]

  fans -->|HTTPS| api
  live -->|WebSocket| fans
  engine -->|store ball, row locked| db
  engine -->|publish| redis
  redis -->|every server| live
  live -->|replay missed balls| db
  api --> db
  api --> redis
  api -->|moderate, answer| gemini
  redis -->|jobs| worker
  worker -->|one line per ball| gemini
  engine -->|innings summary| gemini
  engine -->|alerts| push
  push --> fans
```

**One source of truth.** The scoreboard is recalculated from stored balls by one pure function, [cricket.js](server/src/domain/cricket.js). The browser never adds up runs.

**Sequence numbers.** Each ball locks the match row, takes `lastSeq + 1` and commits. Numbers have no gaps and commit in order. Every server can run the engine: whichever gets the lock bowls, the rest see a recent ball and skip. If one dies, the next takes over.

**Replay to live.** [matchHub.js](server/src/realtime/matchHub.js) buffers a new connection first, then reads the high-water mark, sends missed balls from PostgreSQL, flushes the buffer in order without repeats, and switches to live in the same event-loop tick. It also repairs balls that Pub/Sub lost, repeated or reordered.

**Predictions.** Submitting takes a share lock on the row the engine locks, so nothing slips in after the first ball. A unique constraint stops duplicates, and another on the score's `predictionId` makes double scoring impossible. An over cut short by the end of an innings is scored on the runs it had. One that was never bowled is not counted.

**Grounded AI.** Ask the Match computes a fact sheet, gives the model only that, and discards any reply containing a number that is not in it. Then, or when no model is available, backend logic answers. The number check cannot catch a wrong name, which relies on the prompt.

**Moderation.** Rate limit, then word filter, then the model. If no model can decide, the message is refused.

```
server/src/domain      rules, simulator, scoring, grounding (pure functions)
server/src/services    database, Redis and Gemini operations
server/src/realtime    sockets, replay, Pub/Sub
server/src/engine      the ball loop
server/src/routes      REST API
client/src             React app
load                   load tests
```

## Data model

```mermaid
erDiagram
  Match ||--o{ Innings : has
  Innings ||--o{ Ball : has
  Ball ||--o| Commentary : has
  User ||--o{ Prediction : makes
  Prediction ||--o| PredictionScore : earns
  User ||--o{ Pick : makes
  User ||--o{ ChatMessage : writes
  ChatMessage ||--o{ Reaction : gets
  Team ||--o{ Player : has
  Match ||--o{ Prediction : for
  Match ||--o{ ChatMessage : in
```

| Table | Holds | Rule the database enforces |
| --- | --- | --- |
| `Match` | The demo match, `lastSeq`, simulator state, ball speed | `lastSeq` only moves under a row lock |
| `Innings` | Game N is innings 2N-1 and 2N | One row per match and innings number |
| `Ball` | Every delivery | Unique `(matchId, seq)` |
| `Commentary` | One line per ball, marked AI or fallback | Unique `ballId` |
| `Prediction` | Runs bucket for an over | Unique `(user, match, innings, over)` |
| `PredictionScore` | Points for a scored prediction | Unique `predictionId` |
| `Pick` | The other questions (powerplay, boundary, polls) | Unique per user, kind and reference |
| `User` | Fans and admins, bcrypt password hash, mute | Unique email |
| `ChatMessage`, `Reaction` | Chat | One reaction of each kind per fan |

The full schema is [schema.prisma](server/prisma/schema.prisma).

## Trade-offs

| Chose | Over | Why, and what it costs |
| --- | --- | --- |
| A row lock on the match to number balls | A Redis counter | No gaps and commit order equals sequence order. Balls of one match are written one at a time, which is enough at one every few seconds |
| PostgreSQL for replay | A Redis stream | One source of truth. A reconnect storm reaches the database |
| Recalculating the score from balls | Stored running totals | The score cannot drift from the balls. More work per ball, so the result is cached in Redis |
| Refusing a message when moderation fails | Letting it through | Abuse cannot slip in during an outage, but chat stops when AI credit runs out |
| Commentary on a queue | Writing it before sending the ball | The feed never waits for the model; commentary arrives a moment later |
| One app serving API, sockets, worker and web | Separate services | Simple and cheap to run; they must be split to reach very large audiences |
| Socket.IO and plain WebSocket on `/ws` | One protocol | The contract works with any client. Two code paths to maintain |

**Reconnecting.** The client remembers the last `seq` it applied and connects with `since`. The
server replays from there before anything live, as described under Replay to live.

## Scaling to 100,000 fans

**The first bottleneck is outbound socket traffic, not the database.** One ball is still one write, however many fans watch. But each ball is sent to everyone, along with a score update: at an assumed 2 KB per fan per ball, 100,000 fans is about 200 MB every 2.5 seconds, or 640 Mbit/s, and Node writes to each socket on a single thread.

In the order problems would appear:

1. **Socket fan-out.** Run a separate socket tier. In the [load test](README.md#load-test) one process stayed within
   1 second at 3,000 clients and not at 5,000, so at that rate it takes about 35 processes. Fewer
   should do on server hardware, but measure that first. Redis Pub/Sub sends one message per process, not per fan. Compress, and send score changes instead of full snapshots.
2. **Reconnect storms.** A deploy makes everyone replay at once. Keep the last few hundred balls in a Redis stream so replays rarely reach PostgreSQL, and drain connections gradually. Clients already spread out their retries.
3. **Chat.** Every message goes to everyone, so its cost grows with fans squared. Split chat into rooms and send messages in batches.
4. **Prediction bursts.** Most arrive in the seconds before an over. Add PgBouncer, then accept them through a queue that records arrival time.
5. **Leaderboard.** Move ranking from SQL to a Redis sorted set, with PostgreSQL still the record.
6. **Growth.** The demo stores about 35,000 balls a day. Partition `Ball` and `Commentary` by date and archive old games.

Commentary can move out today: set `WORKER_INLINE=false` and run `npm run worker -w server`.
