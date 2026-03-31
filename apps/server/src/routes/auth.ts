import type { FastifyInstance } from "fastify";
import { z } from "zod";

import { ensureSessionId, getSessionId } from "../lib/session";
import { AuthService } from "../services/auth-service";

const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
  nickname: z.string().trim().max(50).optional(),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

const oauthCallbackSchema = z.object({
  code: z.string().min(1),
  state: z.string().min(1),
});

export async function registerAuthRoutes(app: FastifyInstance, dependencies: { authService: AuthService }) {
  app.post("/api/auth/register", async (request, reply) => {
    const payload = registerSchema.parse(request.body);
    const sessionId = ensureSessionId(request, reply);
    const authResponse = await dependencies.authService.register({
      email: payload.email,
      password: payload.password,
      nickname: payload.nickname,
      sessionId,
    });

    return reply.code(201).send(authResponse);
  });

  app.post("/api/auth/login", async (request, reply) => {
    const payload = loginSchema.parse(request.body);
    const sessionId = ensureSessionId(request, reply);
    const authResponse = await dependencies.authService.login({
      email: payload.email,
      password: payload.password,
      sessionId,
    });

    return reply.send(authResponse);
  });

  app.get("/api/auth/google", async (request, reply) => {
    ensureSessionId(request, reply);
    const state = dependencies.authService.createOAuthState(reply, "google");
    reply.redirect(dependencies.authService.getGoogleAuthUrl(state));
  });

  app.get("/api/auth/google/callback", async (request, reply) => {
    const payload = oauthCallbackSchema.parse(request.query);
    dependencies.authService.verifyOAuthState(request, reply, "google", payload.state);
    const authResponse = await dependencies.authService.loginWithGoogle(payload.code, getSessionId(request));
    dependencies.authService.completeOAuthResponse(reply, "google", authResponse);
  });

  app.get("/api/auth/github", async (request, reply) => {
    ensureSessionId(request, reply);
    const state = dependencies.authService.createOAuthState(reply, "github");
    reply.redirect(dependencies.authService.getGithubAuthUrl(state));
  });

  app.get("/api/auth/github/callback", async (request, reply) => {
    const payload = oauthCallbackSchema.parse(request.query);
    dependencies.authService.verifyOAuthState(request, reply, "github", payload.state);
    const authResponse = await dependencies.authService.loginWithGithub(payload.code, getSessionId(request));
    dependencies.authService.completeOAuthResponse(reply, "github", authResponse);
  });
}
