"use client";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

// Konfirmasi untuk aksi destruktif atau tidak bisa dibatalkan. Tampil sebagai
// bottom sheet di bawah breakpoint `sm`, dan kartu terpusat di atasnya. Tetap
// berada di atas form sheet yang sedang terbuka.
export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = "Hapus",
  pendingLabel = "Menghapus...",
  destructive = true,
  pending = false,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  description?: React.ReactNode;
  confirmLabel?: string;
  pendingLabel?: string;
  destructive?: boolean;
  pending?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <AlertDialog open={open} onOpenChange={(next) => (next || pending ? undefined : onClose())}>
      <AlertDialogContent {...(description ? {} : { "aria-describedby": undefined })}>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          {description ? <AlertDialogDescription>{description}</AlertDialogDescription> : null}
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel type="button" onClick={onClose} disabled={pending}>
            Batal
          </AlertDialogCancel>
          <AlertDialogAction
            type="button"
            destructive={destructive}
            onClick={onConfirm}
            disabled={pending}
            aria-busy={pending}
          >
            {pending ? pendingLabel : confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
