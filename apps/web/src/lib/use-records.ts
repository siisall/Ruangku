"use client";

import { useCallback, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api } from "@/lib/api-client";
import { errorMessage } from "@/lib/form";

export type DrawerState<T> = { mode: "closed" } | { mode: "create" } | { mode: "edit"; row: T };

// Satu drawer melayani mode "tambah" dan "edit"; form di dalamnya mengikuti data row.
export function useRecordDrawer<T>() {
  const [state, setState] = useState<DrawerState<T>>({ mode: "closed" });
  const close = useCallback(() => setState({ mode: "closed" }), []);
  return {
    state,
    open: state.mode !== "closed",
    editing: state.mode === "edit" ? state.row : null,
    openCreate: () => setState({ mode: "create" }),
    openEdit: (row: T) => setState({ mode: "edit", row }),
    close,
  };
}

// Alur hapus: pilih baris → konfirmasi → DELETE → toast → segarkan daftar.
export function useDeleteRecord<T extends { _id: string }>({
  path,
  invalidate,
  noun,
  onDeleted,
}: {
  /** mis. "/students" — id baris akan ditambahkan di belakang. */
  path: string;
  /** Root query key yang perlu di-refresh setelah data dihapus. */
  invalidate: string[];
  noun: string;
  onDeleted?: (row: T) => void;
}) {
  const qc = useQueryClient();
  const [target, setTarget] = useState<T | null>(null);
  const mutation = useMutation({
    mutationFn: (row: T) => api.delete(`${path}/${row._id}`),
    onSuccess: (_data, row) => {
      toast.success(`${noun} berhasil dihapus.`);
      for (const key of invalidate) void qc.invalidateQueries({ queryKey: [key] });
      setTarget(null);
      onDeleted?.(row);
    },
    // Mencoba ulang tidak akan membantu (mis. "masih ada siswa terdaftar"):
    // tutup dialog dan biarkan toast menjelaskan alasannya.
    onError: (err: unknown) => {
      toast.error(errorMessage(err, `Tidak dapat menghapus ${noun.toLowerCase()}.`));
      setTarget(null);
    },
  });
  const cancel = useCallback(() => {
    if (!mutation.isPending) setTarget(null);
  }, [mutation.isPending]);
  return {
    target,
    ask: (row: T) => setTarget(row),
    cancel,
    confirm: () => {
      if (target) mutation.mutate(target);
    },
    pending: mutation.isPending,
  };
}
