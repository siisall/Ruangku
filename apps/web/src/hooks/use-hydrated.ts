"use client";

import { useSyncExternalStore } from "react";

const subscribeNever = () => () => undefined;

/**
 * Bernilai false saat render server dan hydration, lalu true di client setelahnya.
 * Untuk UI yang bergantung pada state khusus browser (theme, window), sehingga render
 * server dan render pertama di client tetap cocok.
 */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    subscribeNever,
    () => true,
    () => false,
  );
}

/** `window.location.origin` di client, "" di server. */
export function useOrigin(): string {
  return useSyncExternalStore(
    subscribeNever,
    () => window.location.origin,
    () => "",
  );
}

function subscribeHash(onChange: () => void): () => void {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}

/** Hash URL tanpa "#", selalu sinkron dengan navigasi. "" di server. */
export function useLocationHash(): string {
  return useSyncExternalStore(
    subscribeHash,
    () => window.location.hash.replace(/^#/u, ""),
    () => "",
  );
}
