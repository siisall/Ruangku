"use client";

import { useState, type Dispatch, type SetStateAction } from "react";

/**
 * State lokal yang bisa diedit, diisi awal dari `source` (biasanya data query) dan
 * di-reset setiap kali identitas `source` berubah — misalnya daftar yang dimuat dari API
 * lalu diedit oleh user. Memakai pola React "adjust state while rendering" daripada
 * effect, sehingga tidak ada render tambahan dengan state lama.
 */
export function useSyncedState<TSource, TState>(
  source: TSource,
  derive: (source: TSource) => TState,
): [TState, Dispatch<SetStateAction<TState>>] {
  const [state, setState] = useState(() => derive(source));
  const [seenSource, setSeenSource] = useState(source);
  if (seenSource !== source) {
    setSeenSource(source);
    setState(derive(source));
  }
  return [state, setState];
}
