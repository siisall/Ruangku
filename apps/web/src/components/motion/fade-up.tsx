"use client";

import { motion, useReducedMotion, type HTMLMotionProps } from "motion/react";
import * as React from "react";

interface FadeUpProps extends Omit<HTMLMotionProps<"div">, "ref"> {
  delay?: number;
  distance?: number;
  duration?: number;
  /** "mount" berjalan saat render pertama; "in-view" berjalan saat elemen masuk ke viewport (sekali). */
  trigger?: "mount" | "in-view";
}

export const FadeUp = React.forwardRef<HTMLDivElement, FadeUpProps>(function FadeUp(
  { delay = 0, distance = 16, duration = 0.45, trigger = "mount", children, ...rest }: FadeUpProps,
  ref,
) {
  const prefersReducedMotion = useReducedMotion();
  // `initial` harus identik di server dan browser, jika tidak hydration akan gagal
  // bagi pengguna yang mengaktifkan reduced motion (server tidak tahu setting tersebut).
  // Reduced motion melewati transisinya: konten langsung muncul tanpa gerakan.
  const initial = { opacity: 0, y: distance };
  const animate = { opacity: 1, y: 0 };
  const transition = prefersReducedMotion
    ? { duration: 0, delay: 0 }
    : { duration, delay, ease: [0.22, 1, 0.36, 1] as const };

  if (trigger === "in-view") {
    return (
      <motion.div
        ref={ref}
        initial={initial}
        whileInView={animate}
        viewport={{ once: true, margin: "0px 0px -10% 0px" }}
        transition={transition}
        {...rest}
      >
        {children}
      </motion.div>
    );
  }

  return (
    <motion.div ref={ref} initial={initial} animate={animate} transition={transition} {...rest}>
      {children}
    </motion.div>
  );
});
