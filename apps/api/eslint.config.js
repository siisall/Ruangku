import { nodeConfig } from "@ruangku/eslint-config/node";
import tseslint from "typescript-eslint";

export default tseslint.config(
  {
    // File config berada di luar glob `include` tsconfig.json, jadi projectService ESLint
    // bertipe tidak bisa me-resolve-nya. Lewati saja daripada memperluas project — ini hanya
    // file config biasa dan tidak butuh typed linting.
    ignores: [
      "dist/**",
      "eslint.config.js",
      "vitest.config.ts",
      // Script build (mode plain) dan bundle Vercel yang dihasilkannya.
      "scripts/**",
      "index.mjs",
      "src/vercel-assets.cjs",
      "src/vercel-assets.d.cts",
    ],
  },
  ...nodeConfig,
  {
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
);
