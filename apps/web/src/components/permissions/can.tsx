"use client";

import type { Permission } from "@ruangku/types/permissions";
import { useAuth } from "@/providers/auth-provider";
import { userCan, userCanAny } from "@/lib/permissions";

type CanProps = {
  fallback?: React.ReactNode;
  children: React.ReactNode;
} & (
  | { permission: Permission | readonly Permission[]; anyOf?: never }
  | { anyOf: readonly Permission[]; permission?: never }
);

// `permission` membutuhkan setiap key yang tercantum; `anyOf` membutuhkan minimal satu
// (untuk halaman yang diakses dengan cakupan berbeda, mis. `attendance:read:all` vs `:own_classes`).
export function Can({ permission, anyOf, fallback = null, children }: CanProps) {
  const { user } = useAuth();
  let allowed: boolean;
  if (anyOf) {
    allowed = userCanAny(user, anyOf);
  } else {
    const needed: readonly Permission[] = Array.isArray(permission)
      ? permission
      : [permission as Permission];
    allowed = needed.every((p) => userCan(user, p));
  }
  return <>{allowed ? children : fallback}</>;
}

// Versi hook dari <Can>, untuk membatasi aksi baris dan tombol secara inline.
export function useCan(): (permission: Permission) => boolean {
  const { user } = useAuth();
  return (permission) => userCan(user, permission);
}
