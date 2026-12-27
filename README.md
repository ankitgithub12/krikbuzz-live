# Krikbuzz Live

A real-time cricket match centre: ball-by-ball scores, over predictions, a live leaderboard, moderated fan chat, AI commentary and an assistant that answers questions from recorded match data.

A demo match with the ID `demo` runs forever, with a new ball every 2.5 seconds. Its teams and players are fictional.

## Screenshots

**Home: live score, next-over question and leaderboard**

![Home: live score, next-over question and leaderboard](docs/screenshots/home.png)

**Match centre with ball-by-ball commentary**

![Match centre with ball-by-ball commentary](docs/screenshots/match.png)

**Total, runs per over and run rate**

![Total, runs per over and run rate](docs/screenshots/charts.png)

**Over predictions**

![Over predictions](docs/screenshots/predictions.png)

**Leaderboard**

![Leaderboard](docs/screenshots/leaderboard.png)

**Fan chat with dugouts and reactions**

![Fan chat with dugouts and reactions](docs/screenshots/chat.png)

**Ask the Match, including a question it refuses**

![Ask the Match, including a question it refuses](docs/screenshots/ask.png)

**On a phone**

<img src="docs/screenshots/mobile.png" alt="Home page on a phone" width="300">

## Run it locally

You need Node.js 22 or newer and Docker.

```bash
npm install
cp .env.example .env      # then set JWT_SECRET, ADMIN_PASSWORD and GEMINI_API_KEY
npm run setup             # starts PostgreSQL and Redis, migrates, seeds
npm run dev               # web on http://localhost:5173, API on http://localhost:4000
```

PostgreSQL uses port 5434 and Redis 6381, to stay clear of other local installs.

To control the simulator, log in with `ADMIN_EMAIL` and `ADMIN_PASSWORD` and open the match centre.

### Configuration

Every setting is described in [.env.example](.env.example). The server refuses to start with an invalid one.

| Without a `GEMINI_API_KEY` | What happens |
| --- | --- |
| Commentary | Every ball gets a rule-based line |
| Ask the Match | Common questions are answered by backend logic, others get "cannot answer" |
| Chat | Messages are refused with 503, because they cannot be moderated |

