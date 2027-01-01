import { Suspense } from "react";
import type { Metadata } from "next";
import { AppFrame } from "@/components/layout/dashboard-shell";
import { RequireRole } from "@/components/auth/require-role";

export const metadata: Metadata = {
  robots: { index: false, follow: false, googleBot: { index: false, follow: false } },
};

export default function AppShellLayout({ children }: { children: React.ReactNode }) {
  return (
    <RequireRole
      allow={[
        "school_admin",
        "principal",
        "vice_principal",
        "teacher",
        "accountant",
        "student",
        "parent",
        "staff",
      ]}
      forbiddenRedirect="/welcome"
    >
      <AppFrame>
        {/* Halaman daftar menyimpan filter di URL (useSearchParams). */}
        <Suspense fallback={null}>{children}</Suspense>
      </AppFrame>
    </RequireRole>
  );
}
