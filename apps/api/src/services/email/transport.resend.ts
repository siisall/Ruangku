import { Resend } from "resend";
import { logger } from "../../utils/logger.js";
import type { EmailMessage, EmailTransport } from "./index.js";

export function resendTransport(apiKey: string, from: string): EmailTransport {
  const client = new Resend(apiKey);
  return {
    name: "resend",
    async send(msg: EmailMessage) {
      const { data, error } = await client.emails.send({
        from,
        to: Array.isArray(msg.to) ? msg.to : [msg.to],
        subject: msg.subject,
        html: msg.html,
        text: msg.text,
      });
      if (error) {
        // Kegagalan dev paling umum di Resend adalah "The domain is not verified" —
        // catat error lengkap agar alasan aslinya terlihat alih-alih pesan generik.
        // Dua solusi: verifikasi domain EMAIL_FROM di dashboard Resend, atau atur
        // EMAIL_FROM ke "Ruangku <onboarding@resend.dev>" (pengirim sandbox Resend,
        // yang hanya mengirim ke alamat email pemilik akun Resend).
        logger.error(
          { err: error, from, to: msg.to, subject: msg.subject },
          "[email/resend] pengiriman gagal",
        );
        throw new Error(`Pengiriman Resend gagal: ${error.message}`);
      }
      return { id: data?.id ?? "unknown" };
    },
  };
}
