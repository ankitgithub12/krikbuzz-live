import { createAdapter } from '@socket.io/redis-adapter';
import { Server } from 'socket.io';
import { WebSocketServer } from 'ws';
import { z } from 'zod';
import { config } from '../config.js';
import { clientIp } from '../lib/clientIp.js';
import { logger } from '../lib/logger.js';
import { prisma } from '../lib/prisma.js';
import { createRedis, key } from '../lib/redis.js';
import { authenticate } from '../services/auth.js';
import { fetchBallEvents, latestSeq } from '../services/balls.js';
import { getSnapshot } from '../services/matches.js';
import { REPORT_EVERY_MS, reportOnline } from '../services/presence.js';
import { subscribe } from './bus.js';
import { MatchHub } from './matchHub.js';

const PATH = '/ws';
const HEARTBEAT_MS = 25_000;
/** A client this far behind is cut off; it reconnects with `since` and catches up from the database. */
const MAX_BACKLOG_BYTES = 1_000_000;

const params = z.object({
  matchId: z.string().min(1).max(64),
  since: z.coerce.number().int().min(0).max(2_147_483_647).nullable(),
});
const readParams = (matchId, since) =>
  params.safeParse({ matchId, since: since === undefined || since === null || since === '' ? null : since });

const matchRoom = (matchId) => `match:${matchId}`;
const userRoom = (userId) => `user:${userId}`;

/**
 * Real-time delivery at /ws. Two protocols share the path and the replay logic:
 *   Socket.IO         used by the web app (its requests carry an EIO parameter)
 *   plain WebSocket   /ws?matchId=demo&since=105, one JSON event per message
 * Both are receive-only: clients cannot write anything through a socket.
 */
export async function createRealtime(httpServer) {
  const io = new Server(httpServer, { path: PATH, cors: { origin: config.CORS_ORIGIN }, serveClient: false, maxHttpBufferSize: 10_000 });
  const adapterClients = [createRedis(), createRedis()];
  io.adapter(createAdapter(...adapterClients, { key: key('socket.io') }));

  const rawServer = new WebSocketServer({ noServer: true, maxPayload: 1024 });
  const connections = connectionLimit(config.WS_MAX_PER_IP);
  routeUpgrades(httpServer, rawServer, connections);

  /** matchId -> Promise<{hub, rawClients}> */
  const channels = new Map();

  function sendToAll(matchId, rawClients, event) {
    io.local.to(matchRoom(matchId)).emit(event.type, event);
    const message = JSON.stringify(event);
    for (const client of rawClients) sendRaw(client, message);
  }

  /** How many connections this server has on a match right now. */
  async function report(matchId) {
    const channel = await channels.get(matchId)?.catch(() => null);
    if (!channel) return;
    const count = (io.sockets.adapter.rooms.get(matchRoom(matchId))?.size ?? 0) + channel.rawClients.size;
    await reportOnline(matchId, count).catch((error) => logger.warn({ err: error.message }, 'presence not saved'));
  }
  const presence = setInterval(() => channels.forEach((_, matchId) => report(matchId)), REPORT_EVERY_MS);

  function openChannel(matchId) {
    if (!channels.has(matchId)) {
      const opening = (async () => {
        const exists = await prisma.match.findUnique({ where: { id: matchId }, select: { id: true } });
        if (!exists) return null;
        const rawClients = new Set();
        const hub = await new MatchHub({
          fetchEvents: (since, upTo, limit) => fetchBallEvents(matchId, since, upTo, limit),
          latestSeq: () => latestSeq(matchId),
          emitLive: (event) => sendToAll(matchId, rawClients, event),
          onError: (error) => logger.error({ err: error, matchId }, 'hub error'),
        }).start();
        return { hub, rawClients };
      })();
      channels.set(matchId, opening);
      // Do not remember failures or unknown matches.
      opening.then((c) => c ?? channels.delete(matchId), () => channels.delete(matchId));
    }
    return channels.get(matchId);
  }

  async function handleEvent(matchId, event) {
    const channel = await channels.get(matchId)?.catch(() => null);
    if (!channel) return; // nobody on this server is watching
    if (event.type === 'ball') await channel.hub.ingest(event).catch(() => {});
    else sendToAll(matchId, channel.rawClients, event);
  }

  const unsubscribe = await subscribe(handleEvent, async () => {
    for (const [matchId, opening] of channels) {
      const channel = await opening.catch(() => null);
      if (channel) await channel.hub.catchUp(await latestSeq(matchId)).catch(() => {});
    }
  });

  // ---- Socket.IO clients ----
  io.use(async (socket, next) => {
    const { auth, query } = socket.handshake;
    // `auth` is re-evaluated on every reconnect, so it is fresher than the query string.
    const parsed = readParams(auth.matchId ?? query.matchId, auth.since ?? query.since);
    if (!parsed.success) return next(new Error('INVALID_PARAMETERS'));
    try {
      const channel = await openChannel(parsed.data.matchId);
      if (!channel) return next(new Error('MATCH_NOT_FOUND'));
      Object.assign(socket.data, parsed.data);
      // Watching is public. A valid token only adds the fan's private room.
      if (auth.token) socket.data.userId = await authenticate(auth.token).then((a) => a.user.id, () => null);
      // Counted last, with no await after it, so a refused handshake holds no place.
      const release = connections.take(clientIp(socket.request, config.TRUST_PROXY));
      if (!release) return next(new Error('TOO_MANY_CONNECTIONS'));
      socket.conn.once('close', release);
      return next();
    } catch (error) {
      logger.error({ err: error }, 'socket handshake failed');
      return next(new Error('UNAVAILABLE'));
    }
  });

  io.on('connection', async (socket) => {
    const { matchId, since, userId } = socket.data;
    socket.on('disconnect', () => report(matchId));
    try {
      const { hub } = await openChannel(matchId);
      if (userId) await socket.join(userRoom(userId));
      const done = await hub.attach({
        since,
        send: (event) => socket.emit(event.type, event),
        // The adapter updates local room membership synchronously.
        goLive: () => {
          socket.join(matchRoom(matchId));
          report(matchId);
        },
        isClosed: () => !socket.connected,
      });
      if (!done) return;
      socket.emit('ready', { type: 'ready', matchId, ...done });
      socket.emit('score', { type: 'score', matchId, snapshot: await getSnapshot(matchId) });
    } catch (error) {
      logger.error({ err: error }, 'socket replay failed');
      socket.conn.close(); // looks like a dropped connection, so the client retries
    }
  });

  // ---- Plain WebSocket clients ----
  rawServer.on('connection', async (ws, { matchId, since }) => {
    ws.isAlive = true;
    ws.on('pong', () => (ws.isAlive = true));
    ws.on('error', () => ws.terminate());
    try {
      const channel = await openChannel(matchId);
      if (!channel) return ws.close(4404, 'Match not found');
      ws.on('close', () => {
        channel.rawClients.delete(ws);
        report(matchId);
      });
      const done = await channel.hub.attach({
        since,
        send: (event) => sendRaw(ws, JSON.stringify(event)),
        goLive: () => {
          channel.rawClients.add(ws);
          report(matchId);
        },
        isClosed: () => ws.readyState !== ws.OPEN,
      });
      if (done) sendRaw(ws, JSON.stringify({ type: 'ready', matchId, ...done }));
    } catch (error) {
      logger.error({ err: error }, 'websocket replay failed');
      ws.close(1011, 'Replay failed, reconnect with since');
    }
  });

  const heartbeat = setInterval(() => {
    for (const ws of rawServer.clients) {
      if (!ws.isAlive) ws.terminate();
      else {
        ws.isAlive = false;
        ws.ping();
      }
    }
  }, HEARTBEAT_MS);

  return {
    io,
    /** Deliver straight to clients on this server; Pub/Sub covers the others and duplicates are dropped. */
    deliverLocally: handleEvent,
    /** Private message to one fan, on whichever server they are connected to. */
    notifyUser: (userId, event) => io.to(userRoom(userId)).emit(event.type, event),
    async close() {
      clearInterval(heartbeat);
      clearInterval(presence);
      for (const ws of rawServer.clients) ws.close(1001, 'Server restarting');
      rawServer.close();
      await io.close(); // also closes the HTTP server
      await unsubscribe();
      await Promise.all(adapterClients.map((c) => c.quit()));
    },
  };
}

