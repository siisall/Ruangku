import { nextConfig } from "@ruangku/eslint-config/next";
import tseslint from "typescript-eslint";

export default tseslint.config(
  {
    // File config berada di luar glob `include` tsconfig.json, jadi projectService ESLint
    // bertipe tidak bisa me-resolve-nya. Lewati saja daripada memperluas project — ini hanya
    // file config biasa dan tidak butuh typed linting.
    ignores: [
      ".next/**",
      "next.config.ts",
      "postcss.config.js",
      "eslint.config.js",
      "playwright.config.ts",
      "vitest.config.ts",
    ],
  },
  ...nextConfig,
  {
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
  {
    // Intrinsic React Three Fiber (mesh, geometry, lights) adalah tag huruf kecil
    // dengan props yang tidak dikenal aturan DOM. Matikan aturannya di sini, bukan lewat
    // eslint-disable di file: pre-commit menjalankan lint dari root repo, dan config root
    // tidak memuat eslint-plugin-react, sehingga menyebut aturan itu di file akan dianggap error.
    files: ["src/components/marketing/hero-scene.tsx"],
    rules: {
      "react/no-unknown-property": "off",
    },
  },
);
