// Firebase Admin SDK — hanya digunakan untuk memverifikasi Google ID token yang dikirim
// ke POST /auth/google.
//
// Ketiga variabel FIREBASE_PROJECT_ID / FIREBASE_CLIENT_EMAIL / FIREBASE_PRIVATE_KEY
// harus diisi bersamaan. Jika ada yang kosong, login Google dianggap nonaktif
// (endpoint mengembalikan 503). Ini memungkinkan development lokal berjalan tanpa
// kredensial Firebase.
//
// SDK dimuat secara lazy pada login pertama melalui endpoint ini, bukan saat API
// mulai berjalan. firebase-admin menarik jwks-rsa yang me-require() `jose` (ESM-only);
// beberapa runtime serverless (loader function Vercel) menolaknya, sehingga import
// top-level akan menjatuhkan seluruh API saat boot.

import { loadServerEnv } from "@ruangku/config/server";
import type * as FirebaseAppSdk from "firebase-admin/app";
import type * as FirebaseAuthSdk from "firebase-admin/auth";
import type { App } from "firebase-admin/app";
import type { Auth, DecodedIdToken } from "firebase-admin/auth";
import { AppError } from "../utils/envelope.js";

let cachedApp: App | null = null;
let cachedAuth: Auth | null = null;

export function isGoogleSignInEnabled(): boolean {
  const env = loadServerEnv();
  return Boolean(env.FIREBASE_PROJECT_ID && env.FIREBASE_CLIENT_EMAIL && env.FIREBASE_PRIVATE_KEY);
}

async function getFirebaseAuth(): Promise<Auth> {
  if (cachedAuth) return cachedAuth;
  const env = loadServerEnv();
  if (!env.FIREBASE_PROJECT_ID || !env.FIREBASE_CLIENT_EMAIL || !env.FIREBASE_PRIVATE_KEY) {
    throw new AppError("INTERNAL_ERROR", "Login Google belum dikonfigurasi di server ini.", 503);
  }
  let sdk: [typeof FirebaseAppSdk, typeof FirebaseAuthSdk];
  try {
    sdk = await Promise.all([import("firebase-admin/app"), import("firebase-admin/auth")]);
  } catch {
    throw new AppError("INTERNAL_ERROR", "Login Google tidak tersedia di server ini.", 503);
  }
  const [{ initializeApp, cert, getApps }, { getAuth }] = sdk;
  if (!cachedApp) {
    // getApps() mencegah inisialisasi ulang saat dev ketika restart tsx
    // dapat mengeksekusi ulang kode level modul.
    const existing = getApps();
    cachedApp =
      existing[0] ??
      initializeApp({
        credential: cert({
          projectId: env.FIREBASE_PROJECT_ID,
          clientEmail: env.FIREBASE_CLIENT_EMAIL,
          privateKey: env.FIREBASE_PRIVATE_KEY,
        }),
        projectId: env.FIREBASE_PROJECT_ID,
      });
  }
  cachedAuth = getAuth(cachedApp);
  return cachedAuth;
}

export interface VerifiedGoogleIdentity {
  uid: string;
  email: string;
  emailVerified: boolean;
  name: string | null;
  picture: string | null;
}

export async function verifyGoogleIdToken(idToken: string): Promise<VerifiedGoogleIdentity> {
  // Masalah konfigurasi / SDK muncul sebagai 503, bukan sebagai token tidak valid.
  const auth = await getFirebaseAuth();
  let decoded: DecodedIdToken;
  try {
    // checkRevoked=true membuat verifyIdToken menghubungi backend Auth untuk memastikan
    // token belum dicabut. Menambah satu panggilan jaringan per login, tetapi
    // dapat menangkap replay token yang dicuri.
    decoded = await auth.verifyIdToken(idToken, true);
  } catch {
    throw new AppError("UNAUTHENTICATED", "Token login Google tidak valid atau kedaluwarsa.", 401);
  }

  if (decoded.firebase.sign_in_provider !== "google.com") {
    throw new AppError(
      "UNAUTHENTICATED",
      "Hanya login Google yang didukung melalui endpoint ini.",
      401,
    );
  }
  if (!decoded.email) {
    throw new AppError("UNAUTHENTICATED", "Akun Google tidak memiliki alamat email.", 401);
  }
  if (!decoded.email_verified) {
    throw new AppError("UNAUTHENTICATED", "Email akun Google belum diverifikasi.", 401);
  }

  return {
    uid: decoded.uid,
    email: decoded.email.toLowerCase(),
    emailVerified: Boolean(decoded.email_verified),
    name: typeof decoded.name === "string" ? decoded.name : null,
    picture: typeof decoded.picture === "string" ? decoded.picture : null,
  };
}
