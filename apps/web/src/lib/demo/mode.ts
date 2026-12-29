// Sakelar mode demo ("Muat data contoh"), bisa dibaca di luar React (API client
// memeriksanya di setiap request). Diubah oleh SampleModeProvider.

let demoOn = false;

export function isDemoMode(): boolean {
  return demoOn;
}

export function setDemoMode(on: boolean): void {
  demoOn = on;
}

// Route data sekolah yang dilayani oleh sekolah demo di browser. Selain itu —
// auth, notifikasi, keuangan, platform — tetap mengarah ke API asli.
const DEMO_ROOTS = new Set([
  "academic-years",
  "subjects",
  "classes",
  "sections",
  "teachers",
  "students",
  "parents",
  "staff",
  "enrollments",
  "attendance",
  "staff-attendance",
  "exams",
  "grades",
  "remarks",
  "dashboard",
  // Profil siswa admin + laporan juga membaca sekolah demo.
  "student-records",
  "reports",
]);

export function isDemoPath(path: string): boolean {
  const root = path.split("?")[0]!.split("/").filter(Boolean)[0];
  return root !== undefined && DEMO_ROOTS.has(root);
}

// Halaman yang berjalan sepenuhnya memakai data contoh saat mode "Muat data contoh" aktif:
// halaman data sekolah yang dilayani sekolah demo secara menyeluruh, dashboard sekolah,
// dan halaman platform yang didukung data contoh statis. Halaman lain (biaya, penggajian,
// fasilitas, izin, penerimaan, catatan milik anggota, ...) mencampur route yang tidak
// dimodelkan sekolah demo, sehingga tetap menampilkan data asli — bahkan saat mode contoh
// aktif — agar tidak mencampur ID demo dengan API asli.
const DEMO_PAGE_PREFIXES = [
  "/app/academic-years",
  "/app/subjects",
  "/app/classes",
  "/app/students",
  "/app/teachers",
  "/app/parents",
  "/app/staff",
  "/app/attendance",
  "/app/staff-attendance",
  "/app/exams",
  "/app/gradebook",
  "/app/remarks",
  "/app/reports",
];
const DEMO_PAGES_EXACT = new Set(["/app", "/platform", "/platform/schools", "/platform/approvals"]);

export function isDemoPage(pathname: string): boolean {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/u, "") : pathname;
  if (DEMO_PAGES_EXACT.has(path)) return true;
  return DEMO_PAGE_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`));
}
