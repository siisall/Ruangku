"use client";

import Link from "next/link";
import type { Route } from "next";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Clock, Pause, CheckCircle2, XCircle, TrendingUp } from "lucide-react";
import { api } from "@/lib/api-client";
import { SAMPLE_PLATFORM } from "@/lib/sample-data";
import { useSampleMode } from "@/providers/sample-mode";
import { useAuth } from "@/providers/auth-provider";
import { PageHeader } from "@/components/layout/page-header";
import { DataCard, EmptyState } from "@/components/data/data-card";
import { Button } from "@/components/ui/button";
import { SplitChart, TrendChart, fillRecentMonths } from "@/components/dashboard/charts";

interface StatsResponse {
  counts: {
    total: number;
    pending: number;
    active: number;
    suspended: number;
    rejected: number;
  };
  recentSignups: {
    id: string;
    name: string;
    type: string;
    status: "pending_approval" | "active" | "suspended" | "rejected";
    createdAt: string;
  }[];
  signupsByMonth?: { month: string; total: number }[];
}

const STATUS_BADGE: Record<StatsResponse["recentSignups"][number]["status"], string> = {
  pending_approval: "bg-[var(--warning)]/15 text-foreground",
  active: "bg-[var(--success)]/15 text-success",
  suspended: "bg-[var(--destructive)]/15 text-danger",
  rejected: "bg-muted text-muted-foreground line-through",
};

const STATUS_LABEL: Record<StatsResponse["recentSignups"][number]["status"], string> = {
  pending_approval: "Menunggu",
  active: "Aktif",
  suspended: "Ditangguhkan",
  rejected: "Ditolak",
};

export default function PlatformOverviewPage() {
  const { user } = useAuth();
  const sample = useSampleMode();
  const stats = useQuery({
    queryKey: ["platform-stats"],
    queryFn: () => api.get<StatsResponse>("/platform/stats"),
    enabled: !sample.on,
  });
  const data = (sample.on ? SAMPLE_PLATFORM : stats.data) as StatsResponse | undefined;
  const isLoading = sample.busy || (!sample.on && stats.isLoading);

  const counts = data?.counts;
  const hasPending = (counts?.pending ?? 0) > 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Selamat datang${user ? `, ${user.firstName}` : ""}.`}
        description="Ringkasan seluruh sekolah di platform Ruangku."
      >
        <Button asChild size="sm">
          <Link href="/platform/schools">
            Buka daftar sekolah <ArrowRight className="ml-1" />
          </Link>
        </Button>
      </PageHeader>

      <section aria-label="KPI Platform" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <Kpi
          label="Total sekolah"
          value={counts?.total}
          icon={TrendingUp}
          tone="primary"
          loading={isLoading}
          href="/platform/schools"
        />
        <Kpi
          label="Menunggu persetujuan"
          value={counts?.pending}
          icon={Clock}
          tone="warning"
          loading={isLoading}
          highlighted={hasPending}
          href="/platform/approvals"
        />
        <Kpi
          label="Aktif"
          value={counts?.active}
          icon={CheckCircle2}
          tone="success"
          loading={isLoading}
          href="/platform/schools"
        />
        <Kpi
          label="Ditangguhkan"
          value={counts?.suspended}
          icon={Pause}
          tone="danger"
          loading={isLoading}
        />
        <Kpi
          label="Ditolak"
          value={counts?.rejected}
          icon={XCircle}
          tone="muted"
          loading={isLoading}
        />
      </section>

      <div className="grid gap-4 lg:grid-cols-3">
        <DataCard
          title="Sekolah baru"
          description="Pengajuan yang masuk dalam enam bulan terakhir."
          className="lg:col-span-2"
        >
          <TrendChart
            data={fillRecentMonths(data?.signupsByMonth ?? [])}
            name="Sekolah"
            variant="bar"
          />
        </DataCard>
        <DataCard title="Status sekolah" description="Semua sekolah di platform.">
          <SplitChart
            slices={[
              { name: "Aktif", value: counts?.active ?? 0 },
              { name: "Menunggu", value: counts?.pending ?? 0 },
              { name: "Ditangguhkan", value: counts?.suspended ?? 0 },
              { name: "Ditolak", value: counts?.rejected ?? 0 },
            ]}
          />
        </DataCard>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <DataCard
          title="Persetujuan tertunda"
          description="Sekolah yang menunggu keputusan."
          className="lg:col-span-1"
        >
          <div className="p-5">
            {isLoading ? (
              <div className="bg-muted h-8 w-24 animate-pulse rounded" />
            ) : hasPending ? (
              <>
                <p className="text-foreground text-4xl font-semibold tabular-nums">
                  {counts!.pending}
                </p>
                <p className="text-muted-foreground mt-1 text-sm">
                  sekolah menunggu peninjauan kamu.
                </p>
                <Button asChild size="sm" className="mt-4">
                  <Link href="/platform/approvals">
                    Tinjau antrean <ArrowRight className="ml-1" />
                  </Link>
                </Button>
              </>
            ) : (
              <EmptyState
                title="Semua sudah beres"
                description="Tidak ada sekolah yang menunggu persetujuan saat ini."
              />
            )}
          </div>
        </DataCard>

        <DataCard
          title="Pendaftaran terbaru"
          description="Pengajuan dan sekolah yang baru disetujui."
          className="lg:col-span-2"
        >
          {isLoading ? (
            <div className="divide-border divide-y">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="flex h-14 items-center gap-4 px-5">
                  <div className="bg-muted h-3 w-1/3 animate-pulse rounded" />
                  <div className="bg-muted h-3 w-1/5 animate-pulse rounded" />
                </div>
              ))}
            </div>
          ) : data && data.recentSignups.length > 0 ? (
            <ul className="divide-border divide-y">
              {data.recentSignups.map((s) => {
                const row = (
                  <>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{s.name}</p>
                      <p className="text-muted-foreground truncate text-xs capitalize">
                        {s.type} · {new Date(s.createdAt).toLocaleDateString("id-ID")}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded px-2 py-0.5 text-xs ${STATUS_BADGE[s.status]}`}
                    >
                      {STATUS_LABEL[s.status]}
                    </span>
                  </>
                );
                return (
                  <li key={s.id}>
                    {/* Sekolah contoh tidak memiliki halaman detail di server. */}
                    {sample.on ? (
                      <div className="flex items-center justify-between gap-4 px-5 py-3">{row}</div>
                    ) : (
                      <Link
                        href={`/platform/schools/${s.id}` as Route}
                        className="hover:bg-muted/40 flex items-center justify-between gap-4 px-5 py-3 transition-colors"
                      >
                        {row}
                      </Link>
                    )}
                  </li>
                );
              })}
            </ul>
          ) : (
            <EmptyState title="Belum ada sekolah" description="Pendaftaran akan muncul di sini." />
          )}
        </DataCard>
      </div>
    </div>
  );
}

