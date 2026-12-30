import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { SignupForm } from "./signup-form";
import { RegisterForm } from "./register-form";
import { OAuthButtons, OrDivider } from "../google-sign-in-button";
import { AuthStagger, AuthTabFade } from "../auth-motion";
import { RedirectIfAuthenticated } from "@/components/auth/redirect-if-authenticated";

export const metadata: Metadata = {
  title: "Daftar",
  description: "Buat akun Ruangku, atau ajukan pendaftaran sekolah kamu.",
  robots: { index: false, follow: false },
};

export default function SignupPage() {
  return (
    <Suspense fallback={null}>
      <RedirectIfAuthenticated>
        <SignupPageContent />
      </RedirectIfAuthenticated>
    </Suspense>
  );
}

function SignupPageContent() {
  return (
    <AuthStagger>
      <div className="space-y-2">
        <h1 className="text-3xl font-semibold tracking-tight">Buat akun kamu</h1>
        <p className="text-muted-foreground text-sm leading-relaxed">
          Akun pribadi, atau pengajuan untuk mendaftarkan sekolah di Ruangku.
        </p>
      </div>

      <OAuthButtons />
      <OrDivider />

      <Tabs defaultValue="personal">
        <TabsList aria-label="Jenis pendaftaran">
          <TabsTrigger value="personal">Akun pribadi</TabsTrigger>
          <TabsTrigger value="school">Daftarkan sekolah</TabsTrigger>
        </TabsList>

        <TabsContent value="personal">
          <AuthTabFade>
            <div className="space-y-4">
              <div className="border-border/60 bg-muted/40 rounded-md border px-3 py-2.5 text-xs">
                <p className="text-foreground font-medium">Untuk individu</p>
                <p className="text-muted-foreground mt-0.5">
                  Buat akun Ruangku pribadi kamu. Nanti kamu bisa mendaftarkan sekolah dari dasbor,
                  atau menunggu undangan dari admin.
                </p>
              </div>
              <RegisterForm />
            </div>
          </AuthTabFade>
        </TabsContent>

        <TabsContent value="school">
          <AuthTabFade>
            <div className="space-y-4">
              <div className="border-border/60 bg-muted/40 rounded-md border px-3 py-2.5 text-xs">
                <p className="text-foreground font-medium">Untuk pemilik institusi</p>
                <p className="text-muted-foreground mt-0.5">
                  Ajukan pendaftaran sekolah kamu ke Ruangku. Admin Ruangku akan meninjau pengajuan
                  — kamu akan menerima email setelah disetujui.
                </p>
              </div>
              <SignupForm />
            </div>
          </AuthTabFade>
        </TabsContent>
      </Tabs>

      <p className="border-border/60 text-muted-foreground border-t pt-5 text-sm">
        Sudah punya akun?{" "}
        <Link
          href="/login"
          className="text-foreground font-semibold underline-offset-4 hover:underline"
        >
          Masuk
        </Link>
      </p>
    </AuthStagger>
  );
}
