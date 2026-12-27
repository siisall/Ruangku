import { Router } from "express";
import { validate } from "../../middleware/validate.js";
import { optionalAuth, requireAuth, requireAuthForSignOut } from "../../middleware/auth.js";
import { authRateLimit } from "../../middleware/rate-limit.js";
import {
  loginSchema,
  registerSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  verifyEmailSchema,
  verifyEmailCodeSchema,
  googleSignInSchema,
  resendVerificationSchema,
} from "@ruangku/validation/auth";
import * as controller from "./auth.controller.js";

export const authRouter: Router = Router();

authRouter.post("/login", authRateLimit, validate({ body: loginSchema }), controller.login);
authRouter.post(
  "/register",
  authRateLimit,
  validate({ body: registerSchema }),
  controller.register,
);
authRouter.post(
  "/google",
  authRateLimit,
  validate({ body: googleSignInSchema }),
  controller.googleSignIn,
);
authRouter.post("/logout", requireAuthForSignOut, controller.logout);
authRouter.post("/refresh", authRateLimit, controller.refresh);
authRouter.get("/me", requireAuth, controller.me);
authRouter.get("/csrf", controller.csrf);

authRouter.post(
  "/forgot-password",
  authRateLimit,
  validate({ body: forgotPasswordSchema }),
  controller.forgotPassword,
);
authRouter.post(
  "/reset-password",
  authRateLimit,
  validate({ body: resetPasswordSchema }),
  controller.resetPassword,
);
authRouter.post(
  "/verify-email",
  authRateLimit,
  validate({ body: verifyEmailSchema }),
  controller.verifyEmail,
);
authRouter.post(
  "/verify-email/code",
  authRateLimit,
  validate({ body: verifyEmailCodeSchema }),
  controller.verifyEmailCode,
);
authRouter.get("/oauth/:provider", authRateLimit, controller.oauthStart);
authRouter.get("/oauth/:provider/callback", authRateLimit, controller.oauthCallback);
// Sudah login: kirim ulang ke akun sesi. Belum login (login kata sandi menjawab
// EMAIL_NOT_VERIFIED, sehingga belum ada sesi): kirim { email }. Balasannya sama
// baik email tersebut punya akun maupun tidak.
authRouter.post(
  "/verify-email/resend",
  authRateLimit,
  optionalAuth,
  validate({ body: resendVerificationSchema }),
  controller.resendVerification,
);