**Backup provider.** Set `OPENROUTER_API_KEY` and, whenever Gemini fails (no credit, quota, outage or no key), moderation, Ask, commentary and summaries go to `OPENROUTER_MODEL` on [OpenRouter](https://openrouter.ai) instead. The same checks apply to its replies. A message Gemini's safety filter refuses is not passed on. Chat text and match facts are then sent to OpenRouter as well as Google.

Set `MODERATION_REQUIRED=false` to fall back to the built-in word filter when Gemini is unavailable. Don't use that in public.

A ball every 2.5 seconds is about 24 commentary requests a minute, which can exceed a free Gemini quota. Balls over the limit get rule-based lines. Commentary uses its own model so it does not use up the chat moderation quota. If the main model fails or is slow, moderation and Ask try the commentary model, twice, within the same `GEMINI_TIMEOUT_MS`.

## Test it

```bash
npm test                  # needs PostgreSQL and Redis running (npm run infra:up)
npm run lint
npm run load:sockets      # 50 Socket.IO clients against a running server
docker run --rm -i -e BASE_URL=http://host.docker.internal:4000 \
  grafana/k6:0.54.0 run - < load/match.k6.js    # 50 plain WebSocket clients and REST traffic
```

Server tests use real PostgreSQL (a separate `krikbuzz_test` database) and Redis. Only Gemini is replaced, by a local HTTP server that speaks its wire format, so the real SDK and error handling are exercised.

Both load tests fail unless every client gets every ball, in order, within one second. Use `BASE_URL` to run them against a deployment.

## API

Errors look like `{"error": {"code": "...", "message": "..."}}`. "Fan" means a `Authorization: Bearer <token>` header is required.

| Endpoint | Access | Notes |
| --- | --- | --- |
| `GET /api/health` | Public | `{"status":"ok"}` |
| `GET /api/ready` | Public | Checks PostgreSQL and Redis |
| `POST /api/auth/signup`, `/login` | Public | `{token, user}` |
| `GET /api/auth/me`, `POST /api/auth/logout` | Fan | Logout revokes the token |
| `GET /api/auth/providers` | Public | Which sign-in buttons and password reset are set up |
| `POST /api/auth/forgot`, `/reset` | Public | Single-use link, 30 minutes. A reset ends older sessions |
| `POST /api/auth/oauth` | Public | `{provider: "google" \| "apple", idToken}` |
| `GET /api/matches/:id/questions`, `POST /:id/picks` | Public / Fan | Powerplay, boundary, winner and batter questions |
| `POST /api/matches/:id/chat/:messageId/reactions` | Fan | `{kind: "fire" \| "like" \| "cricket"}`, toggles |
| `GET /api/matches/:id/summaries` | Public | Last two finished innings. AI-written, or from the scorecard if the model is unavailable |
| `GET /api/matches/:id/online` | Public | Connections watching, across instances |
| `GET /api/push/key`, `POST /subscribe`, `/unsubscribe`, `/latest` | Mixed | Web Push alerts |
| `GET /api/matches`, `/:id`, `/:id/scorecard` | Public | |
| `GET /api/matches/:id/squads`, `/:id/players/:playerId` | Public | Player figures come from recorded balls |
| `GET /api/matches/:id/crowd?innings=&over=` | Public | How many fans picked each range |
| `GET /api/matches/:id/balls?since=105` | Public | `{balls}`, oldest first, up to 1000. If `X-Has-More` is `true`, ask again from the last `seq`. Without `since`: the latest balls |
| `GET /api/matches/:id/commentary` | Public | Newest first, page with `before` |
| `POST /api/matches/:id/predictions` | Fan | 409 if locked or already predicted |
| `GET /api/matches/:id/predictions` | Fan | Your history and totals |
| `GET /api/matches/:id/leaderboard?game=` | Public | All games, or one game. Adds your own rank when logged in |
| `GET /api/matches/:id/chat` | Public | |
| `POST /api/matches/:id/chat` | Fan | 422 blocked, 429 rate limited, 503 cannot be moderated |
| `POST /api/matches/:id/ask` | Fan | `{answer}` |
| `GET /api/admin/matches/:id/overview`, `GET /api/admin/users?search=` | Admin | Counts, AI status, and users |
| `PUT /api/admin/users/:id/mute`, `DELETE /api/admin/matches/:id/messages/:messageId` | Admin | `{muted}`; delete a chat message for everyone |
| `PUT /api/admin/matches/:id/speed` | Admin | `{ballIntervalMs}`, 1000 to 10000, or null for the default |
| `POST /api/matches/:id/simulate` | Admin | `{"action": "start" \| "pause" \| "restart" \| "bowl", "outcome": "SIX"}`. No body means start. `restart` ends the game and begins the next, keeping all history |

**Numbering.** `over` starts at 1, so the fifth over is `5`, and `overs` holds cricket notation such as `"4.3"`. Innings numbers keep counting as the demo loops: game N is innings 2N-1 and 2N. That is what keeps "one prediction per innings and over" true forever.

**Runs.** `runs` are off the bat, `extras` are not, and `totalRuns` is both.

### Live connection

`/ws?matchId=demo&since=105` accepts both protocols:

- **Socket.IO**, with `path: '/ws'`. Used by the web app.
- **Plain WebSocket**, one JSON event per message.

Clients get missed balls, then `ready`, then live events: `ball`, `score`, `commentary`, `chat`, `leaderboard`. Socket.IO clients that send a token also get their own `prediction` results. Sockets are receive-only, so nothing can bypass moderation or validation.

## Points and extras

| Pick | Points |
| --- | --- |
| Runs in the next over: right range, one away, two away | 10, 3, 0 |
| Every 3rd scoring over pick in a row | +5 |
| Runs after the 6-over powerplay | 15 |
| First boundary of an over (four, six or none) | 10 |
| Match winner and "next boundary" polls | No points |

Chat messages can carry a team, which is what the two "dugout" tabs filter on.
Match alerts, password reset emails and Google or Apple sign-in stay off until their
settings in `.env.example` are filled in.

**Google sign-in.** In Google Cloud Console choose APIs & Services, then Credentials, and create an OAuth client ID of type *Web application*. Under *Authorised JavaScript origins* add `http://localhost`, `http://localhost:4000` and your live address. No redirect URI or client secret is needed. Put the ID in `.env` as `GOOGLE_CLIENT_ID` and restart the app.

## Limits

| What | Limit |
| --- | --- |
| Chat | 5 messages per 10 seconds per fan |
| Predictions, question answers | 30 a minute per fan, each |
| Reactions, "Ask the match" | 20 per 10 seconds, 10 a minute per fan |
| Live connections | `WS_MAX_PER_IP` (200) open per address, per server |

## Offline and voice

The built app installs as a PWA. A service worker keeps the app, the score and the
scorecard readable without a connection, and stores nothing that depends on who is
logged in. "Ask the match" has a microphone button in browsers with speech
recognition (Chrome, Edge, Safari); the audio is handled by the browser's own service.

## How it works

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
  gemini["Gemini"]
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

**Grounded AI.** Ask the Match computes a fact sheet, gives Gemini only that, and discards any reply containing a number that is not in it. Then, or when Gemini is down, backend logic answers. The number check cannot catch a wrong name, which relies on the prompt.

**Moderation.** Rate limit, then word filter, then Gemini. If Gemini cannot decide, the message is refused.

```
server/src/domain      rules, simulator, scoring, grounding (pure functions)
server/src/services    database, Redis and Gemini operations
server/src/realtime    sockets, replay, Pub/Sub
server/src/engine      the ball loop
server/src/routes      REST API
client/src             React app
load                   load tests
```

## Branches and CI/CD

Work on `develop`. `main` is what gets deployed.

1. Push to `develop`. GitHub Actions lints, tests and builds, then runs 50 clients against the production image.
2. When it passes, open a pull request from `develop` to `main` and merge it.
3. The checks run again on `main`. Render deploys only if they pass.

The pipeline is [.github/workflows/ci.yml](.github/workflows/ci.yml). It needs no secrets: deploy settings live in Render.

## Deploy

The Docker image serves the API, sockets, worker and web app from one port. It migrates and seeds on start.

**Try the production image locally:** `docker compose --profile app up --build`, then open http://localhost:4000.

**Render:** push to GitHub, choose New > Blueprint, pick the repository, and enter `ADMIN_EMAIL`, `ADMIN_PASSWORD` and `GEMINI_API_KEY`. [render.yaml](render.yaml) creates the rest. It uses paid plans, because free instances sleep and would stop the match.

**Anywhere else:** you need a host that runs containers and supports WebSockets, PostgreSQL, and Redis with the `noeviction` policy. Set `TRUST_PROXY` to the number of proxies in front of the app, or every visitor shares one rate limit.

With more than one instance, turn on sticky sessions. The web app connects by WebSocket, but its long-polling fallback has to reach the same instance each time.

After deploying, run `BASE_URL=https://your-app npm run load:sockets`.

## Load test

[socket-clients.js](load/socket-clients.js) opens real Socket.IO clients and checks that each one
gets every ball, in order, within 1 second. One app process, a ball every 2.5 seconds, 30 seconds
of listening per size:

| Clients | Median | 95th percentile | Slowest | Server CPU (one core) | Memory | Within 1 s |
| ---: | ---: | ---: | ---: | ---: | ---: | --- |
| 500 | 45 ms | 284 ms | 309 ms | 11% | 108 MB | Yes |
| 2,000 | 106 ms | 402 ms | 650 ms | 23% | 158 MB | Yes |
| 3,000 | 180 ms | 749 ms | 957 ms | 49% | 165 MB | Yes, only just |
| 5,000 | 342 ms | 1,337 ms | 2,371 ms | 124% | 338 MB | No |
| 10,000 | 896 ms | 1,480 ms | 1,767 ms | 93% | 307 MB | No |

Figures are the worst of the client processes. CPU and memory are one 5-second sample, so treat
them as rough. At every size, every client received every ball in order.

**What this does and does not show.** It ran on a laptop (Intel i5-10210U, 16 GB) that also ran
the clients, PostgreSQL, Redis and other containers, so the clients competed with the server for
CPU. It does not include a real network. Gemini was off and nobody was chatting or predicting.
A dedicated server should do better, but that has not been measured.

To repeat it, start the app with `WS_MAX_PER_IP` raised, then run
`CLIENTS=2000 SECONDS=30 npm run load:sockets`.

## Scaling to 100,000 fans

**The first bottleneck is outbound socket traffic, not the database.** One ball is still one write, however many fans watch. But each ball is sent to everyone, along with a score update: at an assumed 2 KB per fan per ball, 100,000 fans is about 200 MB every 2.5 seconds, or 640 Mbit/s, and Node writes to each socket on a single thread.

In the order problems would appear:

1. **Socket fan-out.** Run a separate socket tier. In the load test above one process stayed within
   1 second at 3,000 clients and not at 5,000, so at that rate it takes about 35 processes. Fewer
   should do on server hardware, but measure that first. Redis Pub/Sub sends one message per process, not per fan. Compress, and send score changes instead of full snapshots.
2. **Reconnect storms.** A deploy makes everyone replay at once. Keep the last few hundred balls in a Redis stream so replays rarely reach PostgreSQL, and drain connections gradually. Clients already spread out their retries.
3. **Chat.** Every message goes to everyone, so its cost grows with fans squared. Split chat into rooms and send messages in batches.
4. **Prediction bursts.** Most arrive in the seconds before an over. Add PgBouncer, then accept them through a queue that records arrival time.
5. **Leaderboard.** Move ranking from SQL to a Redis sorted set, with PostgreSQL still the record.
6. **Growth.** The demo stores about 35,000 balls a day. Partition `Ball` and `Commentary` by date and archive old games.

Commentary can move out today: set `WORKER_INLINE=false` and run `npm run worker -w server`.
