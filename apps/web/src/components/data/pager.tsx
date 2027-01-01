"use client";

import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { api, type Page } from "@/lib/api-client";
import { SAMPLE_LISTS } from "@/lib/sample-data";
import { useSampleMode } from "@/providers/sample-mode";
import { isDemoPath } from "@/lib/demo/mode";

const PAGE_SIZE = 20;

export interface PageControl {
  page: number;
  setPage: (page: number) => void;
}

// Daftar dengan pagination server. Kirim `control` (misalnya dari useListParams)
// agar halaman tersimpan di URL; tanpanya, halaman disimpan di state komponen.
export function usePagedList<T>(
  key: string,
  path: string,
  extra?: Record<string, string | number | undefined>,
  control?: PageControl,
) {
  const [localPage, setLocalPage] = useState(1);
  const page = control?.page ?? localPage;
  const setPage = control?.setPage ?? setLocalPage;
  const sample = useSampleMode();
  // Path data sekolah dilayani oleh sekolah demo di mode sampel (lewat API client);
  // daftar lainnya fallback ke sampel statis di bawah ini.
  const staticSample = sample.on && !isDemoPath(path);
  const query = useQuery({
    queryKey: [key, page, extra, sample.on ? "demo" : "live"],
    queryFn: () => api.getPage<T>(path, { page, pageSize: PAGE_SIZE, ...extra }),
    placeholderData: keepPreviousData,
    enabled: !staticSample,
  });
  // Perubahan mode sampel mereset halaman yang tidak dikontrol (disesuaikan saat render).
  const [seenSample, setSeenSample] = useState(sample.on);
  if (seenSample !== sample.on) {
    setSeenSample(sample.on);
    if (!control) setLocalPage(1);
  }
  if (staticSample) {
    const all = SAMPLE_LISTS[key] ?? [];
    const start = (page - 1) * PAGE_SIZE;
    const total = all.length;
    return {
      rows: all.slice(start, start + PAGE_SIZE) as T,
      isLoading: sample.busy,
      isError: false,
      error: null as unknown,
      refetch: () => undefined,
      isSample: true,
      page,
      totalPages: Math.max(1, Math.ceil(total / PAGE_SIZE)),
      total,
      setPage,
    };
  }
  const result: Page<T> | undefined = query.data;
  return {
    rows: result?.items,
    isLoading: query.isLoading || sample.busy,
    isError: query.isError,
    error: query.error as unknown,
    refetch: () => void query.refetch(),
    isSample: false,
    page: result?.page ?? page,
    totalPages: result?.totalPages ?? 1,
    total: result?.total ?? 0,
    setPage,
  };
}

export function Pager({
  page,
  totalPages,
  total,
  onPage,
}: {
  page: number;
  totalPages: number;
  total: number;
  onPage: (page: number) => void;
}) {
  const pages = Math.max(1, totalPages);
  return (
    <footer className="bg-card mt-auto shrink-0 px-5 pt-2 pb-1">
      <div className="space-y-0.5" aria-hidden>
        <div className="bg-indigo-deep h-px opacity-80" />
        <div className="bg-indigo-deep h-px opacity-50" />
        <div className="bg-indigo-deep h-px opacity-30" />
        <div className="bg-indigo-deep h-px opacity-15" />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-sm">
        <p className="text-muted-foreground">
          Halaman {page} dari {pages}
          <span className="px-2" aria-hidden>
            ·
          </span>
          {total} total
        </p>
        <div className="flex gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-10 rounded-full px-4"
            disabled={page <= 1}
            onClick={() => onPage(page - 1)}
          >
            Sebelumnya
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-10 rounded-full px-4"
            disabled={page >= pages}
            onClick={() => onPage(page + 1)}
          >
            Berikutnya
          </Button>
        </div>
      </div>
    </footer>
  );
}
