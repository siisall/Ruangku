import { cn } from "@/lib/utils";

/**
 * Geometri bersama untuk logo di halaman web dan ikon raster (favicon/OG).
 * Nilai hex disesuaikan dengan palet brand Ruangku; next/og tidak bisa membaca CSS variables.
 */
export const LOGO_HEX = {
  indigo: "#1E3A8A",
  cyan: "#38BDF8",
  yellow: "#FBBF24",
  paper: "#FFFFFF",
} as const;

export const LOGO_PATH = {
  base: "M5 10a6 6 0 0 1 6-6h10a6 6 0 0 1 6 6v12a6 6 0 0 1-6 6H11a6 6 0 0 1-6-6V10z",
  loop: "M10.5 10.5c0-1.1.9-2 2-2h4.2c3.2 0 5.3 1.8 5.3 4.5s-2.1 4.5-5.3 4.5h-4.2v-3h3.9c1.2 0 2-.5 2-1.5s-.8-1.5-2-1.5h-3.9v-1z",
  stem: "M10.5 10.5a1.5 1.5 0 0 1 3 0v12a1.5 1.5 0 0 1-3 0v-12z",
  leg: "M15.8 17.5h3.5l3.1 4.7c.4.6 0 1.3-.8 1.3h-2.1c-.5 0-.9-.2-1.2-.6l-2.5-5.4z",
} as const;

/** Ikon datar untuk favicon, Apple icon, dan gambar Open Graph. */
export function LogoArt({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32">
      <path d={LOGO_PATH.base} fill={LOGO_HEX.indigo} />
      <path d={LOGO_PATH.loop} fill={LOGO_HEX.cyan} />
      <path d={LOGO_PATH.stem} fill={LOGO_HEX.paper} />
      <path d={LOGO_PATH.leg} fill={LOGO_HEX.yellow} />
    </svg>
  );
}

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn("size-9 shrink-0", className)} aria-hidden>
      <path d={LOGO_PATH.base} className="fill-[#1E3A8A] dark:fill-[#2563EB]" />
      <path d={LOGO_PATH.loop} className="fill-[#38BDF8] dark:fill-[#7DD3FC]" />
      <path d={LOGO_PATH.stem} className="fill-white" />
      <path d={LOGO_PATH.leg} className="fill-[#FBBF24]" />
    </svg>
  );
}

/** Ikon beserta wordmark sekolah dua baris yang dipakai di situs publik. */
export function LogoLockup({
  className,
  markClassName,
  compact = false,
}: {
  className?: string;
  markClassName?: string;
  /** Sembunyikan baris "Online School" pada layar paling kecil. */
  compact?: boolean;
}) {
  return (
    <span className={cn("flex min-w-0 items-center gap-2.5", className)}>
      <LogoMark className={markClassName} />
      <span className="min-w-0 leading-none">
        <span className="block truncate text-[15px] font-bold tracking-tight">Ruangku</span>
        <span
          className={cn(
            "text-muted-foreground mt-1 block text-[11px]",
            compact && "hidden sm:block",
          )}
        >
          Online School
        </span>
      </span>
    </span>
  );
}
