// Konteks per-request yang diturunkan dari middleware auth + tenant. Repositori,
// service, dan pencatat audit membaca dari sini — jangan pernah mengambil schoolId
// dari req.body / req.params.

import type { Types } from "mongoose";
import type { Role } from "@ruangku/types/roles";
import type { Permission } from "@ruangku/types/permissions";

export interface TenantContext {
  userId: Types.ObjectId;
  // Cakupan tenant. Bernilai null untuk request super-admin; route yang melewati
  // cakupan tenant menggunakan withSuperAdmin() dan memastikan nilai ini null di boundary.
  schoolId: Types.ObjectId | null;
  // Role yang sedang digunakan saat request (seorang user bisa memiliki beberapa role;
  // kita mencatat role aktifnya untuk audit). Untuk request super-admin nilainya "super_admin".
  role: Role;
  permissions: ReadonlySet<Permission>;
  ip: string | null;
  userAgent: string | null;
  requestId: string;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      ctx?: TenantContext;
    }
  }
}
