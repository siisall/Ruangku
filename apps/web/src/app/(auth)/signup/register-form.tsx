"use client";

import { schemaResolver } from "@/lib/form";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { registerSchema, type RegisterInput } from "@ruangku/validation/auth";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Button } from "@/components/ui/button";
import { PasswordStrength } from "@/components/ui/password-strength";
import Link from "next/link";
import { api, ApiError } from "@/lib/api-client";

interface RegisterResponse {
  id: string;
  email: string;
  message: string;
}

// confirmPassword hanya dipakai di form; nilainya tidak dikirim ke API.
const formSchema = registerSchema
  .extend({ confirmPassword: z.string() })
  .refine((v) => v.password === v.confirmPassword, {
    message: "Kata sandi tidak cocok.",
    path: ["confirmPassword"],
  });
type FormValues = z.infer<typeof formSchema>;

export function RegisterForm() {
  const [submitted, setSubmitted] = useState<RegisterResponse | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);

  const form = useForm<FormValues>({
    resolver: schemaResolver(formSchema),
    defaultValues: {
      firstName: "",
      lastName: "",
      email: "",
      password: "",
      confirmPassword: "",
    },
    mode: "onTouched",
  });
  const passwordValue = useWatch({ control: form.control, name: "password" }) ?? "";

  async function onSubmit(values: FormValues) {
    setServerError(null);
    try {
      const payload: RegisterInput = {
        firstName: values.firstName,
        lastName: values.lastName,
        email: values.email,
        password: values.password,
      };
      const data = await api.post<RegisterResponse>("/auth/register", payload);
      setSubmitted(data);
      toast.success("Akun berhasil dibuat — cek kotak masuk email kamu.");
    } catch (err) {
      if (err instanceof ApiError) setServerError(err.message);
      else setServerError("Terjadi kesalahan. Silakan coba lagi.");
    }
  }

  if (submitted) {
    return (
      <div className="border-border bg-card space-y-4 rounded-lg border p-5">
        <h2 className="text-lg font-semibold">Selamat datang di Ruangku.</h2>
        <p className="text-muted-foreground text-sm">{submitted.message}</p>
        <p className="text-sm">
          Kami sudah mengirim tautan verifikasi dan kode 6 digit ke{" "}
          <span className="text-foreground font-mono">{submitted.email}</span>. Login dengan kata
          sandi belum bisa dipakai sampai salah satunya dikonfirmasi.{" "}
          <Link
            href="/verify"
            className="text-foreground font-semibold underline underline-offset-4"
          >
            Masukkan kode
          </Link>
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5" noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Nama depan"
          htmlFor="firstName"
          error={form.formState.errors.firstName?.message}
        >
          <Input
            id="firstName"
            autoComplete="given-name"
            placeholder="Budi"
            className="h-11 rounded-xl"
            {...form.register("firstName")}
          />
        </Field>
        <Field
          label="Nama belakang"
          htmlFor="lastName"
          error={form.formState.errors.lastName?.message}
        >
          <Input
            id="lastName"
            autoComplete="family-name"
            placeholder="Santoso"
            className="h-11 rounded-xl"
            {...form.register("lastName")}
          />
        </Field>
      </div>

      <Field label="Email" htmlFor="email" error={form.formState.errors.email?.message}>
        <Input
          id="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          placeholder="nama@sekolah.sch.id"
          className="h-11 rounded-xl"
          {...form.register("email")}
        />
      </Field>

      <Field label="Kata sandi" htmlFor="password" error={form.formState.errors.password?.message}>
        <PasswordInput
          id="password"
          autoComplete="new-password"
          placeholder="Minimal 8 karakter"
          className="h-11 rounded-xl"
          aria-describedby="password-strength"
          {...form.register("password")}
        />
        <div id="password-strength" className="pt-2">
          <PasswordStrength value={passwordValue} />
        </div>
      </Field>

      <Field
        label="Konfirmasi kata sandi"
        htmlFor="confirmPassword"
        error={form.formState.errors.confirmPassword?.message}
      >
        <PasswordInput
          id="confirmPassword"
          autoComplete="new-password"
          placeholder="Ulangi kata sandi kamu"
          className="h-11 rounded-xl"
          {...form.register("confirmPassword")}
        />
      </Field>

      {serverError ? (
        <div
          role="alert"
          className="border-destructive/30 bg-destructive/5 text-destructive rounded-md border px-3 py-2 text-sm"
        >
          {serverError}
        </div>
      ) : null}

      <Button
        type="submit"
        className="h-11 w-full rounded-xl"
        size="lg"
        disabled={form.formState.isSubmitting}
      >
        {form.formState.isSubmitting ? "Membuat akun..." : "Buat akun"}
      </Button>
    </form>
  );
}
