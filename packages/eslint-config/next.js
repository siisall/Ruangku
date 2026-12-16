import globals from "globals";
import { fixupPluginRules } from "@eslint/compat";
import nextPlugin from "@next/eslint-plugin-next";
import reactPlugin from "eslint-plugin-react";
import reactHooks from "eslint-plugin-react-hooks";
import { baseConfig } from "./base.js";
import tseslint from "typescript-eslint";

export const nextConfig = tseslint.config(...baseConfig, {
  languageOptions: {
    globals: { ...globals.browser, ...globals.node },
  },
  plugins: {
    // eslint-plugin-react masih memanggil API context yang sudah dihapus di ESLint 10;
    // @eslint/compat memulihkannya sampai plugin tersebut mendukung ESLint 10.
    react: fixupPluginRules(reactPlugin),
    "react-hooks": reactHooks,
    "@next/next": nextPlugin,
  },
  settings: { react: { version: "detect" } },
  rules: {
    ...reactPlugin.configs.recommended.rules,
    ...reactHooks.configs.recommended.rules,
    ...nextPlugin.configs.recommended.rules,
    ...nextPlugin.configs["core-web-vitals"].rules,
    "react/react-in-jsx-scope": "off",
    "react/prop-types": "off",
  },
});

export default nextConfig;
