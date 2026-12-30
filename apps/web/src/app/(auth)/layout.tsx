import Link from "next/link";
import type { Metadata } from "next";
import { LogoLockup } from "@/components/brand/logo-mark";
import { FadeUp } from "@/components/motion/fade-up";
import { AuthPreview } from "./auth-motion";

export const metadata: Metadata = {
  // Halaman autentikasi tidak diindeks mesin pencari.
  robots: { index: false, follow: false, googleBot: { index: false, follow: false } },
};

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="bg-background min-h-dvh lg:grid lg:grid-cols-2">
      <div className="flex flex-col px-4 py-6 sm:px-8 lg:min-h-dvh lg:px-12 xl:px-16">
        <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-6 lg:py-10">
          <FadeUp className="mb-10 w-fit" distance={8} duration={0.35}>
            <Link href="/" className="inline-flex" aria-label="Beranda Ruangku">
              <LogoLockup markClassName="size-9" />
            </Link>
          </FadeUp>
          {children}
          <p className="text-muted-foreground mt-8 text-xs leading-relaxed">
            Dengan melanjutkan, kamu menyetujui{" "}
            <Link
              href="/legal/terms"
              className="hover:text-foreground underline-offset-4 hover:underline"
            >
              Ketentuan
            </Link>{" "}
            dan{" "}
            <Link
              href="/legal/privacy"
              className="hover:text-foreground underline-offset-4 hover:underline"
            >
              Kebijakan Privasi
            </Link>{" "}
            kami.
          </p>
        </div>
      </div>

      <AuthPreview />
    </div>
  );
}
