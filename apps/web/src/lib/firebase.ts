// Singleton Firebase web SDK — hanya dipakai untuk login Google.
//
// Semua import Firebase dilakukan secara lazy di dalam startGoogleSignIn agar
// SDK tidak ikut masuk ke bundle halaman marketing. Fungsi ini hanya
// mengembalikan ID token untuk diteruskan ke POST /auth/google; selain itu
// tidak ada sesi Firebase yang disimpan.

import { env, isFirebaseConfigured } from "./env";

export class GoogleSignInUnavailableError extends Error {
  constructor() {
    super("Login Google belum dikonfigurasi di situs ini.");
    this.name = "GoogleSignInUnavailableError";
  }
}

export class GoogleSignInCancelledError extends Error {
  constructor() {
    super("Login Google dibatalkan.");
    this.name = "GoogleSignInCancelledError";
  }
}

interface FirebaseAppLike {
  options: { projectId?: string };
}

let cachedApp: FirebaseAppLike | null = null;

async function getFirebaseApp(): Promise<FirebaseAppLike> {
  if (cachedApp) return cachedApp;
  if (!isFirebaseConfigured()) throw new GoogleSignInUnavailableError();
  const { initializeApp, getApps, getApp } = await import("firebase/app");
  const existing = getApps();
  cachedApp =
    existing.length > 0
      ? (getApp() as FirebaseAppLike)
      : (initializeApp({
          apiKey: env.FIREBASE_API_KEY,
          authDomain: env.FIREBASE_AUTH_DOMAIN,
          projectId: env.FIREBASE_PROJECT_ID,
          appId: env.FIREBASE_APP_ID,
        }) as FirebaseAppLike);
  return cachedApp;
}

export async function startGoogleSignIn(): Promise<{ idToken: string }> {
  await getFirebaseApp();
  const { getAuth, GoogleAuthProvider, signInWithPopup } = await import("firebase/auth");
  const provider = new GoogleAuthProvider();
  // Kita hanya butuh ID token; selalu tampilkan pemilih akun agar pengguna di
  // perangkat bersama bisa memilih akun berbeda saat login ulang.
  provider.setCustomParameters({ prompt: "select_account" });

  try {
    const result = await signInWithPopup(getAuth(), provider);
    const idToken = await result.user.getIdToken();
    return { idToken };
  } catch (err) {
    const code = (err as { code?: string }).code ?? "";
    if (
      code === "auth/popup-closed-by-user" ||
      code === "auth/cancelled-popup-request" ||
      code === "auth/user-cancelled"
    ) {
      throw new GoogleSignInCancelledError();
    }
    throw err;
  }
}

// Setelah pertukaran token ke API berhasil, sesi Firebase di browser tidak lagi
// dibutuhkan. Keluar agar klik berikutnya membuka pemilih akun dengan bersih.
export async function signOutFromFirebase(): Promise<void> {
  if (!cachedApp) return;
  const { getAuth, signOut } = await import("firebase/auth");
  try {
    await signOut(getAuth());
  } catch {
    /* upaya terbaik */
  }
}
