"use client";

// Super admin memindahkan kepemilikan sekolah saat admin saat ini
// tidak dapat dihubungi. Pemilik baru harus sudah menjadi anggota sekolah tersebut.

import { useForm } from "react-hook-form";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { forceAdminTransferSchema, type ForceAdminTransferInput } from "@ruangku/validation/admin";
import { api } from "@/lib/api-client";
import { applyServerErrors, errorMessage, schemaResolver } from "@/lib/form";
import { FormDrawer } from "@/components/layout/form-drawer";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

export function ForceTransferDrawer({
  open,
  schoolId,
  schoolName,
  onClose,
  onDone,
}: {
  open: boolean;
  schoolId: string;
  schoolName: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const form = useForm<ForceAdminTransferInput>({
    resolver: schemaResolver(forceAdminTransferSchema),
    defaultValues: { targetEmail: "", reason: "" },
  });
  const mutation = useMutation({
    mutationFn: (v: ForceAdminTransferInput) =>
      api.post(`/platform/schools/${schoolId}/force-admin-transfer`, v),
    onSuccess: () => {
      toast.success("Kepemilikan sekolah berhasil dipindahkan.");
      form.reset();
      onDone();
    },
    onError: (err) => {
      if (!applyServerErrors(err, form.setError, ["targetEmail", "reason"])) {
        toast.error(errorMessage(err, "Transfer kepemilikan gagal diselesaikan."));
      }
    },
  });
  const e = form.formState.errors;

  return (
    <FormDrawer
      open={open}
      title="Paksa transfer admin"
      description={`Jadikan anggota lain sebagai admin dari ${schoolName}. Admin saat ini akan langsung kehilangan perannya; tidak perlu konfirmasi email.`}
      onClose={onClose}
    >
      <form
        className="space-y-4"
        onSubmit={form.handleSubmit((v) => mutation.mutate(v))}
        noValidate
      >
        <Field
          label="Email admin baru"
          htmlFor="ft-email"
          error={e.targetEmail?.message}
          hint="Pengguna harus sudah menjadi anggota sekolah ini."
        >
          <Input id="ft-email" type="email" autoComplete="off" {...form.register("targetEmail")} />
        </Field>
        <Field
          label="Alasan"
          htmlFor="ft-reason"
          error={e.reason?.message}
          hint="Tercatat di log audit."
        >
          <Textarea
            id="ft-reason"
            rows={3}
            placeholder="Admin sebelumnya sudah keluar dan tidak dapat dihubungi."
            {...form.register("reason")}
          />
        </Field>
        <Button type="submit" variant="destructive" disabled={mutation.isPending}>
          {mutation.isPending ? "Memindahkan..." : "Pindahkan kepemilikan"}
        </Button>
      </form>
    </FormDrawer>
  );
}