function sendRaw(ws, message) {
  if (ws.readyState !== ws.OPEN) return;
  if (ws.bufferedAmount > MAX_BACKLOG_BYTES) ws.terminate();
  else ws.send(message);
}

/** Counts open connections per address. */
function connectionLimit(max) {
  const open = new Map();
  return {
    /** Returns a function that gives the place back, or null when the address has none left. */
    take(address) {
      const count = open.get(address) ?? 0;
      if (count >= max) return null;
      open.set(address, count + 1);
      return () => {
        const left = open.get(address) - 1;
        if (left > 0) open.set(address, left);
        else open.delete(address);
      };
    },
  };
}

/** Socket.IO has already attached itself to the server; take the plain connections before it sees them. */
function routeUpgrades(httpServer, rawServer, connections) {
  const socketIoListeners = httpServer.listeners('upgrade');
  httpServer.removeAllListeners('upgrade');
  httpServer.on('upgrade', (req, socket, head) => {
    const refuse = () => socket.end('HTTP/1.1 400 Bad Request\r\nConnection: close\r\nContent-Length: 0\r\n\r\n');
    let url;
    try {
      url = new URL(req.url, 'http://localhost');
    } catch {
      return refuse(); // thrown here, it would end the process
    }
    const isRaw = url.pathname.replace(/\/$/, '') === PATH && !url.searchParams.has('EIO');
    if (!isRaw) {
      for (const listener of socketIoListeners) listener.call(httpServer, req, socket, head);
      return;
    }
    const parsed = readParams(url.searchParams.get('matchId'), url.searchParams.get('since'));
    if (!parsed.success) return refuse();
    const release = connections.take(clientIp(req, config.TRUST_PROXY));
    if (!release) {
      return socket.end('HTTP/1.1 429 Too Many Requests\r\nConnection: close\r\nContent-Length: 0\r\n\r\n');
    }
    // The TCP socket, so the place is returned even if the handshake never completes.
    socket.once('close', release);
    rawServer.handleUpgrade(req, socket, head, (ws) => rawServer.emit('connection', ws, parsed.data));
  });
}
