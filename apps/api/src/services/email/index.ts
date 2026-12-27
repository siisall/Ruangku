// Abstraksi layanan email (Resend utama, SMTP sebagai fallback,
// dan transport console saat dev jika keduanya belum dikonfigurasi).

import { loadServerEnv } from "@ruangku/config/server";
import { logger } from "../../utils/logger.js";
import { resendTransport } from "./transport.resend.js";
import { smtpTransport } from "./transport.smtp.js";
import { consoleTransport } from "./transport.console.js";

export interface EmailMessage {
  to: string | string[];
  subject: string;
  html: string;
  text: string;
}

export interface EmailTransport {
  name: string;
  send(msg: EmailMessage): Promise<{ id: string }>;
}

let cached: EmailTransport | null = null;

export function getEmailTransport(): EmailTransport {
  if (cached) return cached;
  const env = loadServerEnv();
  if (env.RESEND_API_KEY) {
    cached = resendTransport(env.RESEND_API_KEY, env.EMAIL_FROM);
  } else if (env.SMTP_HOST) {
    cached = smtpTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT ?? 587,
      user: env.SMTP_USER ?? "",
      pass: env.SMTP_PASS ?? "",
      secure: env.SMTP_SECURE,
      from: env.EMAIL_FROM,
    });
  } else {
    cached = consoleTransport(env.EMAIL_FROM);
  }
  logger.info({ transport: cached.name }, "transport email dipilih");
  return cached;
}

export async function sendEmail(msg: EmailMessage): Promise<{ id: string }> {
  return getEmailTransport().send(msg);
}

// Re-export untuk test: bersihkan transport yang di-cache agar perubahan env berlaku.
export function _resetEmailTransportForTests(): void {
  cached = null;
}