const TONE_STYLE: Record<string, { bg: string; text: string; ring: string }> = {
  primary: { bg: "bg-primary/10", text: "text-primary", ring: "ring-primary/20" },
  warning: {
    bg: "bg-[var(--warning)]/15",
    text: "text-foreground",
    ring: "ring-[var(--warning)]/30",
  },
  success: { bg: "bg-[var(--success)]/15", text: "text-success", ring: "ring-[var(--success)]/30" },
  danger: {
    bg: "bg-[var(--destructive)]/15",
    text: "text-danger",
    ring: "ring-[var(--destructive)]/30",
  },
  muted: { bg: "bg-muted", text: "text-muted-foreground", ring: "ring-border" },
};

function Kpi({
  label,
  value,
  icon: Icon,
  tone,
  loading,
  highlighted,
  href,
}: {
  label: string;
  value: number | undefined;
  icon: React.ComponentType<{ className?: string }>;
  tone: "primary" | "warning" | "success" | "danger" | "muted";
  loading: boolean;
  highlighted?: boolean;
  href?: Route;
}) {
  const t = TONE_STYLE[tone]!;
  const className = `border-border bg-card block rounded-2xl border p-4 shadow-sm ${highlighted ? `ring-2 ${t.ring}` : ""}`;
  const body = (
    <>
      <div className="flex items-center justify-between gap-2">
        <span className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
          {label}
        </span>
        <span className={`grid size-7 place-items-center rounded-md ${t.bg} ${t.text}`}>
          <Icon className="size-4" />
        </span>
      </div>
      <p className="mt-2 text-3xl font-semibold tabular-nums">
        {loading ? (
          <span className="bg-muted inline-block h-7 w-10 animate-pulse rounded" />
        ) : (
          (value ?? 0)
        )}
      </p>
    </>
  );
  if (!href) return <div className={className}>{body}</div>;
  return (
    <Link href={href} className={`${className} hover:border-primary/40 transition-colors`}>
      {body}
    </Link>
  );
}
