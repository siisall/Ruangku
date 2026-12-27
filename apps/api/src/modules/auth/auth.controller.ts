import type { Request, Response, NextFunction } from "express";
import type {
  RegisterInput,
  GoogleSignInInput,
  VerifyEmailCodeInput,
  ResendVerificationInput,
} from "@ruangku/validation/auth";
import { ok, AppError } from "../../utils/envelope.js";
import {
  setAccessCookie,
  setRefreshCookie,
  setCsrfCookie,
  clearAuthCookies,
  COOKIE_REFRESH,
  COOKIE_OAUTH,
} from "../../utils/cookies.js";
import { loadServerEnv } from "@ruangku/config/server";
import { paramStr } from "../../utils/params.js";
import * as service from "./auth.service.js";
import {
  beginOAuth,
  clearOAuthCookie,
  finishOAuth,
  oauthOriginFromCookie,
  OAuthFlowError,
} from "./oauth.service.js";
import { isOAuthProvider, resolveOAuthOrigin } from "./oauth-urls.js";

function meta(req: Request) {
  return {
    ip: req.ip ?? null,
    userAgent: req.get("user-agent") ?? null,
    requestId: req.requestId,
  };
}

export async function login(req: Request, res: Response, next: NextFunction) {
  try {
    const { email, password } = req.body as { email: string; password: string };
    const result = await service.login(email, password, meta(req));
    setAccessCookie(res, result.tokens.accessToken);
    setRefreshCookie(res, result.tokens.refreshToken);
    setCsrfCookie(res);
    res.status(200).json(ok(result.user));
  } catch (err) {
    next(err);
  }
}

export async function logout(req: Request, res: Response, next: NextFunction) {
  try {
    const refresh = (req.cookies as Record<string, string | undefined> | undefined)?.[
      COOKIE_REFRESH
    ];
    if (req.ctx) {
      await service.logout(refresh, { userId: req.ctx.userId, meta: meta(req) });
    }
    clearAuthCookies(res);
    res.status(200).json(ok({ ok: true }));
  } catch (err) {
    next(err);
  }
}

export async function refresh(req: Request, res: Response, next: NextFunction) {
  try {
    const refresh = (req.cookies as Record<string, string | undefined> | undefined)?.[
      COOKIE_REFRESH
    ];
    const tokens = await service.refresh(refresh, meta(req));
    setAccessCookie(res, tokens.accessToken);
    setRefreshCookie(res, tokens.refreshToken);
    setCsrfCookie(res);
    res.status(200).json(ok({ ok: true }));
  } catch (err) {
    next(err);
  }
}

export async function me(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.ctx) throw new AppError("UNAUTHENTICATED", "Belum terautentikasi.", 401);
    const data = await service.me(req.ctx.userId, req.ctx.schoolId);
    res.status(200).json(ok(data));
  } catch (err) {
    next(err);
  }
}

export async function csrf(_req: Request, res: Response) {
  const token = setCsrfCookie(res);
  res.status(200).json(ok({ csrfToken: token }));
}

export async function forgotPassword(req: Request, res: Response, next: NextFunction) {
  try {
    const { email } = req.body as { email: string };
    await service.forgotPassword(email, meta(req));
    // Selalu kembalikan sukses agar tidak membocorkan email mana yang terdaftar.
    res.status(202).json(ok({ ok: true }));
  } catch (err) {
    next(err);
  }
}

export async function resetPassword(req: Request, res: Response, next: NextFunction) {
  try {
    const { token, password } = req.body as { token: string; password: string };
    await service.resetPassword(token, password, meta(req));
    res.status(200).json(ok({ ok: true }));
  } catch (err) {
    next(err);
  }
}

export async function verifyEmail(req: Request, res: Response, next: NextFunction) {
  try {
    const { token } = req.body as { token: string };
    await service.verifyEmail(token, meta(req));
    res.status(200).json(ok({ ok: true }));
  } catch (err) {
    next(err);
  }
}

export async function verifyEmailCode(req: Request, res: Response, next: NextFunction) {
  try {
    const { email, code } = req.body as VerifyEmailCodeInput;
    await service.verifyEmailCode(email, code, meta(req));
    res.status(200).json(ok({ ok: true }));
  } catch (err) {
    next(err);
  }
}

