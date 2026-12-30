"use client";

import { schemaResolver } from "@/lib/form";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { signupSchoolSchema, type SignupSchoolInput } from "@ruangku/validation/schools";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { PasswordInput } from "@/components/ui/password-input";
import { Button } from "@/components/ui/button";
import { PasswordStrength } from "@/components/ui/password-strength";
import { api, ApiError } from "@/lib/api-client";

type SignupResponse = {
  school: { id: string; name: string; status: string };
  admin: { id: string; email: string };
  message: string;
};

// confirmPassword hanya dipakai di form; nilainya dihapus sebelum dikirim ke API.
const formSchema = signupSchoolSchema
  .extend({
    admin: signupSchoolSchema.shape.admin.extend({ confirmPassword: z.string() }),
  })
  .refine((v) => v.admin.password === v.admin.confirmPassword, {
    message: "Kata sandi tidak cocok.",
    path: ["admin", "confirmPassword"],
  });
type FormValues = z.infer<typeof formSchema>;

const INSTITUTION_OPTIONS = [
  { value: "school", label: "Sekolah (SD–SMA)" },
  { value: "college", label: "Perguruan Tinggi / Universitas" },
  { value: "institute", label: "Institut / Lembaga Kursus" },
  { value: "coaching", label: "Bimbingan Belajar" },
] as const;

