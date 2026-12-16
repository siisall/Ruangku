// Helper hari UTC. Tanggal absensi disimpan pada pukul 00:00 UTC.

export function startOfDayUtc(d: Date): Date {
  const x = new Date(d);
  x.setUTCHours(0, 0, 0, 0);
  return x;
}

/** Rentang inklusif [from, to] dalam satuan hari UTC penuh; default `days` hari terakhir. */
export function dayRange(from: Date | undefined, to: Date | undefined, days = 90) {
  const end = startOfDayUtc(to ?? new Date());
  const start = from ? startOfDayUtc(from) : new Date(end.getTime() - (days - 1) * 86_400_000);
  return { from: start, to: end };
}

/**
 * Rentang tahun ajaran yang dipotong hingga hari ini (hari UTC penuh). Absensi bisa
 * bertanggal ke depan — izin yang disetujui menulis hari "excused" di muka — dan
 * hari yang belum terjadi tidak boleh dihitung ke rasio. Dipakai oleh rapor
 * dan dashboard siswa/orang tua agar sinkron dengan tab absensi yang tidak pernah melihat lewat hari ini.
 */
export function yearToDateRange(start: Date, end: Date, now = new Date()) {
  const today = startOfDayUtc(now);
  return { from: startOfDayUtc(start), to: end < today ? end : today };
}

/**
 * Filter Mongo untuk rentang tanggal `from`-`to` di mana kedua ujungnya adalah hari UTC penuh:
 * `to` mencakup seluruh hari tersebut (`to` = 2026-11-07 tetap menyertakan semua data
 * yang ditulis pada tanggal 7), sehingga batas atasnya adalah tengah malam hari berikutnya (eksklusif).
 */
export function inclusiveDayFilter(
  from: Date | undefined,
  to: Date | undefined,
): { $gte?: Date; $lt?: Date } | null {
  if (!from && !to) return null;
  return {
    ...(from ? { $gte: startOfDayUtc(from) } : {}),
    ...(to ? { $lt: new Date(startOfDayUtc(to).getTime() + 86_400_000) } : {}),
  };
}

export function monthStartUtc(now = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}
