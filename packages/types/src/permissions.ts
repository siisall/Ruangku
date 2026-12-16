// Semua key permission yang dikenali oleh Ruangku. Perbarui daftar ini di seluruh sistem.

export const PERMISSIONS = [
  // Platform - khusus super_admin
  "school:approve",
  "school:reject",
  "school:suspend",
  "school:read_all",
  "school:create_direct",
  "audit_log:read:all",
  "admin_transfer:force",
  "user:read_all",
  "user:invite_platform",
  "user:suspend",
  "user:assign_role",
  "system_setting:read",
  "system_setting:write",

  // Tenant - sekolah & akademik
  "school:read:tenant",
  "school:update:tenant",
  "academic_year:create",
  "academic_year:update",
  "academic_year:delete",
  "academic_year:read",
  "class:create",
  "class:update",
  "class:delete",
  "class:read",
  "class:assign_teacher",
  "section:create",
  "section:update",
  "section:delete",
  "section:read",
  "subject:create",
  "subject:update",
  "subject:delete",
  "subject:read",

  // Tenant - pengguna / SDM
  "student:create",
  "student:read",
  "student:update",
  "student:delete",
  "teacher:create",
  "teacher:read",
  "teacher:update",
  "teacher:delete",
  "parent:create",
  "parent:read",
  "parent:update",
  "parent:delete",
  "staff:create",
  "staff:read",
  "staff:update",
  "staff:delete",

  // Tenant - absensi & akademik
  "attendance:mark",
  "attendance:read:own_classes",
  "attendance:read:all",
  "staff_attendance:mark",
  "staff_attendance:read:own",
  "staff_attendance:read:all",
  "grade:enter",
  "grade:read:own_classes",
  "grade:read:all",
  "remark:create",
  "remark:read:own_classes",
  "remark:read:all",
  "exam:create",
  "exam:update",
  "exam:delete",
  "exam:read",

  // Tenant - keuangan
  "fee_structure:create",
  "fee_structure:update",
  "fee_structure:read",
  "fee:collect",
  "fee:read:own",
  "fee:read:tenant",
  "fee:waive",
  "salary_structure:create",
  "salary_structure:update",
  "salary_structure:read",
  "salary:read:own",
  "salary:read:all",
  "salary:pay",

  // Tenant - jadwal, izin/cuti, penerimaan siswa baru
  "timetable:read",
  "timetable:manage",
  "leave:request",
  "leave:approve",
  "leave:read:all",
  "admissions:read",
  "admissions:manage",

  // Tenant - perpustakaan, transportasi, asrama
  "library:read",
  "library:manage",
  "transport:read",
  "transport:manage",
  "hostel:read",
  "hostel:manage",

  // Tenant - meta
  // Memberi / mencabut role staf (principal, vice principal, accountant)
  // di dalam satu sekolah. Jangan pernah untuk school_admin (itu lewat admin transfer).
  "user:assign_role:tenant",
  "audit_log:read:tenant",
  "report:export",
  "notification:read:own",
  "notification:send:tenant",
] as const;

export type Permission = (typeof PERMISSIONS)[number];

export function isPermission(value: string): value is Permission {
  return (PERMISSIONS as readonly string[]).includes(value);
}
