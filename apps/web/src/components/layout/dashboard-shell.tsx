"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import type { Route } from "next";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  BedDouble,
  Bus,
  CalendarDays,
  Library,
  Plane,
  UserPlus,
  Banknote,
  Bell,
  BookOpen,
  Briefcase,
  Building2,
  CalendarCheck,
  CalendarRange,
  CircleUser,
  ClipboardCheck,
  Coins,
  FileClock,
  FileText,
  Flag,
  GraduationCap,
  Heart,
  Home,
  Mail,
  Megaphone,
  Menu,
  MessageSquare,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  ShieldCheck,
  TrendingUp,
  UserCog,
  Users,
  Wallet,
  X,
  type LucideIcon,
} from "lucide-react";
import type { Permission } from "@ruangku/types/permissions";
import { LogoMark } from "@/components/brand/logo-mark";
import { NotificationBell } from "@/components/layout/notification-bell";
import { ThemeToggle } from "@/components/theme-toggle";
import { LogoutDialog } from "@/components/auth/logout-dialog";
import { useAuth } from "@/providers/auth-provider";
import { SampleDataButton, SampleModeProvider, useSampleMode } from "@/providers/sample-mode";
import { userCan, userCanAny, type AuthUser } from "@/lib/permissions";
import { useUiStore } from "@/stores/ui-store";
import { useMyLinks, type Links, type MemberLink } from "@/lib/me-data";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";

export interface DashItem {
  label: string;
  href: Route;
  icon: LucideIcon;
  exact?: boolean;
  /** Ditampilkan saat pengguna memiliki permission ini. */
  permission?: Permission;
  /**
   * Ditampilkan saat pengguna memiliki salah satu permission ini. Dipakai ketika admin
   * dan guru membuka halaman yang sama dengan cakupan berbeda (`:all` vs `:own_classes`).
   */
  anyOf?: readonly Permission[];
  /**
   * Hanya ditampilkan untuk anggota yang terhubung dengan salah satu data orang berikut
   * (data siswa / orang tua / guru / staf miliknya sendiri). Digabung dengan cek permission
   * di atas bila keduanya diatur.
   */
  links?: readonly MemberLink[];
}

export interface DashGroup {
  label: string;
  items: DashItem[];
}

