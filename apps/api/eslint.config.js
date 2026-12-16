import { nodeConfig } from "@ruangku/eslint-config/node";
import tseslint from "typescript-eslint";

export default tseslint.config(
  {
    // Config files live outside tsconfig.json's `include` glob, so the typed Eslint projectservice can't resolve them. Skip the rather than widening the project - they're plain config files and don't need typed linting.
    ignores: [
      "dist/**",
      "eslint.config.js",
      "vitest.config.ts",
      // Build script (plain mode) and the Vercel bundle it writes.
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
