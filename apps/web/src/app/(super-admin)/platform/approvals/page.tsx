"use client";

import { SchoolsDirectory } from "@/components/platform/schools-directory";

export default function ApprovalsPage() {
  return (
    <SchoolsDirectory
      title="Persetujuan"
      description="Sekolah yang menunggu keputusan. Setujui atau kembalikan dengan alasan."
      fixedStatus="pending_approval"
    />
  );
}