// Sidebar tenant mengikuti urutan penyiapan sekolah baru: struktur sekolah
// lebih dulu, lalu orang-orang di dalamnya, kemudian aktivitas harian.
const APP_GROUPS: DashGroup[] = [
  {
    label: "Ringkasan",
    items: [
      { label: "Dasbor", href: "/app", icon: Home, exact: true },
      {
        label: "Laporan",
        href: "/app/reports",
        icon: BarChart3,
        anyOf: ["attendance:read:all", "fee:read:tenant", "grade:read:all"],
      },
    ],
  },
  {
    // Halaman cakupan pribadi — apa yang dilihat tiap anggota tentang dirinya sendiri.
    label: "Sekolah saya",
    items: [
      { label: "Kelas saya", href: "/app/my/classes", icon: GraduationCap, links: ["teacher"] },
      { label: "Anak saya", href: "/app/children", icon: Heart, links: ["parent"] },
      {
        label: "Kehadiran saya",
        href: "/app/my/attendance",
        icon: CalendarCheck,
        links: ["student", "teacher", "staff"],
      },
      { label: "Nilai saya", href: "/app/my/grades", icon: TrendingUp, links: ["student"] },
      { label: "Tagihan saya", href: "/app/my/fees", icon: Wallet, links: ["student"] },
      {
        label: "Slip gaji saya",
        href: "/app/my/payslips",
        icon: Banknote,
        permission: "salary:read:own",
        links: ["teacher", "staff"],
      },
    ],
  },
  {
    label: "Pengaturan sekolah",
    items: [
      {
        label: "Tahun ajaran",
        href: "/app/academic-years",
        icon: CalendarRange,
        permission: "academic_year:read",
      },
      {
        label: "Mata pelajaran",
        href: "/app/subjects",
        icon: BookOpen,
        permission: "subject:read",
      },
      {
        label: "Kelas & rombel",
        href: "/app/classes",
        icon: GraduationCap,
        permission: "class:read",
      },
    ],
  },
  {
    label: "Orang",
    items: [
      { label: "Siswa", href: "/app/students", icon: Users, permission: "student:read" },
      { label: "Guru", href: "/app/teachers", icon: UserCog, permission: "teacher:read" },
      { label: "Orang tua", href: "/app/parents", icon: Heart, permission: "parent:read" },
      { label: "Staf", href: "/app/staff", icon: Briefcase, permission: "staff:read" },
      {
        label: "Pendaftaran",
        href: "/app/admissions",
        icon: UserPlus,
        permission: "admissions:read",
      },
    ],
  },
  {
    label: "Harian",
    items: [
      {
        label: "Jadwal",
        href: "/app/timetable",
        icon: CalendarDays,
        permission: "timetable:read",
      },
      {
        label: "Izin & cuti",
        href: "/app/leave",
        icon: Plane,
        anyOf: ["leave:request", "leave:read:all"],
      },
    ],
  },
  {
    label: "Kehadiran",
    items: [
      {
        label: "Kehadiran siswa",
        href: "/app/attendance",
        icon: ClipboardCheck,
        // Siswa dan orang tua juga memegang attendance:read:own_classes; mereka
        // memakai menu Kehadiran saya / Anak saya sebagai pengganti daftar hadir.
        anyOf: ["attendance:read:all", "attendance:mark"],
      },
      {
        label: "Kehadiran staf",
        href: "/app/staff-attendance",
        icon: CalendarCheck,
        permission: "staff_attendance:read:all",
      },
    ],
  },
  {
    label: "Akademik",
    items: [
      { label: "Ujian", href: "/app/exams", icon: FileText, permission: "exam:read" },
      {
        label: "Buku nilai",
        href: "/app/gradebook",
        icon: TrendingUp,
        anyOf: ["grade:read:all", "grade:enter"],
      },
      {
        label: "Catatan",
        href: "/app/remarks",
        icon: MessageSquare,
        anyOf: ["remark:read:all", "remark:create"],
      },
    ],
  },
  {
    label: "Fasilitas",
    items: [
      { label: "Perpustakaan", href: "/app/library", icon: Library, permission: "library:read" },
      { label: "Transportasi", href: "/app/transport", icon: Bus, permission: "transport:read" },
      { label: "Asrama", href: "/app/hostel", icon: BedDouble, permission: "hostel:read" },
    ],
  },
  {
    label: "Keuangan",
    items: [
      { label: "Biaya & SPP", href: "/app/fees", icon: Wallet, permission: "fee:read:tenant" },
      { label: "Penggajian", href: "/app/payroll", icon: Banknote, permission: "salary:read:all" },
    ],
  },
  {
    label: "Administrasi",
    items: [
      {
        label: "Pengumuman",
        href: "/app/announcements",
        icon: Megaphone,
        permission: "notification:send:tenant",
      },
      {
        label: "Anggota & peran",
        href: "/app/members",
        icon: ShieldCheck,
        permission: "user:assign_role:tenant",
      },
      {
        label: "Audit log",
        href: "/app/audit-log",
        icon: FileClock,
        permission: "audit_log:read:tenant",
      },
      {
        label: "Pengaturan sekolah",
        href: "/app/settings",
        icon: Settings,
        permission: "school:read:tenant",
      },
    ],
  },
  {
    label: "Akun",
    items: [
      { label: "Notifikasi", href: "/app/notifications", icon: Bell },
      { label: "Profil saya", href: "/app/profile", icon: CircleUser },
    ],
  },
];

