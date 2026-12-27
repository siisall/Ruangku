import { randomBytes } from "node:crypto";
import type { Response } from "express";
import { loadServerEnv } from "@ruangku/config/server";
import { clearOAuthStateCookie, setOAuthStateCookie } from "../../utils/cookies.js";
import { signInWithOAuthProfile, splitFullName } from "./auth.service.js";
import {
  buildAuthorizeUrl,
  createPkceVerifier,
  oauthRedirectUri,
  resolveOAuthOrigin,
  type OAuthProvider,
} from "./oauth-urls.js";

export type OAuthFailure = "oauth_unconfigured" | "oauth_denied" | "oauth_email" | "oauth_state";

export class OAuthFlowError extends Error {
  constructor(readonly reason: OAuthFailure) {
    super(reason);
  }
}

interface SavedOAuthState {
  state: string;
  verifier: string;
  provider: OAuthProvider;
  next: string | null;
  origin: string;
}

interface RequestMeta {
  ip: string | null;
  userAgent: string | null;
  requestId: string;
}

function safeNext(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  if (!raw.startsWith("/") || raw.startsWith("//")) return null;
  return raw;
}

function credentials(provider: OAuthProvider): { clientId: string; clientSecret: string } {
  const env = loadServerEnv();
  const clientId =
    provider === "google" ? env.GOOGLE_OAUTH_CLIENT_ID : env.FACEBOOK_OAUTH_CLIENT_ID;
  const clientSecret =
    provider === "google" ? env.GOOGLE_OAUTH_CLIENT_SECRET : env.FACEBOOK_OAUTH_CLIENT_SECRET;
  if (!clientId || !clientSecret) throw new OAuthFlowError("oauth_unconfigured");
  return { clientId, clientSecret };
}

export function beginOAuth(
  provider: OAuthProvider,
  next: unknown,
  originRaw: unknown,
  res: Response,
): string {
  const env = loadServerEnv();
  const origin = resolveOAuthOrigin(originRaw, env.APP_URL);
  const { clientId } = credentials(provider);
  const { verifier, challenge } = createPkceVerifier();
  const state = randomBytes(16).toString("base64url");
  const saved: SavedOAuthState = { state, verifier, provider, next: safeNext(next), origin };
  setOAuthStateCookie(res, JSON.stringify(saved));
  return buildAuthorizeUrl({
    provider,
    clientId,
    redirectUri: oauthRedirectUri(origin, provider),
    state,
    challenge,
  });
}

export function oauthOriginFromCookie(raw: string | undefined, appUrl: string): string {
  if (!raw) return resolveOAuthOrigin(undefined, appUrl);
  try {
    const saved = JSON.parse(raw) as { origin?: unknown };
    return resolveOAuthOrigin(saved.origin, appUrl);
  } catch {
    return resolveOAuthOrigin(undefined, appUrl);
  }
}

function readState(
  raw: string | undefined,
  provider: OAuthProvider,
  state: string,
): SavedOAuthState {
  if (!raw) throw new OAuthFlowError("oauth_state");
  let saved: SavedOAuthState;
  try {
    saved = JSON.parse(raw) as SavedOAuthState;
  } catch {
    throw new OAuthFlowError("oauth_state");
  }
  if (saved.provider !== provider || saved.state !== state || !saved.verifier) {
    throw new OAuthFlowError("oauth_state");
  }
  return saved;
}

