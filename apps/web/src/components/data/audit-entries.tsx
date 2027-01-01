"use client";

// Daftar entri yang dipakai bersama oleh audit log sekolah dan platform:
// loading, error (dengan coba lagi), kosong, dan perubahan sebelum/sesudah tiap entri.

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { auditChanges, formatAuditValue } from "@/lib/audit-diff";
import { EmptyState } from "@/components/data/data-card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export interface AuditRow {
  _id: string;
  action: string;
  resource: string;
  resourceId: string | null;
  schoolId?: string | null;
  actorRoleAtTime: string;
  metadata?: Record<string, unknown> & { requestId?: string | null };
  before?: unknown;
  after?: unknown;
  createdAt: string;
}

export function AuditEntries({
  rows,
  isLoading,
  isError,
  onRetry,
  context,
}: {
  rows: AuditRow[] | undefined;
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
  /** Teks tambahan setelah resource, misalnya nama sekolah pada log platform. */
  context: (row: AuditRow) => string;
}) {
  if (isLoading) {
    return (
      <div className="divide-border divide-y" aria-busy="true" aria-label="Memuat">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="space-y-2 px-5 py-3">
            <Skeleton className="h-3 w-40" />
            <Skeleton className="h-3 w-64 max-w-full" />
          </div>
        ))}
      </div>
    );
  }
  if (isError) {
    return (
      <EmptyState
        title="Log audit gagal dimuat."
        description="Periksa koneksi Anda lalu coba lagi."
        action={
          <Button size="sm" variant="outline" onClick={onRetry}>
            Coba lagi
          </Button>
        }
      />
    );
  }
  if (!rows || rows.length === 0) return <EmptyState title="Tidak ada entri yang cocok" />;

  return (
    <ul className="divide-border divide-y">
      {rows.map((r) => (
        <AuditEntry key={r._id} row={r} context={context(r)} />
      ))}
    </ul>
  );
}

function AuditEntry({ row, context }: { row: AuditRow; context: string }) {
  const [open, setOpen] = useState(false);
  const changes = auditChanges(row.before, row.after);
  const detailId = `audit-${row._id}`;
  return (
    <li className="px-5 py-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="font-mono text-xs break-all">{row.action}</p>
        <span className="text-muted-foreground text-xs">
          {new Date(row.createdAt).toLocaleString("id-ID")}
        </span>
      </div>
      <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
        <p className="text-muted-foreground text-xs break-all">
          resource: {row.resource}
          {context}
          {row.actorRoleAtTime ? ` · oleh ${row.actorRoleAtTime}` : ""}
        </p>
        {changes.length > 0 ? (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="h-8 px-2 text-xs"
            aria-expanded={open}
            aria-controls={detailId}
            onClick={() => setOpen((v) => !v)}
          >
            {open ? "Sembunyikan perubahan" : `${changes.length} perubahan`}
            <ChevronDown
              className={cn("size-3.5 transition-transform", open && "rotate-180")}
              aria-hidden
            />
          </Button>
        ) : null}
      </div>
      {open ? (
        <div id={detailId} className="bg-muted/40 mt-2 overflow-x-auto rounded-lg border">
          <table className="w-full text-xs">
            <thead className="text-muted-foreground text-left">
              <tr className="border-b">
                <th scope="col" className="px-3 py-2 font-medium">
                  Field
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  Sebelum
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  Sesudah
                </th>
              </tr>
            </thead>
            <tbody className="divide-border divide-y">
              {changes.map((c) => (
                <tr key={c.field} className="align-top">
                  <th scope="row" className="px-3 py-2 text-left font-mono font-normal">
                    {c.field}
                  </th>
                  <td className="text-muted-foreground max-w-[16rem] px-3 py-2 font-mono break-all">
                    {formatAuditValue(c.before)}
                  </td>
                  <td className="max-w-[16rem] px-3 py-2 font-mono break-all">
                    {formatAuditValue(c.after)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </li>
  );
}