export function SignupForm() {
  const [submitted, setSubmitted] = useState<SignupResponse | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);

  const form = useForm<FormValues>({
    resolver: schemaResolver(formSchema),
    defaultValues: {
      institutionName: "",
      institutionType: "school",
      address: "",
      contactEmail: "",
      contactPhone: "",
      expectedStudentCount: 0,
      admin: { firstName: "", lastName: "", email: "", password: "", confirmPassword: "" },
    },
    mode: "onTouched",
  });
  const adminPasswordValue = useWatch({ control: form.control, name: "admin.password" }) ?? "";

  async function onSubmit(values: FormValues) {
    setServerError(null);
    try {
      const payload: SignupSchoolInput = {
        institutionName: values.institutionName,
        institutionType: values.institutionType,
        address: values.address,
        contactEmail: values.contactEmail,
        contactPhone: values.contactPhone,
        expectedStudentCount: values.expectedStudentCount,
        admin: {
          firstName: values.admin.firstName,
          lastName: values.admin.lastName,
          email: values.admin.email,
          password: values.admin.password,
        },
      };
      const data = await api.post<SignupResponse>("/schools/signup", payload);
      setSubmitted(data);
      toast.success("Pengajuan diterima.");
    } catch (err) {
      if (err instanceof ApiError) {
        // Email admin sekolah harus berupa akun baru karena /schools/signup membuat
        // baris User baru. Jika email sudah terdaftar, arahkan user ke /login
        // (lalu mereka bisa memakai /onboarding/school untuk menambahkan sekolah).
        if (err.code === "CONFLICT" || err.status === 409) {
          setServerError(
            "Akun dengan email admin ini sudah terdaftar. Masuk menggunakan akun tersebut lalu pakai pengaturan sekolah di dalam aplikasi, atau gunakan email admin lain.",
          );
        } else {
          setServerError(err.message);
        }
      } else setServerError("Terjadi kesalahan. Silakan coba lagi.");
    }
  }

  if (submitted) {
    return (
      <div className="border-border bg-card space-y-4 rounded-lg border p-5">
        <h2 className="text-lg font-semibold">Terima kasih — pengajuan kamu sudah masuk.</h2>
        <p className="text-muted-foreground text-sm">{submitted.message}</p>
        <p className="text-sm">
          Kami sudah mengirim email verifikasi ke{" "}
          <span className="text-foreground font-mono">{submitted.admin.email}</span>. Konfirmasi
          email tersebut sementara kami meninjau pengajuan kamu.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5" noValidate>
      <Field
        label="Nama institusi"
        htmlFor="institutionName"
        error={form.formState.errors.institutionName?.message}
      >
        <Input
          id="institutionName"
          autoComplete="organization"
          placeholder="SMA Negeri 1 Bandung"
          className="h-11 rounded-xl"
          {...form.register("institutionName")}
        />
      </Field>

      <Field
        label="Jenis institusi"
        htmlFor="institutionType"
        error={form.formState.errors.institutionType?.message}
      >
        <Select id="institutionType" {...form.register("institutionType")}>
          {INSTITUTION_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </Select>
      </Field>

      <Field label="Alamat" htmlFor="address" error={form.formState.errors.address?.message}>
        <Input
          id="address"
          autoComplete="street-address"
          placeholder="Jl. Merdeka No. 12, Bandung"
          className="h-11 rounded-xl"
          {...form.register("address")}
        />
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Email kontak"
          htmlFor="contactEmail"
          error={form.formState.errors.contactEmail?.message}
        >
          <Input
            id="contactEmail"
            type="email"
            inputMode="email"
            autoComplete="email"
            placeholder="kontak@sekolah.sch.id"
            className="h-11 rounded-xl"
            {...form.register("contactEmail")}
          />
        </Field>
        <Field
          label="Telepon kontak"
          htmlFor="contactPhone"
          error={form.formState.errors.contactPhone?.message}
        >
          <Input
            id="contactPhone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            placeholder="+62 812 3456 7890"
            className="h-11 rounded-xl"
            {...form.register("contactPhone")}
          />
        </Field>
      </div>

      <Field
        label="Perkiraan jumlah siswa"
        htmlFor="expectedStudentCount"
        error={form.formState.errors.expectedStudentCount?.message}
        hint="Perkiraan saja — kami pakai untuk perencanaan kapasitas."
      >
        <Input
          id="expectedStudentCount"
          type="number"
          inputMode="numeric"
          min={0}
          placeholder="240"
          className="h-11 rounded-xl"
          {...form.register("expectedStudentCount", { valueAsNumber: true })}
        />
      </Field>

      <fieldset className="border-border space-y-4 rounded-lg border p-4">
        <legend className="text-foreground px-2 text-sm font-medium">Admin sekolah</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Nama depan"
            htmlFor="admin.firstName"
            error={form.formState.errors.admin?.firstName?.message}
          >
            <Input
              id="admin.firstName"
              autoComplete="given-name"
              placeholder="Budi"
              className="h-11 rounded-xl"
              {...form.register("admin.firstName")}
            />
          </Field>
          <Field
            label="Nama belakang"
            htmlFor="admin.lastName"
            error={form.formState.errors.admin?.lastName?.message}
          >
            <Input
              id="admin.lastName"
              autoComplete="family-name"
              placeholder="Santoso"
              className="h-11 rounded-xl"
              {...form.register("admin.lastName")}
            />
          </Field>
        </div>
        <Field
          label="Email"
          htmlFor="admin.email"
          error={form.formState.errors.admin?.email?.message}
        >
          <Input
            id="admin.email"
            type="email"
            autoComplete="email"
            placeholder="admin@sekolah.sch.id"
            className="h-11 rounded-xl"
            {...form.register("admin.email")}
          />
        </Field>
        <Field
          label="Kata sandi"
          htmlFor="admin.password"
          error={form.formState.errors.admin?.password?.message}
        >
          <PasswordInput
            id="admin.password"
            autoComplete="new-password"
            placeholder="Minimal 8 karakter"
            className="h-11 rounded-xl"
            aria-describedby="admin.password-strength"
            {...form.register("admin.password")}
          />
          <div id="admin.password-strength" className="pt-2">
            <PasswordStrength value={adminPasswordValue} />
          </div>
        </Field>
        <Field
          label="Konfirmasi kata sandi"
          htmlFor="admin.confirmPassword"
          error={form.formState.errors.admin?.confirmPassword?.message}
        >
          <PasswordInput
            id="admin.confirmPassword"
            autoComplete="new-password"
            placeholder="Ulangi kata sandi kamu"
            className="h-11 rounded-xl"
            {...form.register("admin.confirmPassword")}
          />
        </Field>
      </fieldset>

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
        {form.formState.isSubmitting ? "Mengirim..." : "Kirim pengajuan"}
      </Button>
    </form>
  );
}
