import js from "@eslint/js";
import globals from "globals";
import tseslint from "typescript-eslint";
import react from "eslint-plugin-react";
import reactHooks from "eslint-plugin-react-hooks";
import css from "@eslint/css";
import { defineConfig, globalIgnores } from "eslint/config";

export default defineConfig([
  globalIgnores(["dist/"]),
  {
    files: ["**/*.{js,mjs,cjs,ts,mts,cts,jsx,tsx}"],
    extends: [js.configs.recommended, reactHooks.configs.flat.recommended],
  },
  {
    files: ["**/*.{jsx,tsx}"],
    extends: [react.configs.flat.recommended, react.configs.flat["jsx-runtime"]],
    settings: { react: { version: "detect" } },
  },
  {
    files: ["**/*.{ts,mts,cts,tsx}"],
    extends: [tseslint.configs.recommended],
    rules: { "react/prop-types": "off" },
  },
  { files: ["src/**/*.{js,jsx,ts,tsx}"], languageOptions: { globals: globals.browser } },
  { files: ["*.{js,mjs,cjs}"], languageOptions: { globals: globals.node } },
  {
    files: ["**/*.css"],
    language: "css/css",
    extends: [css.configs.recommended],
    rules: {
      "css/no-invalid-properties": ["error", { allowUnknownVariables: true }],
    },
  },
]);