const PLATFORM_GROUPS: DashGroup[] = [
  {
    label: "Ringkasan",
    items: [{ label: "Dasbor", href: "/platform", icon: Home, exact: true }],
  },
  {
    label: "Sekolah",
    items: [
      { label: "Semua sekolah", href: "/platform/schools", icon: Building2 },
      { label: "Persetujuan", href: "/platform/approvals", icon: ClipboardCheck },
    ],
  },
  {
    label: "Orang",
    items: [{ label: "Pengguna", href: "/platform/users", icon: Users }],
  },
  {
    label: "Aktivitas",
    items: [
      { label: "Audit log", href: "/platform/audit-log", icon: FileClock },
      { label: "Notifikasi", href: "/platform/notifications", icon: Bell },
    ],
  },
  {
    label: "Sistem",
    items: [
      { label: "Pengaturan", href: "/platform/settings", icon: Settings, exact: true },
      { label: "Branding", href: "/platform/settings/branding", icon: Palette },
      { label: "Bahasa & mata uang", href: "/platform/settings/locale", icon: Coins },
      { label: "Email", href: "/platform/settings/email", icon: Mail },
      { label: "Feature flags", href: "/platform/settings/flags", icon: Flag },
    ],
  },
];

export const WELCOME_GROUPS: DashGroup[] = [
  {
    label: "Akun",
    items: [
      { label: "Dasbor", href: "/welcome", icon: Home, exact: true },
      { label: "Daftarkan sekolah", href: "/onboarding/school", icon: Building2 },
    ],
  },
  {
    label: "Jelajahi",
    items: [
      { label: "Harga", href: "/pricing", icon: Wallet },
      { label: "Kontak", href: "/contact", icon: MessageSquare },
    ],
  },
];

export function canSeeItem(
  user: AuthUser | null,
  item: DashItem,
  links: Links | null = null,
): boolean {
  if (item.links && !(links && item.links.some((l) => links[l]))) return false;
  if (item.anyOf) return userCanAny(user, item.anyOf);
  if (item.permission) return userCan(user, item.permission);
  return true;
}

function visibleGroups(
  groups: DashGroup[],
  user: AuthUser | null,
  links: Links | null = null,
): DashGroup[] {
  return groups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => canSeeItem(user, item, links)),
    }))
    .filter((group) => group.items.length > 0);
}

export function useNavGroups(): DashGroup[] {
  const { user } = useAuth();
  const { links } = useMyLinks();
  if (user?.role === "super_admin") return PLATFORM_GROUPS;
  if (user?.role === "user") return WELCOME_GROUPS;
  return visibleGroups(APP_GROUPS, user, links);
}

