import { randomUUID, timingSafeEqual } from "node:crypto";

import type { AuthResponse, AuthenticatedUser } from "@pixel-forge/shared";
import type { FastifyReply, FastifyRequest } from "fastify";
import jwt, { type JwtPayload, type SignOptions } from "jsonwebtoken";

import { getConfig } from "../lib/config";
import type { QueryExecutor } from "../lib/db";
import { query, withTransaction } from "../lib/db";
import { AppError } from "../lib/errors";
import { comparePassword, hashPassword } from "../lib/password-hash";
import { getSessionId } from "../lib/session";

interface UserRow {
  id: string;
  email: string;
  password_hash: string | null;
  nickname: string | null;
  avatar_url: string | null;
  oauth_provider: string | null;
  oauth_id: string | null;
}

interface AccessTokenPayload extends JwtPayload {
  sub: string;
  email: string;
  nickname: string | null;
  avatarUrl: string | null;
}

type OAuthProvider = "google" | "github";

function isUniqueViolation(error: unknown) {
  return typeof error === "object" && error !== null && "code" in error && (error as { code?: string }).code === "23505";
}

async function fetchWithTimeout(input: string | URL, init: RequestInit, timeoutMs: number) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    return await fetch(input, {
      ...init,
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timeout);
  }
}

export class AuthService {
  private readonly config = getConfig();
  private readonly oauthStateCookieName = "pf_oauth_state";

  private toAuthenticatedUser(row: UserRow): AuthenticatedUser {
    return {
      id: row.id,
      email: row.email,
      nickname: row.nickname,
      avatarUrl: row.avatar_url,
    };
  }

  private signToken(user: AuthenticatedUser) {
    const payload = {
      sub: user.id,
      email: user.email,
      nickname: user.nickname,
      avatarUrl: user.avatarUrl,
    };

    return jwt.sign(payload, this.config.jwtSecret, {
      algorithm: "HS256",
      expiresIn: this.config.jwtExpiresIn as SignOptions["expiresIn"],
    });
  }

  private buildAuthResponse(row: UserRow): AuthResponse {
    const user = this.toAuthenticatedUser(row);
    return {
      token: this.signToken(user),
      user,
    };
  }

  private normalizeEmail(email: string) {
    return email.trim().toLowerCase();
  }

  private async getUserByEmail(email: string, executor?: QueryExecutor) {
    const result = await query<UserRow>(
      `SELECT id, email, password_hash, nickname, avatar_url, oauth_provider, oauth_id FROM users WHERE email = $1`,
      [this.normalizeEmail(email)],
      executor,
    );

    return result.rows[0] ?? null;
  }

  private async getUserByOAuth(provider: OAuthProvider, oauthId: string, executor?: QueryExecutor) {
    const result = await query<UserRow>(
      `SELECT id, email, password_hash, nickname, avatar_url, oauth_provider, oauth_id FROM users WHERE oauth_provider = $1 AND oauth_id = $2`,
      [provider, oauthId],
      executor,
    );

    return result.rows[0] ?? null;
  }

  private async createLocalUser(email: string, password: string, nickname?: string | null, executor?: QueryExecutor) {
    const passwordHash = await hashPassword(password, 10);
    const result = await query<UserRow>(
      `
        INSERT INTO users (email, password_hash, nickname)
        VALUES ($1, $2, $3)
        RETURNING id, email, password_hash, nickname, avatar_url, oauth_provider, oauth_id
      `,
      [this.normalizeEmail(email), passwordHash, nickname ?? null],
      executor,
    );

    return result.rows[0];
  }

  private async updateOAuthUser(
    row: UserRow,
    input: { email: string; nickname?: string | null; avatarUrl?: string | null; provider: OAuthProvider; oauthId: string },
    executor?: QueryExecutor,
  ) {
    const result = await query<UserRow>(
      `
        UPDATE users
        SET email = $2,
            nickname = COALESCE($3, nickname),
            avatar_url = COALESCE($4, avatar_url),
            oauth_provider = $5,
            oauth_id = $6
        WHERE id = $1
        RETURNING id, email, password_hash, nickname, avatar_url, oauth_provider, oauth_id
      `,
      [row.id, this.normalizeEmail(input.email), input.nickname ?? null, input.avatarUrl ?? null, input.provider, input.oauthId],
      executor,
    );

    return result.rows[0];
  }