export async function resendVerification(req: Request, res: Response, next: NextFunction) {
  try {
    if (req.ctx) {
      // Saat sudah login, satu-satunya tujuan request ini adalah email, jadi beri tahu
      // jika gagal terkirim alih-alih berpura-pura berhasil.
      const sent = await service.sendVerificationEmail(req.ctx.userId);
      if (!sent) {
        throw new AppError(
          "INTERNAL_ERROR",
          "Gagal mengirim email verifikasi saat ini. Coba lagi beberapa menit lagi.",
          503,
        );
      }
    } else {
      const { email } = req.body as ResendVerificationInput;
      if (!email) {
        throw new AppError(
          "VALIDATION_ERROR",
          "Masukkan email yang Anda gunakan saat mendaftar.",
          400,
        );
      }
      // Balasan sama baik email terdaftar maupun tidak (mencegah enumerasi).
      await service.resendVerificationByEmail(email, meta(req));
    }
    res.status(202).json(ok({ ok: true }));
  } catch (err) {
    next(err);
  }
}

export async function register(req: Request, res: Response, next: NextFunction) {
  try {
    const input = req.body as RegisterInput;
    const result = await service.register(input, meta(req));
    res.status(201).json(
      ok({
        ...result,
        message:
          "Akun berhasil dibuat. Periksa email Anda untuk tautan dan kode 6 digit. Login kata sandi tetap tertutup sampai salah satunya digunakan.",
      }),
    );
  } catch (err) {
    next(err);
  }
}

export async function googleSignIn(req: Request, res: Response, next: NextFunction) {
  try {
    const { idToken } = req.body as GoogleSignInInput;
    const result = await service.googleSignIn(idToken, meta(req));
    setAccessCookie(res, result.tokens.accessToken);
    setRefreshCookie(res, result.tokens.refreshToken);
    setCsrfCookie(res);
    // 201 jika akun baru dibuat, 200 jika pengguna lama masuk.
    res.status(result.user.isNewUser ? 201 : 200).json(ok(result.user));
  } catch (err) {
    next(err);
  }
}

function loginUrl(reason: string, origin: string): string {
  const url = new URL("/login", origin);
  url.searchParams.set("error", reason);
  return url.toString();
}

export async function oauthStart(req: Request, res: Response) {
  const origin = resolveOAuthOrigin(req.query.origin, loadServerEnv().APP_URL);
  try {
    const provider = paramStr(req, "provider");
    if (!isOAuthProvider(provider)) {
      res.redirect(loginUrl("oauth_denied", origin));
      return;
    }
    const url = beginOAuth(provider, req.query.next, origin, res);
    res.redirect(url);
  } catch (err) {
    const reason = err instanceof OAuthFlowError ? err.reason : "oauth_unconfigured";
    res.redirect(loginUrl(reason, origin));
  }
}

export async function oauthCallback(req: Request, res: Response) {
  const providerRaw = typeof req.params.provider === "string" ? req.params.provider : "";
  const cookie = (req.cookies as Record<string, string | undefined> | undefined)?.[COOKIE_OAUTH];
  const origin = oauthOriginFromCookie(cookie, loadServerEnv().APP_URL);
  try {
    if (!isOAuthProvider(providerRaw)) throw new OAuthFlowError("oauth_denied");
    const code = typeof req.query.code === "string" ? req.query.code : undefined;
    const state = typeof req.query.state === "string" ? req.query.state : undefined;
    const result = await finishOAuth({
      provider: providerRaw,
      code,
      state,
      cookie,
      meta: meta(req),
    });
    setAccessCookie(res, result.accessToken);
    setRefreshCookie(res, result.refreshToken);
    setCsrfCookie(res);
    clearOAuthCookie(res);
    res.redirect(new URL(result.redirectPath, result.origin).toString());
  } catch (err) {
    clearOAuthCookie(res);
    const reason = err instanceof OAuthFlowError ? err.reason : "oauth_denied";
    res.redirect(loginUrl(reason, origin));
  }
}
