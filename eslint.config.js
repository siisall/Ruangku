// Konfigurasi ESLint root (flat config). Dibuat ringan: setiap package
// workspace meng-extend `@ruangku/eslint-config` dengan aturannya sendiri.
// Menjalankan ESLint dari root bisa menyentuh banyak workspace; aturan berbasis
// tipe (type-aware) butuh satu project gabungan yang belum ada, jadi di sini
// cukup pakai `recommended`. Pengecekan tipe ketat tetap lewat `tsc` di tiap workspace.
import js from "@eslint/js";
import tseslint from "typescript-eslint";

export default tseslint.config(
  {
    ignores: [
      "**/node_modules/**",
      "**/dist/**",
      "**/build/**",
      "**/.next/**",
      "**/.turbo/**",
      "**/coverage/**",
      "**/playwright-report/**",
      "**/next-env.d.ts",
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    rules: {
      "@typescript-eslint/no-unused-vars": [
        "warn",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
      ],
      "@typescript-eslint/consistent-type-imports": [
        "warn",
        { prefer: "type-imports", fixStyle: "inline-type-imports" },
      ],
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/no-empty-object-type": [
        "warn",
        { allowInterfaces: "with-single-extends" },
      ],
      "no-console": ["warn", { allow: ["warn", "error"] }],
    },
  },
);