async function exchangeGoogle(
  code: string,
  verifier: string,
  redirectUri: string,
): Promise<{
  providerAccountId: string;
  email: string;
  firstName: string;
  lastName: string;
  avatarUrl: string | null;
}> {
  const { clientId, clientSecret } = credentials("google");
  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
      code_verifier: verifier,
    }),
  });
  if (!tokenRes.ok) throw new OAuthFlowError("oauth_denied");
  const token = (await tokenRes.json()) as { access_token?: string };
  if (!token.access_token) throw new OAuthFlowError("oauth_denied");
  const infoRes = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
    headers: { Authorization: `Bearer ${token.access_token}` },
  });
  if (!infoRes.ok) throw new OAuthFlowError("oauth_denied");
  const info = (await infoRes.json()) as {
    sub?: string;
    email?: string;
    email_verified?: boolean;
    given_name?: string;
    family_name?: string;
    name?: string;
    picture?: string;
  };
  if (!info.sub || !info.email || info.email_verified === false) {
    throw new OAuthFlowError("oauth_email");
  }
  const split = splitFullName(
    [info.given_name, info.family_name].filter(Boolean).join(" ") || info.name || null,
    info.email,
  );
  return {
    providerAccountId: info.sub,
    email: info.email,
    firstName: split.firstName,
    lastName: split.lastName,
    avatarUrl: info.picture ?? null,
  };
}

async function exchangeFacebook(
  code: string,
  redirectUri: string,
): Promise<{
  providerAccountId: string;
  email: string;
  firstName: string;
  lastName: string;
  avatarUrl: string | null;
}> {
  const { clientId, clientSecret } = credentials("facebook");
  const tokenUrl = new URL("https://graph.facebook.com/v21.0/oauth/access_token");
  tokenUrl.searchParams.set("client_id", clientId);
  tokenUrl.searchParams.set("client_secret", clientSecret);
  tokenUrl.searchParams.set("redirect_uri", redirectUri);
  tokenUrl.searchParams.set("code", code);
  const tokenRes = await fetch(tokenUrl);
  if (!tokenRes.ok) throw new OAuthFlowError("oauth_denied");
  const token = (await tokenRes.json()) as { access_token?: string };
  if (!token.access_token) throw new OAuthFlowError("oauth_denied");
  const meUrl = new URL("https://graph.facebook.com/v21.0/me");
  meUrl.searchParams.set("fields", "id,name,email,picture");
  meUrl.searchParams.set("access_token", token.access_token);
  const meRes = await fetch(meUrl);
  if (!meRes.ok) throw new OAuthFlowError("oauth_denied");
  const me = (await meRes.json()) as {
    id?: string;
    name?: string;
    email?: string;
    picture?: { data?: { url?: string } };
  };
  if (!me.id || !me.email) throw new OAuthFlowError("oauth_email");
  const split = splitFullName(me.name ?? null, me.email);
  return {
    providerAccountId: me.id,
    email: me.email,
    firstName: split.firstName,
    lastName: split.lastName,
    avatarUrl: me.picture?.data?.url ?? null,
  };
}

export async function finishOAuth(input: {
  provider: OAuthProvider;
  code: string | undefined;
  state: string | undefined;
  cookie: string | undefined;
  meta: RequestMeta;
}): Promise<{ accessToken: string; refreshToken: string; redirectPath: string; origin: string }> {
  if (!input.code || !input.state) throw new OAuthFlowError("oauth_denied");
  const saved = readState(input.cookie, input.provider, input.state);
  const env = loadServerEnv();
  const origin = resolveOAuthOrigin(saved.origin, env.APP_URL);
  const redirectUri = oauthRedirectUri(origin, input.provider);
  const profile =
    input.provider === "google"
      ? await exchangeGoogle(input.code, saved.verifier, redirectUri)
      : await exchangeFacebook(input.code, redirectUri);
  const result = await signInWithOAuthProfile({ provider: input.provider, ...profile }, input.meta);
  const fallback =
    result.user.role === "super_admin"
      ? "/platform"
      : result.user.schoolId
        ? "/app"
        : "/onboarding/school";
  return {
    accessToken: result.tokens.accessToken,
    refreshToken: result.tokens.refreshToken,
    redirectPath: saved.next ?? fallback,
    origin,
  };
}

export function clearOAuthCookie(res: Response): void {
  clearOAuthStateCookie(res);
}
