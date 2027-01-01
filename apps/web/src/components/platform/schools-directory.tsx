"use client";

import { useState } from "react";
import Link from "next/link";
import type { Route } from "next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api, ApiError } from "@/lib/api-client";
import { PageHeader } from "@/components/layout/page-header";
import { DataCard, EmptyState } from "@/components/data/data-card";
import { SimpleTable, type Column } from "@/components/data/simple-table";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { SAMPLE_SCHOOLS } from "@/lib/sample-data";
import { useSampleMode } from "@/providers/sample-mode";
import { usePlatformStore, type SchoolStatusFilter } from "@/stores/platform-store";
import { Filter, MoreHorizontal, Plus } from "lucide-react";

interface SchoolRow {
  _id: string;
  name: string;
  type: string;
  contactEmail: string;
  expectedStudentCount: number;
  status: "pending_approval" | "active" | "suspended" | "rejected";
  createdAt: string;
}

const STATUS_LABEL: Record<SchoolRow["status"], string> = {
  pending_approval: "Menunggu",
  active: "Aktif",
  suspended: "Ditangguhkan",
  rejected: "Ditolak",
};

const STATUS_STYLE: Record<SchoolRow["status"], string> = {
  pending_approval: "bg-[var(--warning)]/15 text-foreground",
  active: "bg-[var(--success)]/15 text-success",
  suspended: "bg-[var(--destructive)]/15 text-danger",
  rejected: "bg-muted text-muted-foreground line-through",
};

const FILTER_OPTIONS: { value: SchoolStatusFilter; label: string }[] = [
  { value: "all", label: "Semua sekolah" },
  { value: "pending_approval", label: "Menunggu" },
  { value: "active", label: "Aktif" },
  { value: "suspended", label: "Ditangguhkan" },
  { value: "rejected", label: "Ditolak" },
];

