"use client";

import { schemaResolver } from "@/lib/form";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { forgotPasswordSchema, type ForgotPasswordInput } from "@ruangku/validation/auth";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { api, ApiError } from "@/lib/api-client";

export function ForgotPasswordForm() {
  const [sent, setSent] = useState(false);
  const form = useForm<ForgotPasswordInput>({
    resolver: schemaResolver(forgotPasswordSchema),
    defaultValues: { email: "" },
    mode: "onTouched",
  });

  async function onSubmit(values: ForgotPasswordInput) {
    try {
      await api.post<{ ok: true }>("/auth/forgot-password", values);
      toast.success("Jika email tersebut terdaftar, kamu akan segera menerima tautan reset.");
      setSent(true);
    } catch (err) {
      const message = err instanceof ApiError ? err.message : "Terjadi kesalahan.";
      toast.error(message);
    }
  }

  if (sent) {
    return (
      <div className="border-border bg-card text-muted-foreground rounded-md border p-5 text-sm">
        Cek kotak masuk email kamu untuk tautan reset. Masa berlaku tautan tercantum di dalam email.
      </div>
    );
  }

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5" noValidate>
      <Field label="Email" htmlFor="email" error={form.formState.errors.email?.message}>
        <Input
          id="email"
          type="email"
          autoComplete="email"
          inputMode="email"
          placeholder="nama@sekolah.sch.id"
          className="h-11 rounded-xl"
          {...form.register("email")}
        />
      </Field>
      <Button
        type="submit"
        className="h-11 w-full rounded-xl"
        size="lg"
        disabled={form.formState.isSubmitting}
      >
        {form.formState.isSubmitting ? "Mengirim..." : "Kirim tautan reset"}
      </Button>
    </form>
  );
}
