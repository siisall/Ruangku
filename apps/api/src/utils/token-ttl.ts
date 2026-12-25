// Masa berlaku tautan sekali pakai yang dikirim Ruangku melalui email, dalam menit,
// dibaca dari variabel lingkungan yang dikonfigurasi. Kode yang menerbitkan token dan email
// yang mencantumkan waktu kedaluwarsanya sama-sama membacanya dari sini agar tidak berbeda.

import { loadServerEnv } from "@ruangku/config/server";

export function passwordResetTtlMinutes(): number {
  return loadServerEnv().PASSWORD_RESET_TTL_MIN;
}

/**
 * Tautan pertama "atur kata sandi" untuk akun baru. Ini adalah token reset kata sandi,
 * tetapi pengguna tidak memintanya dan mungkin tidak langsung membukanya, jadi masa
 * berlakunya 24 kali lebih lama dari tautan reset biasa (24 jam secara default).
 */
export function accountInviteTtlMinutes(): number {
  return passwordResetTtlMinutes() * 24;
}

export function emailVerificationTtlMinutes(): number {
  return loadServerEnv().EMAIL_VERIFICATION_TTL_HOURS * 60;
}

export function adminTransferTtlMinutes(): number {
  return loadServerEnv().ADMIN_TRANSFER_TTL_HOURS * 60;
}

export function expiresIn(minutes: number, now = Date.now()): Date {
  return new Date(now + minutes * 60_000);
}

/** 60 → "1 jam", 1440 → "24 jam", 30 → "30 menit", 90 → "90 menit". */
export function formatDuration(minutes: number): string {
  if (minutes >= 60 && minutes % 60 === 0) {
    const hours = minutes / 60;
    return `${hours} jam`;
  }
  return `${minutes} menit`;
}
