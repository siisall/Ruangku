import type { Metadata } from "next";
import { CreateSchoolForm } from "./create-school-form";
import { PageHeader } from "@/components/layout/page-header";

export const metadata: Metadata = {
  title: "Sekolah baru",
  robots: { index: false, follow: false },
};

export default function NewSchoolPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Buat sekolah baru"
        description="Siapkan sekolah baru secara langsung. Sekolah akan dibuat dalam status aktif dan pemiliknya akan menerima email untuk mengatur kata sandi."
      />
      <CreateSchoolForm />
    </div>
  );
}
