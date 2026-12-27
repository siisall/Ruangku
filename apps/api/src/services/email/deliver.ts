// Pengiriman best-effort untuk email yang dikirim setelah perubahan tersimpan (akun baru,
// permintaan reset kata sandi, persetujuan sekolah, ...). Gangguan penyedia tidak boleh
// mengubah perubahan yang sudah tersimpan menjadi 500: pemanggil akan mencoba ulang dan
// terkena "already exists", atau — untuk lupa kata sandi — mengetahui bahwa email tersebut
// memiliki akun. Kegagalan dicatat di log dan alur tetap berjalan.
//
// Dipisahkan dari ./index.ts agar test yang me-mock `sendEmail` juga mencakup fungsi ini.

import { logger } from "../../utils/logger.js";
import { sendEmail, type EmailMessage } from "./index.js";

/** Mengirim `msg`; mengembalikan false (setelah mencatat log) alih-alih melempar error. */
export async function trySendEmail(
  msg: EmailMessage,
  label: string,
  context: Record<string, unknown> = {},
): Promise<boolean> {
  try {
    await sendEmail(msg);
    return true;
  } catch (err) {
    logger.warn(
      { ...context, err: err instanceof Error ? err.message : String(err) },
      `${label}: email gagal terkirim`,
    );
    return false;
  }
}
