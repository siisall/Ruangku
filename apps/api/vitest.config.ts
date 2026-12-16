import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    globals: false,
    include: ["src/**/*.test.ts", "src/**/__test__/**/*.test.ts"],
    // mongodb-memory-server mengunduh ~66mb saat pertama kali jalan; timeout hook default 10 detik terlalu singkat untuk cache kosong, terutama di CI.
    hookTimeout: 120_000,
    testTimeout: 30_000,
    // Jalankan file integration test secara berurutan: masing-masing menyalakan mongodb-memory-server sendiri, dan rate limiter in-process / sinkronisasi index mongoose belum terisolasi baik antar worker paralel.
    fileParallelism: false,
    coverage: {
      provider: "v8",
      include: ["src/modules/**", "src/services/**", "src/utils/**"],
    },
  },
});
