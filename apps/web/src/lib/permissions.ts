import type { Permission } from "@ruangku/types/permissions";
import type { Role } from "@ruangku/types/roles";

export interface AuthUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: Role | null;
  schoolId: string | null;
  permissions: Permission[];
  emailVerifiedAt: Date | null;
  avatarUrl: string | null;
}

export function userCan(user: AuthUser | null, permission: Permission): boolean {
  if (!user) return false;
  return user.permissions.includes(permission);
}

export function userCanAny(user: AuthUser | null, permissions: readonly Permission[]): boolean {
  if (!user) return false;
  return permissions.some((p) => user.permissions.includes(p));
}
