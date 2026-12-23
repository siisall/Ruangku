// Production membangun index secara eksplisit saat boot. Opsi autoIndex
// Mongoose dimatikan di sana (lihat connectDb), sementara idempotensi tagihan / slip gaji,
// keunikan nomor induk & ID pegawai, serta TTL token semuanya bergantung pada
// keberadaan index. Development tetap mengaktifkan autoIndex, jadi fungsi ini no-op di sana.

import { createAllIndexes, type IndexBuildResult } from "@ruangku/db";
import type { ServerEnv } from "@ruangku/config/server";
import { logger } from "../utils/logger.js";

export async function ensureIndexesOnBoot(
  env: Pick<ServerEnv, "NODE_ENV">,
): Promise<IndexBuildResult | null> {
  if (env.NODE_ENV !== "production") return null;
  try {
    const result = await createAllIndexes();
    if (result.failed.length > 0) {
      // Berisik tapi tidak fatal: API tetap melayani request, dan operator bisa memperbaiki
      // index yang konflik (seringkali index lama dengan opsi berbeda).
      logger.error(
        { failed: result.failed, models: result.models },
        "index build failed for some models — unique / TTL guarantees may be missing",
      );
    } else {
      logger.info({ models: result.models }, "indexes ensured");
    }
    return result;
  } catch (err) {
    logger.error({ err }, "index build failed — unique / TTL guarantees may be missing");
    return null;
  }
}