export function SchoolsDirectory({
  title,
  description,
  fixedStatus,
}: {
  title: string;
  description: string;
  fixedStatus?: SchoolStatusFilter;
}) {
  const storedStatus = usePlatformStore((s) => s.schoolStatusFilter);
  const setStatus = usePlatformStore((s) => s.setSchoolStatusFilter);
  const status = fixedStatus ?? storedStatus;
  const sample = useSampleMode();
  const qc = useQueryClient();
  const schools = useQuery({
    queryKey: ["platform-schools", status],
    queryFn: () =>
      api.get<SchoolRow[]>("/platform/schools", {
        query: { status: status === "all" ? undefined : status },
      }),
    enabled: !sample.on,
  });
  const data = sample.on
    ? SAMPLE_SCHOOLS.filter((row) => status === "all" || row.status === status)
    : schools.data;
  const isLoading = sample.busy || (!sample.on && schools.isLoading);

  const approve = useMutation({
    mutationFn: (id: string) => api.post(`/platform/schools/${id}/approve`),
    onSuccess: () => {
      toast.success("Sekolah disetujui.");
      void qc.invalidateQueries({ queryKey: ["platform-schools"] });
      void qc.invalidateQueries({ queryKey: ["platform-stats"] });
    },
    onError: (err: unknown) =>
      toast.error(err instanceof ApiError ? err.message : "Gagal menyetujui sekolah."),
  });

  const reactivate = useMutation({
    mutationFn: (id: string) => api.post(`/platform/schools/${id}/reactivate`),
    onSuccess: () => {
      toast.success("Sekolah diaktifkan kembali.");
      void qc.invalidateQueries({ queryKey: ["platform-schools"] });
      void qc.invalidateQueries({ queryKey: ["platform-stats"] });
    },
    onError: (err: unknown) =>
      toast.error(err instanceof ApiError ? err.message : "Gagal mengaktifkan kembali sekolah."),
  });

  const [reasonModal, setReasonModal] = useState<null | {
    schoolId: string;
    action: "reject" | "suspend";
    schoolName: string;
  }>(null);

  const activeFilterLabel =
    FILTER_OPTIONS.find((o) => o.value === status)?.label ?? "Semua sekolah";

  const cols: Column<SchoolRow>[] = [
    {
      key: "name",
      header: "Sekolah",
      render: (r) =>
        // Sekolah contoh tidak ada di server: tidak ada halaman detail maupun aksi.
        sample.on ? (
          <span className="font-medium">{r.name}</span>
        ) : (
          <Link
            href={`/platform/schools/${r._id}` as Route}
            className="hover:text-primary font-medium underline-offset-4 hover:underline"
          >
            {r.name}
          </Link>
        ),
    },
    { key: "type", header: "Tipe", render: (r) => <span className="capitalize">{r.type}</span> },
    {
      key: "email",
      header: "Kontak",
      render: (r) => <span className="text-xs">{r.contactEmail}</span>,
    },
    {
      key: "students",
      header: "Siswa",
      render: (r) => <span className="tabular-nums">~{r.expectedStudentCount}</span>,
    },
    {
      key: "status",
      header: "Status",
      render: (r) => (
        <span className={`rounded px-2 py-0.5 text-xs ${STATUS_STYLE[r.status]}`}>
          {STATUS_LABEL[r.status]}
        </span>
      ),
    },
    {
      key: "actions",
      header: "",
      render: (r) =>
        sample.on ? null : (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" aria-label="Buka aksi">
                <MoreHorizontal />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuLabel>{r.name}</DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild>
                <Link href={`/platform/schools/${r._id}` as Route}>Lihat detail</Link>
              </DropdownMenuItem>
              {r.status === "pending_approval" ? (
                <>
                  <DropdownMenuItem
                    onSelect={() => approve.mutate(r._id)}
                    disabled={approve.isPending}
                  >
                    Setujui
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onSelect={() =>
                      setReasonModal({ schoolId: r._id, action: "reject", schoolName: r.name })
                    }
                    className="text-danger focus:text-danger"
                  >
                    Tolak...
                  </DropdownMenuItem>
                </>
              ) : null}
              {r.status === "active" ? (
                <DropdownMenuItem
                  onSelect={() =>
                    setReasonModal({ schoolId: r._id, action: "suspend", schoolName: r.name })
                  }
                  className="text-danger focus:text-danger"
                >
                  Tangguhkan...
                </DropdownMenuItem>
              ) : null}
              {r.status === "suspended" ? (
                <DropdownMenuItem
                  onSelect={() => reactivate.mutate(r._id)}
                  disabled={reactivate.isPending}
                >
                  Aktifkan kembali
                </DropdownMenuItem>
              ) : null}
            </DropdownMenuContent>
          </DropdownMenu>
        ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader title={title} description={description}>
        {fixedStatus ? null : (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm">
                <Filter />
                {activeFilterLabel}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuLabel>Filter berdasarkan status</DropdownMenuLabel>
              <DropdownMenuSeparator />
              {FILTER_OPTIONS.map((o) => (
                <DropdownMenuItem
                  key={o.value}
                  onSelect={() => setStatus(o.value)}
                  className={status === o.value ? "bg-accent/40" : ""}
                >
                  {o.label}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
        <Button asChild size="sm">
          <Link href="/platform/schools/new">
            <Plus /> Sekolah baru
          </Link>
        </Button>
      </PageHeader>

      <DataCard>
        <SimpleTable
          rows={data}
          columns={cols}
          isLoading={isLoading}
          empty={<EmptyState title="Tidak ada sekolah yang cocok dengan filter ini" />}
        />
      </DataCard>

      {reasonModal ? (
        <ReasonModal
          schoolId={reasonModal.schoolId}
          action={reasonModal.action}
          schoolName={reasonModal.schoolName}
          onClose={() => setReasonModal(null)}
          onDone={() => {
            setReasonModal(null);
            void qc.invalidateQueries({ queryKey: ["platform-schools"] });
            void qc.invalidateQueries({ queryKey: ["platform-stats"] });
          }}
        />
      ) : null}
    </div>
  );
}

function ReasonModal({
  schoolId,
  action,
  schoolName,
  onClose,
  onDone,
}: {
  schoolId: string;
  action: "reject" | "suspend";
  schoolName: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const [reason, setReason] = useState("");
  const mutation = useMutation({
    mutationFn: () => api.post(`/platform/schools/${schoolId}/${action}`, { reason }),
    onSuccess: () => {
      toast.success(action === "reject" ? "Sekolah ditolak." : "Sekolah ditangguhkan.");
      onDone();
    },
    onError: (err: unknown) =>
      toast.error(
        err instanceof ApiError
          ? err.message
          : `Gagal ${action === "reject" ? "menolak" : "menangguhkan"} sekolah.`,
      ),
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button
        type="button"
        aria-label="Tutup"
        className="bg-foreground/40 absolute inset-0"
        onClick={onClose}
      />
      <div className="bg-card border-border relative w-full max-w-md rounded-lg border p-6 shadow-lg">
        <h2 className="text-lg font-semibold">
          {action === "suspend" ? "Tangguhkan" : "Tolak"} {schoolName}
        </h2>
        <p className="text-muted-foreground mt-1 text-sm">
          {action === "suspend"
            ? "Penangguhan membekukan semua akses masuk untuk sekolah ini. Alasan akan ditampilkan kepada admin."
            : "Penolakan menutup pengajuan ini. Alasan akan dikirim lewat email kepada pemohon."}
        </p>
        <div className="mt-4">
          <Field label="Alasan" htmlFor="reason">
            <Input
              id="reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Jelaskan alasannya secara singkat"
            />
          </Field>
        </div>
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="ghost" size="sm" onClick={onClose}>
            Batal
          </Button>
          <Button
            size="sm"
            variant="destructive"
            onClick={() => mutation.mutate()}
            disabled={reason.length < 3 || mutation.isPending}
          >
            {mutation.isPending ? "Menyimpan..." : action === "suspend" ? "Tangguhkan" : "Tolak"}
          </Button>
        </div>
      </div>
    </div>
  );
}
