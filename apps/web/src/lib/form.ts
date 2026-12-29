import { zodResolver } from "@hookform/resolvers/zod";
import type { FieldValues, Path, Resolver, UseFormSetError } from "react-hook-form";
import type { z } from "zod";
import { ApiError } from "./api-client";

// Validasi form dengan skema @ruangku/validation bersama. Field form menyimpan
// nilai dari input (string dari <input type="date">, dll.); skema mem-parse dan
// mengkoersinya. @hookform/resolvers mengetik resolver berdasarkan input/output skema
// yang sengaja berbeda dari tipe field form, jadi resolver di-cast ke form di satu tempat ini.
export function schemaResolver<TValues extends FieldValues>(
  schema: z.ZodType<unknown, FieldValues>,
): Resolver<TValues> {
  return zodResolver(schema) as unknown as Resolver<TValues>;
}

// <input> kosong menghasilkan "". Field opsional Zod berformat (telepon, email,
// tanggal terkoersi) menolak "", sehingga input opsional yang kosong harus diubah
// menjadi undefined. Gunakan `register("phone", { setValueAs: blankToUndefined })`.
export function blankToUndefined(value: unknown): unknown {
  if (typeof value === "string" && value.trim() === "") return undefined;
  return value;
}

// Timestamp ISO → YYYY-MM-DD yang diharapkan oleh <input type="date">.
export function toDateInput(value: string | Date | null | undefined): string {
  if (!value) return "";
  const d = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return "";
  return d.toISOString().slice(0, 10);
}

export function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

export function errorMessage(err: unknown, fallback: string): string {
  return err instanceof ApiError ? err.message : fallback;
}

interface FlattenedZod {
  fieldErrors?: Record<string, string[] | undefined>;
}

// Memetakan detail VALIDATION_ERROR dari API (hasil `flatten()` Zod) ke field form
// agar pesan error tampil tepat di samping input. Mengembalikan true jika ada yang dipetakan.
export function applyServerErrors<T extends FieldValues>(
  err: unknown,
  setError: UseFormSetError<T>,
  fields: readonly Path<T>[],
): boolean {
  if (!(err instanceof ApiError) || err.code !== "VALIDATION_ERROR") return false;
  const details = err.details as FlattenedZod | undefined;
  const fieldErrors = details?.fieldErrors ?? {};
  let mapped = false;
  for (const field of fields) {
    const message = fieldErrors[field as string]?.[0];
    if (message) {
      setError(field, { type: "server", message });
      mapped = true;
    }
  }
  return mapped;
}

export function fullName(p: { firstName: string; lastName: string }): string {
  return `${p.firstName} ${p.lastName}`.trim();
}