export function AppFrame({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const { links } = useMyLinks();
  return (
    <DashboardShell
      groups={visibleGroups(APP_GROUPS, user, links)}
      eyebrow="Sekolah"
      showNotifications
      showSample
    >
      {children}
    </DashboardShell>
  );
}

export function PlatformFrame({ children }: { children: React.ReactNode }) {
  return (
    <DashboardShell groups={PLATFORM_GROUPS} eyebrow="Platform" showSample>
      {children}
    </DashboardShell>
  );
}

function isActive(pathname: string, item: DashItem): boolean {
  return item.exact
    ? pathname === item.href
    : pathname === item.href || pathname.startsWith(`${item.href}/`);
}

function activeLabel(pathname: string, groups: DashGroup[]): string | null {
  for (const group of groups) {
    for (const item of group.items) if (isActive(pathname, item)) return item.label;
  }
  return null;
}

export function DashboardShell({
  groups,
  eyebrow,
  showNotifications,
  showSample,
  children,
}: {
  groups: DashGroup[];
  eyebrow: string;
  showNotifications?: boolean;
  showSample?: boolean;
  children: React.ReactNode;
}) {
  // Drawer terikat dengan halaman tempat dibuka, jadi berpindah halaman otomatis menutupnya.
  const [drawerOn, setDrawerOn] = useState<string | null>(null);
  const collapsed = useUiStore((s) => s.sidebarCollapsed);
  const toggleSidebar = useUiStore((s) => s.toggleSidebar);
  const pathname = usePathname();
  const reduce = useReducedMotion();
  const slide = reduce ? { duration: 0 } : { duration: 0.28, ease: [0.22, 1, 0.36, 1] as const };
  const current = activeLabel(pathname, groups);
  const mobileOpen = drawerOn === pathname;
  const setMobileOpen = (value: boolean) => setDrawerOn(value ? pathname : null);

  useEffect(() => {
    if (!mobileOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setDrawerOn(null);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [mobileOpen]);

  return (
    <SampleModeProvider>
      <div className="bg-muted/40 flex h-dvh overflow-hidden">
        {/* Desktop: 256px, bisa dilipat menjadi rel ikon 64px. */}
        <aside
          className={cn(
            "hidden shrink-0 flex-col transition-[width,padding] duration-200 ease-out motion-reduce:transition-none lg:flex",
            collapsed ? "w-16 p-2" : "w-64 p-3",
          )}
          aria-label="Dasbor"
        >
          <div className="bg-card flex min-h-0 flex-1 flex-col rounded-2xl border shadow-sm">
            <SidebarPanel groups={groups} eyebrow={eyebrow} collapsed={collapsed} />
          </div>
        </aside>

        <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-3 overflow-hidden p-3 lg:pl-0">
          <header className="bg-card flex h-14 shrink-0 items-center justify-between gap-3 rounded-2xl border px-3 shadow-sm">
            <div className="flex min-w-0 items-center gap-2">
              <button
                type="button"
                className="border-border hover:bg-muted inline-flex size-10 shrink-0 items-center justify-center rounded-full border transition-colors duration-300 ease-in-out lg:hidden"
                aria-label="Buka navigasi"
                onClick={() => setMobileOpen(true)}
              >
                <Menu className="size-5" />
              </button>
              <button
                type="button"
                className="border-border text-muted-foreground hover:bg-muted hover:text-foreground hidden size-10 shrink-0 items-center justify-center rounded-full border transition-colors duration-300 ease-in-out lg:inline-flex"
                aria-label={collapsed ? "Perluas sidebar" : "Lipat sidebar"}
                aria-pressed={collapsed}
                title={collapsed ? "Perluas sidebar" : "Lipat sidebar"}
                onClick={toggleSidebar}
              >
                {collapsed ? (
                  <PanelLeftOpen className="size-4" aria-hidden />
                ) : (
                  <PanelLeftClose className="size-4" aria-hidden />
                )}
              </button>
              <p className="min-w-0 truncate text-sm">
                <span className="text-muted-foreground">{eyebrow}</span>
                {current ? (
                  <>
                    <span className="text-muted-foreground px-1.5" aria-hidden>
                      /
                    </span>
                    <span className="font-medium">{current}</span>
                  </>
                ) : null}
              </p>
            </div>
            <div className="flex items-center gap-1">
              <Link
                href="/"
                aria-label="Beranda"
                className="border-border text-muted-foreground hover:bg-muted hover:text-foreground hidden size-10 items-center justify-center rounded-full border transition-colors duration-300 ease-in-out sm:inline-flex"
              >
                <Home className="size-4" aria-hidden />
              </Link>
              {showSample ? (
                <span className="hidden lg:inline-flex">
                  <SampleDataButton />
                </span>
              ) : null}
              {showNotifications ? (
                <span className="hidden lg:inline-flex">
                  <NotificationBell />
                </span>
              ) : null}
              <ThemeToggle className="size-10" />
              <ProfileMenu groups={groups} />
            </div>
          </header>
          <SampleStage>{children}</SampleStage>
        </div>

        <AnimatePresence>
          {mobileOpen ? (
            <div className="fixed inset-0 z-50 lg:hidden">
              <motion.button
                type="button"
                aria-label="Tutup navigasi"
                className="bg-foreground/40 absolute inset-0"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={slide}
                onClick={() => setMobileOpen(false)}
              />
              <motion.aside
                role="dialog"
                aria-modal="true"
                aria-label="Menu"
                className="bg-card absolute inset-y-0 left-0 flex w-72 max-w-[85%] flex-col shadow-lg"
                initial={{ x: "-100%" }}
                animate={{ x: 0 }}
                exit={{ x: "-100%" }}
                transition={slide}
              >
                <SidebarPanel
                  groups={groups}
                  eyebrow={eyebrow}
                  showSample={showSample}
                  showNotifications={showNotifications}
                  onClose={() => setMobileOpen(false)}
                />
              </motion.aside>
            </div>
          ) : null}
        </AnimatePresence>
      </div>
    </SampleModeProvider>
  );
}

function SampleStage({ children }: { children: React.ReactNode }) {
  const { on, wanted, busy } = useSampleMode();
  // Landmark utama halaman (bypass block WCAG 2.4.1; lompat ke konten utama pembaca layar).
  return (
    <main
      id="main-content"
      className={`flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto transition-opacity duration-300 ease-in-out ${busy ? "opacity-40" : "opacity-100"}`}
      data-sample={on ? "on" : "off"}
    >
      <div className="mx-auto flex min-h-0 w-full max-w-360 flex-1 flex-col">
        {on ? (
          <Alert variant="info" role="status" className="mb-3 shrink-0">
            <AlertTitle>Sekolah demo.</AlertTitle>
            <AlertDescription>
              Silakan tambah, ubah, daftarkan siswa, dan isi kehadiran dengan bebas — perubahan
              hanya tersimpan di tab ini dan akan direset saat kamu kembali ke data asli.
            </AlertDescription>
          </Alert>
        ) : wanted ? (
          <Alert variant="info" role="status" className="mb-3 shrink-0">
            <AlertTitle>Data asli pada halaman ini.</AlertTitle>
            <AlertDescription>
              Sekolah demo mencakup pengaturan sekolah, orang, kehadiran, dan akademik. Halaman ini
              menampilkan data asli sekolahmu; mode demo aktif kembali di halaman tersebut.
            </AlertDescription>
          </Alert>
        ) : null}
        {children}
      </div>
    </main>
  );
}

function SidebarPanel({
  groups,
  eyebrow,
  collapsed = false,
  onClose,
  showSample,
  showNotifications,
}: {
  groups: DashGroup[];
  eyebrow: string;
  collapsed?: boolean;
  onClose?: () => void;
  showSample?: boolean;
  showNotifications?: boolean;
}) {
  const pathname = usePathname();
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div
        className={cn(
          "flex h-16 shrink-0 items-center gap-2",
          collapsed ? "justify-center px-0" : "px-4",
        )}
      >
        <LogoMark className="size-8 shrink-0" />
        {collapsed ? null : (
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold tracking-tight">Ruangku</p>
            <p className="text-muted-foreground truncate text-xs">{eyebrow}</p>
          </div>
        )}
        {onClose ? (
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="hover:bg-muted inline-flex size-10 shrink-0 items-center justify-center rounded-full"
          >
            <X className="size-5" />
          </button>
        ) : null}
      </div>
      {onClose ? (
        <div className="flex flex-col gap-2 px-3 pb-2 lg:hidden">
          {showSample ? <SampleDataButton /> : null}
          {showNotifications ? (
            <Link
              href="/app/notifications"
              onClick={onClose}
              className="border-border hover:bg-muted inline-flex h-10 items-center gap-2 rounded-full border px-4 text-sm font-medium"
            >
              <Bell className="size-4" aria-hidden />
              Notifikasi
            </Link>
          ) : null}
        </div>
      ) : null}
      <nav
        className={cn(
          "flex-1 overflow-y-auto pb-3",
          collapsed ? "space-y-2 px-1" : "space-y-4 px-3 lg:space-y-3",
        )}
        aria-label={`Navigasi ${eyebrow}`}
      >
        {groups.map((group, index) => (
          <div key={group.label}>
            {collapsed ? (
              index > 0 ? (
                <Separator className="mx-auto mb-2 w-6" />
              ) : null
            ) : (
              <p className="text-muted-foreground px-3 pb-1 text-[11px] font-medium tracking-wider uppercase">
                {group.label}
              </p>
            )}
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const active = isActive(pathname, item);
                const Icon = item.icon;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      title={collapsed ? item.label : undefined}
                      className={cn(
                        "flex items-center rounded-xl text-sm transition-colors",
                        collapsed ? "mx-auto size-10 justify-center" : "h-11 gap-3 px-3 lg:h-10",
                        active
                          ? "bg-primary text-primary-foreground font-medium shadow-sm"
                          : "text-muted-foreground hover:bg-muted hover:text-foreground",
                      )}
                    >
                      <Icon className="size-4 shrink-0" aria-hidden />
                      <span className={collapsed ? "sr-only" : "truncate"}>{item.label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>
      <AccountFooter groups={groups} collapsed={collapsed} />
    </div>
  );
}

function AccountChip() {
  const { user } = useAuth();
  const initial = (user?.firstName?.[0] ?? "R").toUpperCase();
  const avatar = user?.avatarUrl && user.avatarUrl.startsWith("https://") ? user.avatarUrl : null;
  const [broken, setBroken] = useState<string | null>(null);

  return (
    <Avatar className="size-full">
      {avatar && broken !== avatar ? (
        <AvatarImage src={avatar} alt="" onError={() => setBroken(avatar)} />
      ) : (
        <AvatarFallback className="dark:bg-primary dark:text-primary-foreground">
          {initial}
        </AvatarFallback>
      )}
    </Avatar>
  );
}

// Menu akun hanya memuat tautan ringkasan dan administrasi — navigasi lengkap
// ada di sidebar (atau drawer mobile).
function menuGroups(groups: DashGroup[]): DashGroup[] {
  if (groups.length <= 2) return groups;
  return [groups[0]!, groups[groups.length - 1]!];
}

export function ProfileMenu({ groups }: { groups: DashGroup[] }) {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);

  return (
    <>
      <DropdownMenu modal={false} open={open} onOpenChange={setOpen}>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label="Menu akun"
            className="border-border focus-visible:ring-ring focus-visible:ring-offset-background inline-flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full border transition-opacity duration-300 ease-in-out outline-none hover:opacity-80 focus-visible:ring-2 focus-visible:ring-offset-2"
            onPointerEnter={(event) => {
              if (event.pointerType === "mouse") setOpen(true);
            }}
            onClick={() => setOpen(true)}
          >
            <AccountChip />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-60">
          {user ? (
            <>
              <DropdownMenuLabel className="font-normal">
                <p className="truncate text-sm font-medium">
                  {user.firstName} {user.lastName}
                </p>
                <p className="text-muted-foreground truncate text-xs">{user.email}</p>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
            </>
          ) : null}
          {menuGroups(groups).map((group) => (
            <DropdownMenuGroup key={group.label}>
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <DropdownMenuItem key={item.href} asChild>
                    <Link href={item.href} className="gap-2">
                      <Icon className="size-4" aria-hidden />
                      {item.label}
                    </Link>
                  </DropdownMenuItem>
                );
              })}
              <DropdownMenuSeparator />
            </DropdownMenuGroup>
          ))}
          <DropdownMenuItem onSelect={() => setConfirmLogout(true)}>Keluar</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <LogoutDialog open={confirmLogout} onClose={() => setConfirmLogout(false)} />
    </>
  );
}

function AccountFooter({ groups, collapsed }: { groups: DashGroup[]; collapsed?: boolean }) {
  const { user } = useAuth();
  return (
    <div
      className={cn(
        "border-border flex items-center gap-2 border-t",
        collapsed ? "justify-center p-1 py-3" : "p-3",
      )}
    >
      {collapsed ? null : (
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{user?.firstName ?? "Akun"}</p>
          <p className="text-muted-foreground truncate text-xs capitalize">
            {user?.role ? user.role.replaceAll("_", " ") : ""}
          </p>
        </div>
      )}
      <ProfileMenu groups={groups} />
    </div>
  );
}
