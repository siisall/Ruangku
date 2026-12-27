// Undangan "atur kata sandi" untuk akun yang dibuatkan oleh admin atas nama seseorang:
// guru, staf, atau orang tua yang ditambahkan ke sekolah, pemilik sekolah yang dibuat
// langsung oleh platform, atau admin platform.
//
// Akun sudah ada saat fungsi ini berjalan, sehingga undangan bersifat best-effort: jika
// token gagal disimpan atau email gagal terkirim, kegagalan dicatat di log dan pemanggil
// tetap melanjutkan alur (pengguna masih bisa memakai "Lupa kata sandi").
// Mengembalikan apakah email berhasil dikirim.

import type { Types } from "mongoose";
import { School, SingleUseToken } from "@ruangku/db";
import { loadServerEnv } from "@ruangku/config/server";
import { generateSingleUseToken } from "../utils/jwt.js";
import { accountInviteTtlMinutes, expiresIn } from "../utils/token-ttl.js";
import { logger } from "../utils/logger.js";
import { trySendEmail } from "./email/deliver.js";
import { accountInviteTemplate } from "./email/templates.js";

export interface InviteTarget {
  _id: Types.ObjectId;
  email: string;
  firstName: string;
}

export async function sendAccountInvite(input: {
  user: InviteTarget;
  /** "guru", "staf", "orang tua", ... */
  roleLabel: string;
  /** Sekolah yang menambahkan; null untuk akun platform. */
  schoolId: Types.ObjectId | null;
}): Promise<boolean> {
  const { user } = input;
  try {
    const env = loadServerEnv();
    const { token, hash } = generateSingleUseToken();
    await SingleUseToken.create({
      userId: user._id,
      purpose: "password_reset",
      tokenHash: hash,
      expiresAt: expiresIn(accountInviteTtlMinutes()),
    });
    const school = input.schoolId ? await School.findById(input.schoolId).select("name") : null;
    const link = `${env.APP_URL}/reset-password?token=${encodeURIComponent(token)}`;
    return await trySendEmail(
      {
        to: user.email,
        ...accountInviteTemplate({
          name: user.firstName,
          email: user.email,
          roleLabel: input.roleLabel,
          schoolName: school?.name ?? null,
          link,
        }),
      },
      "undangan akun",
      { userId: user._id.toString() },
    );
  } catch (err) {
    logger.warn(
      { userId: user._id.toString(), err: err instanceof Error ? err.message : String(err) },
      "undangan akun: gagal menerbitkan tautan atur kata sandi",
    );
    return false;
  }
}
