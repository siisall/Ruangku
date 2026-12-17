// Helper formatting sisi browser; mencerminkan apps/api/src/utils/format.ts agar
// tampilan halaman web sesuai dengan output PDF. Default = IDR / id-ID.

export function formatCurrency(amount: number, locale = "id-ID", currency = "IDR"): string {
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    minimumFractionDigits: 0,
  }).format(amount);
}

export function formatDate(d: string | Date, locale = "id-ID"): string {
  const date = typeof d === "string" ? new Date(d) : d;
  return new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(date);
}

const MONTHS = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

export function monthName(month: number): string {
  return MONTHS[month - 1] ?? String(month);
}
