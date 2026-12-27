# Krikbuzz Live

A real-time cricket match centre: ball-by-ball scores, over predictions, a live leaderboard, moderated fan chat, AI commentary and an assistant that answers questions from recorded match data.

A demo match with the ID `demo` runs forever, with a new ball every 2.5 seconds. Its teams and players are fictional.

## Try it

**Live:** https://krikbuzz-live-zlh4.onrender.com

| Role | Email | Password |
| --- | --- | --- |
| Fan | `demo.fan@example.com` | `krikbuzz-demo-fan` |
| Admin | `admin@example.com` | `qJhSN2CHAb-7l033` |

You can also sign up with your own details. The admin login is here so the admin features can be
reviewed: log in and press **Admin** in the header. Please leave the match running when you finish.
Fans' email addresses are hidden from the Admin page.

Design, data model and trade-offs: [ARCHITECTURE.md](ARCHITECTURE.md).

## Feature status

| Item | Status | Notes |
| --- | --- | --- |
| M1 Auth and roles | Done | JWT sessions; fan and admin checked on the server |
| M2 Live feed | Done | Sequenced balls; scorecard rebuilt from stored balls |
| M3 Realtime | Done | `/ws` with replay from `since` |
| M4 Predictions | Done | Locked at the first ball; 10, 3 or 0 points; live leaderboard |
| M5 Fan chat | Done | 5 per 10 seconds; abuse refused with 422. Needs a working AI provider |
| M6 AI commentary and Ask | Done | Needs AI credit. Without it, commentary is built from the ball data by the backend |
| M7 Product quality | Done | Mobile layout, loading, empty and error states, keyboard and screen-reader basics |
| G1 Two instances | Done | Redis Pub/Sub; any instance can bowl |
| G2 Innings summary | Done | Three highlights |
| Bonus | Done | Wicket push alerts, offline scorecard (PWA), voice Ask |
| Admin panel | Done | Moderation, muting, users, match controls, ball speed |
| Google sign-in | Set up, not tested end to end | |
| Apple sign-in, password reset email | Built, not configured on the live site | |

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
| `GET /api/admin/matches/:id/overview`, `GET /api/admin/users?search=` | Admin | Counts, AI status, and users (emails hidden) |
| `PUT /api/admin/users/:id/mute`, `DELETE /api/admin/matches/:id/messages/:messageId` | Admin | `{muted}`; delete a chat message for everyone |
| `PUT /api/admin/matches/:id/speed` | Admin | `{ballIntervalMs}`, 1000 to 3000, or null for the default |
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

## Branches and CI/CD

Work on `develop`. `main` is what gets deployed.

1. Push to `develop`. GitHub Actions lints, tests and builds, then runs 50 clients against the production image.
2. When it passes, open a pull request from `develop` to `main` and merge it.
3. The checks run again on `main`. Render deploys only if they pass.

The pipeline is [.github/workflows/ci.yml](.github/workflows/ci.yml). It needs no secrets: deploy settings live in Render.

## Deploy

The Docker image serves the API, sockets, worker and web app from one port. It migrates and seeds on start.

**Try the production image locally:** `docker compose --profile app up --build`, then open http://localhost:4000.

**Render:** push to GitHub, choose New > Blueprint, pick the repository, and enter `ADMIN_EMAIL`, `ADMIN_PASSWORD` and `GEMINI_API_KEY`. [render.yaml](render.yaml) creates the rest. It is set to the free plans, which suit a short demo only: the app sleeps when idle (the match stops until a visit), Redis is not persisted and the database expires after 30 days. For an always-on match, use paid plans.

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

## AI usage log

**Building the project.** Claude Code (Anthropic's Claude) wrote most of the code, tests and
documentation, working from my prompts. I set the requirements, supplied the screen designs as
HTML, asked for the features and fixes, and merged the pull requests. Many commits carry a
`Co-Authored-By: Claude` line.

**Inside the app.**

| Use | Model | Guardrail | If the AI is unavailable |
| --- | --- | --- | --- |
| Commentary, one line per ball | Gemini Flash-Lite | Sees only the ball; a line with a number not in the data is dropped | A line written by the backend |
| Ask the Match | Gemini Flash | Sees only a fact sheet; numbers are checked; refuses what the data can't answer | Backend answers common questions |
| Innings summary | Gemini | Same number check | A summary written by the backend |
| Chat moderation | Gemini | Rate limit and word filter first | Message refused (`MODERATION_REQUIRED`) |

OpenRouter is the backup provider when Gemini fails.
