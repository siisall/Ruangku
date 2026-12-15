// Root ESLint flat config (ESLint 9). Lightweight by design: workspace
// packages extend `@ruangku/eslint-config` with their own settings. Running
// ESLint from the repo root may touch files across workspaces; type-aware
// rules would need one merged project that doesn't exist, so we stick to
// plain `recommended` here. Strict `tsc` per workspace is the real
// type-safety gate.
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
