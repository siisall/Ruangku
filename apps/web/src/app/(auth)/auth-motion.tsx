"use client";

import { Children, type ReactNode } from "react";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { StatValue } from "@/components/marketing/stat-value";

const EASE = [0.22, 1, 0.36, 1] as const;

const WEEK = [
  { label: "Kehadiran", value: "96%" },
  { label: "Kelas langsung", value: "4" },
  { label: "Catatan", value: "12" },
];

export function AuthStagger({ children }: { children: ReactNode }) {
  const reduce = useReducedMotion();
  const items = Children.toArray(children);

  return (
    <motion.div
      className="space-y-6"
      initial="hidden"
      animate="show"
      variants={{
        hidden: {},
        show: {
          transition: reduce ? { duration: 0 } : { staggerChildren: 0.07, delayChildren: 0.05 },
        },
      }}
    >
      {items.map((child, index) => (
        <motion.div
          key={index}
          variants={{
            hidden: reduce ? { opacity: 1, y: 0 } : { opacity: 0, y: 14 },
            show: {
              opacity: 1,
              y: 0,
              transition: { duration: reduce ? 0 : 0.42, ease: EASE },
            },
          }}
        >
          {child}
        </motion.div>
      ))}
    </motion.div>
  );
}

export function AuthTabFade({ children }: { children: ReactNode }) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      initial={reduce ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: reduce ? 0 : 0.28, ease: EASE }}
    >
      {children}
    </motion.div>
  );
}

const PANELS = {
  login: {
    eyebrow: "Setelah kamu masuk",
    title: "Satu minggu sekolah langsung siap di meja.",
    body: "Kehadiran, kelas langsung, dan catatan terbuka di satu tempat. Angka ini hanya contoh dan akan digantikan data sekolahmu.",
    image: "/marketing/classroom.jpg",
    imageAlt: "Laptop yang membuka sesi kelas langsung",
    stats: WEEK,
    note: "Satu akun untuk staf, keluarga, dan platform.",
  },
  signup: {
    eyebrow: "Sebelum hari pertama",
    title: "Mulai dari dirimu, atau bawa seluruh sekolah.",
    body: "Akun pribadi langsung siap dipakai. Pengajuan sekolah menunggu peninjauan admin Ruangku, lalu login yang sama membuka dasbor.",
    image: "/marketing/elementary.jpg",
    imageAlt: "Siswa di ruang kelas sekolah dasar",
    stats: [
      { label: "Akun", value: "1" },
      { label: "Tinjauan", value: "1" },
      { label: "Peran", value: "8" },
    ],
    note: "Kamu bisa mendaftarkan sekolah nanti, atau menunggu undangan.",
  },
} as const;

export function AuthPreview() {
  const pathname = usePathname();
  const reduce = useReducedMotion();
  const panel = pathname.startsWith("/signup") ? PANELS.signup : PANELS.login;
  const motionProps = reduce
    ? { initial: false as const, animate: { opacity: 1, y: 0 }, exit: { opacity: 1, y: 0 } }
    : {
        initial: { opacity: 0, y: 16 },
        animate: { opacity: 1, y: 0 },
        exit: { opacity: 0, y: -12 },
      };

  return (
    <aside className="px-4 pb-6 sm:px-8 lg:p-4">
      <div className="bg-muted flex flex-col overflow-hidden rounded-3xl p-4 sm:p-6 lg:sticky lg:top-4 lg:h-[calc(100dvh-2rem)] lg:p-8 xl:p-10">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={panel.eyebrow}
            className="flex min-h-0 flex-1 flex-col"
            initial={motionProps.initial}
            animate={motionProps.animate}
            exit={motionProps.exit}
            transition={{ duration: reduce ? 0 : 0.3, ease: "easeInOut" }}
          >
            <p className="text-primary text-sm font-semibold">{panel.eyebrow}</p>
            <h2 className="mt-3 max-w-md text-2xl font-semibold tracking-tight sm:text-3xl xl:text-4xl">
              {panel.title}
            </h2>
            <p className="text-muted-foreground mt-3 max-w-md text-sm leading-relaxed">
              {panel.body}
            </p>

            <div className="flex lg:min-h-0 lg:flex-1 lg:items-center">
              <article className="bg-card mx-auto mt-6 w-full overflow-hidden rounded-2xl shadow-sm lg:mt-0">
                <div className="relative aspect-16/8 overflow-hidden sm:aspect-16/7">
                  <Image
                    src={panel.image}
                    alt={panel.imageAlt}
                    fill
                    sizes="(min-width: 1024px) 40vw, 100vw"
                    className="object-cover object-center"
                    priority
                  />
                </div>
                <div className="p-4 sm:p-5">
                  <dl className="grid grid-cols-3 gap-3">
                    {panel.stats.map((item) => (
                      <div key={item.label} className="min-w-0">
                        <dt className="text-muted-foreground text-xs">{item.label}</dt>
                        <dd className="mt-1 text-xl font-semibold tracking-tight sm:text-2xl">
                          <StatValue value={item.value} />
                        </dd>
                      </div>
                    ))}
                  </dl>
                </div>
              </article>
            </div>

            <p className="text-muted-foreground mt-4 text-sm leading-relaxed lg:pt-6">
              {panel.note}
            </p>
          </motion.div>
        </AnimatePresence>
      </div>
    </aside>
  );
}
