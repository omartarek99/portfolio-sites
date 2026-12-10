import type { Server as HttpServer } from 'node:http';
import type { ClientEvents, Role, ServerEvents } from '@vizo/shared';
import { Server, type Socket } from 'socket.io';
import { z } from 'zod';
import type { Auth } from './auth';
import type { Store } from './store';
import { IdParam, Limiter } from './util';

export interface Realtime {
  emit<E extends keyof ServerEvents>(projectId: string, event: E, ...args: Parameters<ServerEvents[E]>): void;
  /** drop every socket of a project (token revoked / deletion requested) */
  disconnect(projectId: string): void;
  close(): void;
}

export const noRealtime: Realtime = { emit() {}, disconnect() {}, close() {} };

export const room = (projectId: string) => `project:${projectId}`;

interface SocketData {
  role: Role;
  projectId: string;
}

const TypingIn = z.object({ threadKey: z.string().min(1).max(100), on: z.boolean() });
const MAX_TIMER = 2 ** 31 - 1;

/**
 * Socket.IO on the API's own HTTP server. Handshake: `auth: { token }` (project token, or admin token + `projectId`).
 * A socket only ever joins the room of the project its token names.
 */
export function attachRealtime(
  http: HttpServer,
  deps: { auth: Auth; store: Store; origin?: string },
): Realtime {
  const io = new Server<ClientEvents, ServerEvents, Record<string, never>, SocketData>(http, {
    serveClient: false,
    maxHttpBufferSize: 10_000,
    connectTimeout: 10_000,
    cors: { origin: deps.origin ?? false },
  });

  io.use(async (socket, next) => {
    try {
      const a = socket.handshake.auth as { token?: unknown; projectId?: unknown };
      if (typeof a.token !== 'string' || a.token.length > 2048) return next(new Error('unauthorized'));
      const client = await deps.auth.verifyClient(a.token);
      if (client) {
        const p = await deps.store.getProject(client.projectId);
        if (!p || p.tokenVersion !== client.tv || p.deletionRequestedAt) return next(new Error('unauthorized'));
        socket.data = { role: 'client', projectId: p.id };
        scheduleExpiry(socket, client.exp);
        return next();
      }
      const admin = await deps.auth.verifyAdmin(a.token);
      const pid = IdParam.safeParse(a.projectId);
      if (admin && pid.success && (await deps.store.getProject(pid.data))) {
        socket.data = { role: 'omar', projectId: pid.data };
        scheduleExpiry(socket, admin.exp);
        return next();
      }
      next(new Error('unauthorized'));
    } catch {
      next(new Error('unauthorized'));
    }
  });

  io.on('connection', (socket) => {
    const { role, projectId } = socket.data;
    void socket.join(room(projectId));
    const budget = new Limiter();
    socket.on('typing', (raw) => {
      const p = TypingIn.safeParse(raw);
      if (!p.success || !budget.hit('typing', 20, 10_000)) return; // malformed or flooding: drop silently
      socket.to(room(projectId)).emit('typing', { role, threadKey: p.data.threadKey, on: p.data.on });
    });
  });

  return {
    emit: (projectId, event, ...args) => {
      io.to(room(projectId)).emit(event, ...args);
    },
    disconnect: (projectId) => {
      io.in(room(projectId)).disconnectSockets(true);
    },
    close: () => {
      io.disconnectSockets(true);
      io.engine.close(); // not io.close(): Fastify owns the HTTP server's lifecycle
    },
  };
}

/** Long-lived sockets must not outlive their token. */
function scheduleExpiry(socket: Socket, expSec: number) {
  const ms = Math.min(Math.max(expSec * 1000 - Date.now(), 0), MAX_TIMER);
  const t = setTimeout(() => socket.disconnect(true), ms);
  t.unref();
  socket.on('disconnect', () => clearTimeout(t));
}
