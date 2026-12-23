import http from 'node:http';
import { createApp } from './app.js';
import { config } from './config.js';
import { createEngine } from './engine/engine.js';
import { prisma } from './lib/prisma.js';
import { createRealtime } from './realtime/index.js';

/** Wire HTTP, sockets and engines together. Tests use this too, with `runEngine: false`. */
export async function createServer({ runEngine = config.ENGINE_ENABLED } = {}) {
  const engines = new Map();
  const httpServer = http.createServer(createApp({ engines }));
  const realtime = await createRealtime(httpServer);
  for (const { id } of await prisma.match.findMany({ select: { id: true } })) {
    engines.set(id, createEngine({ matchId: id, intervalMs: config.BALL_INTERVAL_MS, realtime }));
  }
  return {
    httpServer,
    engines,
    realtime,
    async listen(port) {
      await new Promise((resolve, reject) => httpServer.once('error', reject).listen(port, resolve));
      if (runEngine) for (const engine of engines.values()) await engine.start();
      return httpServer.address().port;
    },
    async close() {
      for (const engine of engines.values()) await engine.stop();
      await realtime.close();
    },
  };
}
