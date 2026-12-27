// Template email teks biasa + HTML sederhana. Fase selanjutnya dapat ditingkatkan ke
// React Email; fase ini dibuat sederhana agar mudah dipindahkan antar penyedia email.

import { loadServerEnv } from "@ruangku/config/server";
import {
  accountInviteTtlMinutes,
  adminTransferTtlMinutes,
  emailVerificationTtlMinutes,
  formatDuration,
  passwordResetTtlMinutes,
} from "../../utils/token-ttl.js";

function appUrl(): string {
  const env = loadServerEnv();
  return env.APP_URL;
}

function layout(title: string, body: string): string {
  return `<!doctype html><html><body style="font-family: -apple-system, system-ui, sans-serif; max-width: 560px; margin: 0 auto; padding: 32px; color: #111;">
  <div style="border: 1px solid #e5e5e5; border-radius: 12px; padding: 32px; background: #fff;">
    <div style="font-weight:700; font-size: 18px; margin-bottom: 24px; color: #3457D5;">Ruangku</div>
    <h1 style="font-size:20px; margin: 0 0 16px;">${escape(title)}</h1>
    <div style="font-size:14px; line-height:1.6; color:#333;">${body}</div>
    <hr style="border:none; border-top: 1px solid #eee; margin: 24px 0;">
    <div style="font-size:12px; color:#888;">© ${new Date().getFullYear()} Ruangku · <a href="${appUrl()}" style="color:#3457D5">ruangku.id</a>
    </div>
  </div>
</body></html>`;
}

