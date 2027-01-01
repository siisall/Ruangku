import type { Metadata } from "next";
import { PlatformFrame } from "@/components/layout/dashboard-shell";
import { RequireRole } from "@/components/auth/require-role";

export const metadata: Metadata = {
  robots: { index: false, follow: false, googleBot: { index: false, follow: false } },
};

export default function PlatformShellLayout({ children }: { children: React.ReactNode }) {
  return (
    <RequireRole allow={["super_admin"]} forbiddenRedirect="/welcome">
      <PlatformFrame>{children}</PlatformFrame>
    </RequireRole>
  );
}
