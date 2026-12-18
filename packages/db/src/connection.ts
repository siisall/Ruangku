import mongoose, { type ConnectOptions } from "mongoose";

let connecting: Promise<typeof mongoose> | null = null;

export async function connectDb(
  uri: string,
  options: ConnectOptions = {},
): Promise<typeof mongoose> {
  if (mongoose.connection.readyState === 1) return mongoose;
  if (!connecting) {
    mongoose.set("strictQuery", true);
    connecting = mongoose.connect(uri, {
      autoIndex: process.env.NODE_ENV !== "production",
      ...options,
    });
  }
  return connecting;
}

export async function disconnectDb(): Promise<void> {
  if (mongoose.connection.readyState === 0) return;
  await mongoose.disconnect();
  connecting = null;
}

export interface IndexBuildResult {
  models: number;
  failed: { model: string; error: string }[];
}

/**
 * Membangun semua index yang dideklarasikan pada setiap model terdaftar (unique, TTL, compound).
 * `createIndexes` hanya menambahkan index yang belum ada — tidak pernah menghapus index,
 * berbeda dengan `syncIndexes`. Production terhubung dengan `autoIndex: false`, jadi API
 * memanggil ini saat boot; tanpanya database production baru tidak akan punya unique index sama sekali.
 * Kegagalan per model dikumpulkan, tidak langsung dilempar.
 */

export async function createAllIndexes(): Promise<IndexBuildResult> {
  const names = mongoose.modelNames();
  const failed: IndexBuildResult["failed"] = [];
  await Promise.all(
    names.map(async (name) => {
      try {
        await mongoose.model(name).createIndexes();
      } catch (err) {
        failed.push({ model: name, error: err instanceof Error ? err.message : String(err) });
      }
    }),
  );
  return { models: names.length, failed };
}
