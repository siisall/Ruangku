"use client";

import { schemaResolver } from "@/lib/form";
import { useState, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import type { Route } from "next";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { loginSchema, type LoginInput } from "@ruangku/validation/auth";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Button } from "@/components/ui/button";
import { api, ApiError } from "@/lib/api-client";
import { useAuth } from "@/providers/auth-provider";
import type { AuthUser } from "@/lib/permissions";
import { safeNextPath } from "@/lib/safe-next";

type LoginResponse = AuthUser;

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  // Hanya izinkan path relatif same-origin; query string tetap dipertahankan.
  const next = safeNextPath(params.get("next")) ?? "/app";
  const { setUser } = useAuth();
  const [isPending, startTransition] = useTransition();
  const [serverError, setServerError] = useState<string | null>(null);

  const form = useForm<LoginInput>({
    resolver: schemaResolver(loginSchema),
    defaultValues: { email: "", password: "" },
    mode: "onTouched",
  });

  async function onSubmit(values: LoginInput) {
    setServerError(null);
    try {
      const data = await api.post<LoginResponse>("/auth/login", values);
      // Lewati round-trip /auth/me: respons login sudah berisi data user lengkap
      // beserta role dan permissions. Ini mencegah race condition / cookie yang
      // sempat membuat halaman setelah login mental kembali ke /login.
      setUser(data);
      toast.success(`Selamat datang kembali, ${data.firstName}.`);
      startTransition(() => {
        const target = (
          data.role === "super_admin" ? "/platform" : data.role === "user" ? "/welcome" : next
        ) as Route;
        router.replace(target);
      });
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.code === "INACTIVE_ACCOUNT") {
          // API menyebutkan alasannya (menunggu persetujuan, sekolah ditangguhkan, dll.).
          setServerError(
            err.message ||
              "Akun kamu belum aktif — tunggu persetujuan sekolah, atau hubungi dukungan.",
          );
        } else if (err.code === "EMAIL_NOT_VERIFIED") {
          setServerError(
            "Verifikasi email kamu sebelum masuk. Buka tautan yang kami kirim, atau masukkan kode 6 digit di halaman verifikasi.",
          );
        } else {
          setServerError(err.message);
        }
      } else {
        setServerError("Terjadi kesalahan. Silakan coba lagi.");
      }
    }
  }

  return (
    <form
      onSubmit={form.handleSubmit(onSubmit)}
      className="space-y-5"
      noValidate
      aria-busy={isPending || form.formState.isSubmitting}
    >
      <Field label="Email" htmlFor="email" error={form.formState.errors.email?.message}>
        <Input
          id="email"
          type="email"
          autoComplete="email"
          inputMode="email"
          placeholder="nama@sekolah.sch.id"
          className="h-11 rounded-xl"
          aria-invalid={Boolean(form.formState.errors.email)}
          {...form.register("email")}
        />
      </Field>

      <Field
        label="Kata sandi"
        htmlFor="password"
        error={form.formState.errors.password?.message}
        labelAction={
          <Link
            href="/forgot-password"
            className="text-muted-foreground hover:text-foreground text-xs underline-offset-4 hover:underline"
          >
            Lupa?
          </Link>
        }
      >
        <PasswordInput
          id="password"
          autoComplete="current-password"
          placeholder="Kata sandi kamu"
          className="h-11 rounded-xl"
          aria-invalid={Boolean(form.formState.errors.password)}
          {...form.register("password")}
        />
      </Field>

      {serverError ? (
        <div
          role="alert"
          className="border-destructive/30 bg-destructive/5 text-destructive rounded-md border px-3 py-2 text-sm"
        >
          {serverError}{" "}
          {serverError.startsWith("Verifikasi email") ? (
            <Link href="/verify" className="font-semibold underline underline-offset-4">
              Masukkan kode
            </Link>
          ) : null}
        </div>
      ) : null}

      <Button
        type="submit"
        className="h-11 w-full rounded-xl"
        size="lg"
        disabled={form.formState.isSubmitting || isPending}
      >
        {form.formState.isSubmitting || isPending ? "Sedang masuk..." : "Masuk"}
      </Button>
    </form>
  );
}