function escape(s: string): string {
  return s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function actionButton(label: string, href: string): string {
  return `<p style="margin: 24px 0"><a href="${href}" style="background:#3457D5; color:#fff; padding: 10px 18px; border-radius:8px; text-decoration:none; font-weight: 600; display:inline-block;">${escape(label)}</a></p><p style="font-size:12px; color:#666;">Atau tempel tautan ini:<br><span style="word-break: break-all;">${href}</span></p>`;
}

export function verifyEmailTemplate(name: string, link: string, code?: string) {
  const title = "Verifikasi email Anda";
  const ttl = formatDuration(emailVerificationTtlMinutes());
  const codeBlock = code
    ? `<p>Atau masukkan kode ini di halaman verifikasi:</p><p style="font-size:28px; letter-spacing:6px; font-weight:700;">${escape(code)}</p>`
    : "";
  const html = layout(
    title,
    `<p>Halo ${escape(name)},</p><p>Konfirmasikan alamat email ini untuk akun Ruangku Anda.</p>${codeBlock}${actionButton("Verifikasi email", link)}<p style="font-size:12px; color:#666;">Berlaku selama ${ttl}.</p>`,
  );
  const text = code
    ? `Halo ${name},\n\nKode verifikasi Anda adalah ${code}.\n\nAtau buka: ${link}\n\nBerlaku selama ${ttl}.\n\n– Ruangku`
    : `Halo ${name},\n\nVerifikasi email Anda: ${link}\n\nBerlaku selama ${ttl}.\n\n– Ruangku`;
  return { subject: "Verifikasi email Ruangku Anda", html, text };
}

export function passwordResetTemplate(name: string, link: string) {
  const ttl = formatDuration(passwordResetTtlMinutes());
  const html = layout(
    "Atur ulang kata sandi Anda",
    `<p>Halo ${escape(name)},</p><p>Kami menerima permintaan untuk mengatur ulang kata sandi Ruangku Anda. Klik di bawah untuk memilih kata sandi baru.</p>${actionButton("Atur ulang kata sandi", link)}<p style="font-size:12px; color:#666;">Jika Anda tidak meminta ini, abaikan email ini. Tautan berlaku selama ${ttl}.</p>`,
  );
  const text = `Halo ${name},\n\nAtur ulang kata sandi Anda: ${link}\n\nTautan ini berlaku selama ${ttl}.\n\n– Ruangku`;
  return { subject: "Atur ulang kata sandi Ruangku Anda", html, text };
}

/**
 * Akun baru yang dibuatkan oleh admin (guru, staf, orang tua, pemilik sekolah,
 * admin platform). Tautan membuka halaman atur kata sandi dan berlaku selama
 * durasi token undangan (accountInviteTtlMinutes).
 */
export function accountInviteTemplate(input: {
  name: string;
  email: string;
  /** "guru", "orang tua", ... — peran saat ditambahkan. */
  roleLabel: string;
  /** Sekolah yang menambahkan; null untuk akun platform. */
  schoolName: string | null;
  link: string;
}) {
  const ttl = formatDuration(accountInviteTtlMinutes());
  const where = input.schoolName ? `${input.schoolName} di Ruangku` : "Ruangku";
  const loginUrl = `${appUrl()}/login`;
  const html = layout(
    "Atur kata sandi Ruangku Anda",
    `<p>Halo ${escape(input.name)},</p><p>Anda telah ditambahkan ke <strong>${escape(where)}</strong> sebagai ${escape(input.roleLabel)}. Email masuk Anda adalah <strong>${escape(input.email)}</strong>. Pilih kata sandi untuk menyelesaikan penyiapan akun Anda.</p>${actionButton("Atur kata sandi", input.link)}<p style="font-size:12px; color:#666;">Tautan ini berlaku selama ${ttl} dan hanya dapat digunakan sekali. Jika kedaluwarsa, gunakan "Lupa kata sandi" di <a href="${loginUrl}" style="color:#3457D5">halaman masuk</a> untuk mendapatkan yang baru.</p>`,
  );
  const text = `Halo ${input.name},\n\nAnda telah ditambahkan ke ${where} sebagai ${input.roleLabel}. Email masuk Anda adalah ${input.email}.\n\nAtur kata sandi Anda: ${input.link}\n\nTautan ini berlaku selama ${ttl} dan hanya dapat digunakan sekali. Jika kedaluwarsa, gunakan "Lupa kata sandi" di ${loginUrl} untuk mendapatkan yang baru.\n\n– Ruangku`;
  const subject = input.schoolName
    ? `Atur kata sandi Ruangku Anda untuk ${input.schoolName}`
    : "Atur kata sandi Ruangku Anda";
  return { subject, html, text };
}

export function schoolPendingTemplate(adminName: string, schoolName: string) {
  const html = layout(
    "Pendaftaran diterima",
    `<p>Halo ${escape(adminName)},</p><p>Kami telah menerima pendaftaran untuk <strong>${escape(schoolName)}</strong>. Super admin Ruangku akan segera meninjaunya. Anda akan menerima email lagi setelah disetujui (atau jika kami memerlukan informasi tambahan).</p>`,
  );
  const text = `Halo ${adminName},\n\nKami telah menerima pendaftaran untuk ${schoolName}. Anda akan menerima email lagi setelah disetujui.\n\n– Ruangku`;
  return { subject: "Pendaftaran Ruangku Anda sedang ditinjau", html, text };
}

export function schoolApprovedTemplate(adminName: string, schoolName: string, loginUrl: string) {
  const html = layout(
    "Sekolah Anda sudah aktif di Ruangku",
    `<p>Halo ${escape(adminName)},</p><p><strong>${escape(schoolName)}</strong> telah disetujui. Anda dapat masuk dan mulai mengatur sekolah Anda.</p>${actionButton("Masuk ke Ruangku", loginUrl)}`,
  );
  const text = `Halo ${adminName},\n\n${schoolName} telah disetujui. Masuk: ${loginUrl}\n\n– Ruangku`;
  return { subject: `${schoolName} disetujui di Ruangku`, html, text };
}

export function schoolRejectedTemplate(adminName: string, schoolName: string, reason: string) {
  const html = layout(
    "Pembaruan pendaftaran",
    `<p>Halo ${escape(adminName)},</p><p>Mohon maaf, kami belum dapat menyetujui <strong>${escape(schoolName)}</strong> saat ini.</p><p style="background:#fef3f2; border:1px solid #fed7d3; padding:12px; border-radius:8px;"><strong>Alasan:</strong> ${escape(reason)}</p><p>Jika Anda merasa ini sebuah kekeliruan, balas email ini agar kami dapat meninjaunya kembali.</p>`,
  );
  const text = `Halo ${adminName},\n\nMohon maaf, kami belum dapat menyetujui ${schoolName} saat ini.\n\nAlasan: ${reason}\n\n– Ruangku`;
  return { subject: `Pembaruan pendaftaran Ruangku Anda – ${schoolName}`, html, text };
}

export function adminTransferTemplate(
  targetName: string,
  fromName: string,
  schoolName: string,
  link: string,
) {
  const ttl = formatDuration(adminTransferTtlMinutes());
  const html = layout(
    "Anda dinominasikan sebagai admin Ruangku",
    `<p>Halo ${escape(targetName)},</p><p>${escape(fromName)} telah menominasikan Anda sebagai admin baru untuk <strong>${escape(schoolName)}</strong> di Ruangku. Terima peran di bawah — tautan ini berlaku selama ${ttl}.</p>${actionButton("Terima peran admin", link)}`,
  );
  const text = `Halo ${targetName},\n\n${fromName} telah menominasikan Anda sebagai admin baru untuk ${schoolName}. Terima di sini: ${link}\n\nTautan ini berlaku selama ${ttl}.\n\n– Ruangku`;
  return { subject: `Terima peran admin Ruangku untuk ${schoolName}`, html, text };
}

export function announcementTemplate(
  name: string,
  schoolName: string,
  title: string,
  body: string,
  link: string,
) {
  const paragraphs = body
    .split(/\n{2,}/u)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `<p>${escape(p).replaceAll("\n", "<br>")}</p>`)
    .join("");
  const html = layout(
    title,
    `<p>Halo ${escape(name)},</p><p style="font-size:12px; color:#666;">Pengumuman dari <strong>${escape(schoolName)}</strong></p>${paragraphs}${actionButton("Lihat pengumuman", link)}`,
  );
  const text = `Halo ${name},\n\nPengumuman dari ${schoolName}: ${title}\n\n${body}\n\nLihat: ${link}\n\n– Ruangku`;
  return { subject: `[${schoolName}] ${title}`, html, text };
}
