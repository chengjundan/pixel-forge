import { randomUUID } from "node:crypto";

import type { FastifyReply, FastifyRequest } from "fastify";

import { getConfig } from "./config";

const uuidV4Pattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function getSessionId(request: FastifyRequest) {
  const sessionId = request.cookies[getConfig().sessionCookieName];
  return sessionId && uuidV4Pattern.test(sessionId) ? sessionId : null;
}

export function ensureSessionId(request: FastifyRequest, reply: FastifyReply) {
  const config = getConfig();
  const existingCookieValue = request.cookies[config.sessionCookieName];
  let sessionId = getSessionId(request);

  if (!sessionId) {
    if (existingCookieValue) {
      reply.clearCookie(config.sessionCookieName, {
        path: "/",
        httpOnly: true,
        sameSite: "lax",
        secure: config.nodeEnv === "production",
      });
    }

    sessionId = randomUUID();
    reply.setCookie(config.sessionCookieName, sessionId, {
      path: "/",
      httpOnly: true,
      sameSite: "lax",
      secure: config.nodeEnv === "production",
      maxAge: 60 * 60 * 24 * 365,
    });
  }

  return sessionId;
}