  async migrateSessionToUser(sessionId: string | null, userId: string, executor?: QueryExecutor) {
    if (!sessionId) {
      return;
    }

    await query(`UPDATE artworks SET user_id = $1 WHERE session_id = $2 AND user_id IS NULL`, [userId, sessionId], executor);
    await query(`UPDATE generation_tasks SET user_id = $1 WHERE session_id = $2 AND user_id IS NULL`, [userId, sessionId], executor);
  }

  async register(input: { email: string; password: string; nickname?: string | null; sessionId?: string | null }) {
    try {
      return await withTransaction(async (client) => {
        const user = await this.createLocalUser(input.email, input.password, input.nickname, client);
        await this.migrateSessionToUser(input.sessionId ?? null, user.id, client);
        return this.buildAuthResponse(user);
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new AppError(409, "email_exists", "An account with this email already exists.");
      }

      throw error;
    }
  }

  async login(input: { email: string; password: string; sessionId?: string | null }) {
    const user = await this.getUserByEmail(input.email);

    if (!user?.password_hash) {
      throw new AppError(401, "invalid_credentials", "Invalid email or password.");
    }

    const matched = await comparePassword(input.password, user.password_hash);
    if (!matched) {
      throw new AppError(401, "invalid_credentials", "Invalid email or password.");
    }

    return withTransaction(async (client) => {
      await this.migrateSessionToUser(input.sessionId ?? null, user.id, client);
      return this.buildAuthResponse(user);
    });
  }

  createOAuthState(reply: FastifyReply, provider: OAuthProvider) {
    const state = `${provider}:${randomUUID()}`;
    reply.setCookie(this.oauthStateCookieName, state, {
      path: "/",
      httpOnly: true,
      sameSite: "lax",
      secure: this.config.nodeEnv === "production",
      maxAge: 600,
    });
    return state;
  }

  verifyOAuthState(request: FastifyRequest, reply: FastifyReply, expectedProvider: OAuthProvider, state?: string) {
    const cookieValue = request.cookies[this.oauthStateCookieName];
    reply.clearCookie(this.oauthStateCookieName, { path: "/" });

    const hasExpectedPrefix = typeof cookieValue === "string" && cookieValue.startsWith(`${expectedProvider}:`);
    const matchesState = Boolean(
      state
        && cookieValue
        && Buffer.byteLength(state) === Buffer.byteLength(cookieValue)
        && timingSafeEqual(Buffer.from(state), Buffer.from(cookieValue)),
    );

    if (!state || !cookieValue || !hasExpectedPrefix || !matchesState) {
      throw new AppError(400, "invalid_oauth_state", "OAuth state validation failed.");
    }
  }

  getGoogleAuthUrl(state: string) {
    if (!this.config.googleClientId || !this.config.googleCallbackUrl) {
      throw new AppError(500, "oauth_not_configured", "Google OAuth is not configured.");
    }

    const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
    url.searchParams.set("client_id", this.config.googleClientId);
    url.searchParams.set("redirect_uri", this.config.googleCallbackUrl);
    url.searchParams.set("response_type", "code");
    url.searchParams.set("scope", "openid email profile");
    url.searchParams.set("state", state);
    url.searchParams.set("access_type", "online");
    return url.toString();
  }

  getGithubAuthUrl(state: string) {
    if (!this.config.githubClientId || !this.config.githubCallbackUrl) {
      throw new AppError(500, "oauth_not_configured", "GitHub OAuth is not configured.");
    }

    const url = new URL("https://github.com/login/oauth/authorize");
    url.searchParams.set("client_id", this.config.githubClientId);
    url.searchParams.set("redirect_uri", this.config.githubCallbackUrl);
    url.searchParams.set("scope", "read:user user:email");
    url.searchParams.set("state", state);
    return url.toString();
  }

  private async exchangeGoogleCode(code: string) {
    if (!this.config.googleClientId || !this.config.googleClientSecret || !this.config.googleCallbackUrl) {
      throw new AppError(500, "oauth_not_configured", "Google OAuth is not configured.");
    }

    const response = await fetchWithTimeout("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: this.config.googleClientId,
        client_secret: this.config.googleClientSecret,
        redirect_uri: this.config.googleCallbackUrl,
        grant_type: "authorization_code",
      }),
    }, this.config.oauthRequestTimeoutMs);

    if (!response.ok) {
      throw new AppError(502, "oauth_exchange_failed", "Google OAuth token exchange failed.");
    }

    return (await response.json()) as { access_token: string };
  }

  private async exchangeGithubCode(code: string) {
    if (!this.config.githubClientId || !this.config.githubClientSecret || !this.config.githubCallbackUrl) {
      throw new AppError(500, "oauth_not_configured", "GitHub OAuth is not configured.");
    }

    const response = await fetchWithTimeout("https://github.com/login/oauth/access_token", {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        code,
        client_id: this.config.githubClientId,
        client_secret: this.config.githubClientSecret,
        redirect_uri: this.config.githubCallbackUrl,
      }),
    }, this.config.oauthRequestTimeoutMs);

    if (!response.ok) {
      throw new AppError(502, "oauth_exchange_failed", "GitHub OAuth token exchange failed.");
    }

    return (await response.json()) as { access_token?: string };
  }

  async loginWithGoogle(code: string, sessionId: string | null) {
    const token = await this.exchangeGoogleCode(code);
    const profileResponse = await fetchWithTimeout("https://openidconnect.googleapis.com/v1/userinfo", {
      headers: { Authorization: `Bearer ${token.access_token}` },
    }, this.config.oauthRequestTimeoutMs);

    if (!profileResponse.ok) {
      throw new AppError(502, "oauth_profile_failed", "Google OAuth profile request failed.");
    }

    const profile = (await profileResponse.json()) as {
      sub: string;
      email?: string;
      email_verified?: boolean;
      name?: string;
      picture?: string;
    };

    if (!profile.email || profile.email_verified !== true) {
      throw new AppError(400, "oauth_email_missing", "Google account did not provide a verified email address.");
    }

    return this.loginWithOAuthProfile({
      provider: "google",
      oauthId: profile.sub,
      email: profile.email,
      nickname: profile.name,
      avatarUrl: profile.picture,
      sessionId,
    });
  }

  async loginWithGithub(code: string, sessionId: string | null) {
    const token = await this.exchangeGithubCode(code);
    if (!token.access_token) {
      throw new AppError(502, "oauth_exchange_failed", "GitHub OAuth did not return an access token.");
    }

    const headers = {
      Authorization: `Bearer ${token.access_token}`,
      Accept: "application/json",
      "User-Agent": "pixel-forge-server",
    };

    const profileResponse = await fetchWithTimeout("https://api.github.com/user", { headers }, this.config.oauthRequestTimeoutMs);
    if (!profileResponse.ok) {
      throw new AppError(502, "oauth_profile_failed", "GitHub OAuth profile request failed.");
    }

    const profile = (await profileResponse.json()) as {
      id: number;
      email?: string | null;
      login?: string;
      avatar_url?: string;
      name?: string;
    };

    let email = profile.email ?? null;
    if (!email) {
      const emailsResponse = await fetchWithTimeout("https://api.github.com/user/emails", { headers }, this.config.oauthRequestTimeoutMs);
      if (!emailsResponse.ok) {
        throw new AppError(502, "oauth_profile_failed", "GitHub OAuth email request failed.");
      }

      const emails = (await emailsResponse.json()) as Array<{ email: string; primary: boolean; verified: boolean }>;
      email = emails.find((item) => item.primary && item.verified)?.email ?? emails.find((item) => item.verified)?.email ?? null;
    }

    if (!email) {
      throw new AppError(400, "oauth_email_missing", "GitHub account did not provide a verified email address.");
    }

    return this.loginWithOAuthProfile({
      provider: "github",
      oauthId: String(profile.id),
      email,
      nickname: profile.name ?? profile.login,
      avatarUrl: profile.avatar_url,
      sessionId,
    });
  }

  async loginWithOAuthProfile(input: {
    provider: OAuthProvider;
    oauthId: string;
    email: string;
    nickname?: string | null;
    avatarUrl?: string | null;
    sessionId: string | null;
  }) {
    try {
      return await withTransaction(async (client) => {
        const byOauth = await this.getUserByOAuth(input.provider, input.oauthId, client);
        const byEmail = await this.getUserByEmail(input.email, client);

        let user: UserRow;
        if (byOauth) {
          user = await this.updateOAuthUser(byOauth, input, client);
        } else if (byEmail) {
          user = await this.updateOAuthUser(byEmail, input, client);
        } else {
          const result = await query<UserRow>(
            `
              INSERT INTO users (email, nickname, avatar_url, oauth_provider, oauth_id)
              VALUES ($1, $2, $3, $4, $5)
              RETURNING id, email, password_hash, nickname, avatar_url, oauth_provider, oauth_id
            `,
            [this.normalizeEmail(input.email), input.nickname ?? null, input.avatarUrl ?? null, input.provider, input.oauthId],
            client,
          );
          user = result.rows[0];
        }

        await this.migrateSessionToUser(input.sessionId, user.id, client);
        return this.buildAuthResponse(user);
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new AppError(409, "oauth_conflict", "OAuth account could not be linked because another account already uses this identity.");
      }

      throw error;
    }
  }

  private decodeToken(token: string) {
    try {
      const decoded = jwt.verify(token, this.config.jwtSecret, { algorithms: ["HS256"] }) as AccessTokenPayload | string;
      if (typeof decoded === "string") {
        throw new Error("Invalid token payload");
      }
      return decoded;
    } catch {
      throw new AppError(401, "invalid_token", "Authentication token is invalid or expired.");
    }
  }

  async authenticateRequest(request: FastifyRequest, reply?: FastifyReply | null, options?: { required?: boolean }) {
    const header = request.headers.authorization;
    const required = options?.required ?? false;

    if (!header) {
      if (required) {
        throw new AppError(401, "authentication_required", "Authentication is required for this endpoint.");
      }
      request.user = null;
      return null;
    }

    const match = header.match(/^Bearer\s+(.+)$/i);
    if (!match) {
      throw new AppError(401, "invalid_token", "Authorization header must use Bearer token format.");
    }

    const decoded = this.decodeToken(match[1]);
    const user: AuthenticatedUser = {
      id: decoded.sub,
      email: decoded.email,
      nickname: decoded.nickname ?? null,
      avatarUrl: decoded.avatarUrl ?? null,
    };

    request.user = user;

    if (decoded.exp) {
      const secondsRemaining = decoded.exp - Math.floor(Date.now() / 1000);
      if (secondsRemaining <= this.config.jwtRefreshThresholdSeconds) {
        reply?.header("x-token-refresh", this.signToken(user));
      }
    }

    return user;
  }

  getSessionAwareUser(request: FastifyRequest) {
    return {
      user: request.user ?? null,
      sessionId: getSessionId(request),
    };
  }

  completeOAuthResponse(reply: FastifyReply, provider: OAuthProvider, authResponse: AuthResponse) {
    if (this.config.authSuccessRedirectUrl) {
      const redirectUrl = new URL(this.config.authSuccessRedirectUrl);
      const fragment = new URLSearchParams(redirectUrl.hash.startsWith("#") ? redirectUrl.hash.slice(1) : "");
      fragment.set("token", authResponse.token);
      fragment.set("provider", provider);
      fragment.set("userId", authResponse.user.id);
      redirectUrl.hash = fragment.toString();
      reply.redirect(redirectUrl.toString());
      return;
    }

    reply.send(authResponse);
  }
}
