"use client";

import { useState } from "react";
import { Mail, X } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/providers/auth-provider";
import { api, ApiError } from "@/lib/api-client";
import { Button } from "@/components/ui/button";

// Banner inline yang ditampilkan di atas halaman saat pengguna yang sudah login belum
// memverifikasi emailnya. Hanya bisa ditutup untuk tampilan halaman saat ini — tidak
// disimpan agar muncul kembali di render berikutnya sehingga tidak disembunyikan selamanya.
// Didukung oleh POST /auth/verify-email/resend.
export function VerifyEmailBanner() {
  const { user } = useAuth();
  const [dismissed, setDismissed] = useState(false);
  const [sending, setSending] = useState(false);

  if (!user || user.emailVerifiedAt || dismissed) return null;

  async function resend() {
    setSending(true);
    try {
      await api.post("/auth/verify-email/resend");
      toast.success(`Email verifikasi telah dikirim ke ${user?.email ?? "kotak masuk Anda"}.`);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Gagal mengirim email verifikasi.");
    } finally {
      setSending(false);
    }
  }

  return (
    <div
      role="status"
      className="border-border/60 flex flex-col gap-3 rounded-lg border bg-[color-mix(in_oklch,var(--warning)_12%,transparent)] px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex items-start gap-3">
        <span className="text-foreground grid size-8 shrink-0 place-items-center rounded-md bg-[color-mix(in_oklch,var(--warning)_20%,transparent)]">
          <Mail aria-hidden className="size-4" />
        </span>
        <div>
          <p className="text-sm font-medium">Verifikasi alamat email Anda</p>
          <p className="text-muted-foreground text-xs">
            Kami telah mengirim tautan ke{" "}
            <span className="text-foreground font-mono">{user.email}</span>. Buka tautan tersebut
            untuk mengonfirmasi akun Anda.
          </p>
        </div>
      </div>
      <div className="flex items-center gap-2 sm:shrink-0">
        <Button size="sm" variant="outline" onClick={() => void resend()} disabled={sending}>
          {sending ? "Mengirim..." : "Kirim ulang tautan"}
        </Button>
        <Button size="icon" variant="ghost" aria-label="Tutup" onClick={() => setDismissed(true)}>
          <X aria-hidden className="size-4" />
        </Button>
      </div>
    </div>
  );
}
