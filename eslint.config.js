// @ts-check
import js from "@eslint/js";
import tseslint from "typescript-eslint";

/**
 * 本專案唯一的硬性架構規則（PLAN.md §3）：
 *
 *   src/sim/ 不得 import src/render/、src/app/、src/input/，
 *   也不得觸碰任何瀏覽器 API、時鐘或全域亂數。
 *
 * 這條線是「確定性 / replay 測試 / 熱重載」三者的共同地基 —— 破一次，三個都垮。
 * 所以它由工具強制執行，不靠自律。
 */
const SIM_PURITY_MESSAGE =
  "src/sim/ 必須保持純函式：不得依賴 render/app/input、瀏覽器 API、時鐘或全域亂數。詳見 PLAN.md §3。";

export default tseslint.config(
  { ignores: ["dist", "node_modules"] },

  js.configs.recommended,
  ...tseslint.configs.recommended,

  {
    languageOptions: {
      parserOptions: { ecmaVersion: 2022, sourceType: "module" },
    },
    rules: {
      "@typescript-eslint/consistent-type-imports": "error",
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
      ],
    },
  },

  // ── 模擬層的純度圍籬 ────────────────────────────────────────────
  {
    files: ["src/sim/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            { group: ["**/render/**", "**/render"], message: SIM_PURITY_MESSAGE },
            { group: ["**/app/**", "**/app"], message: SIM_PURITY_MESSAGE },
            { group: ["**/input/**", "**/input"], message: SIM_PURITY_MESSAGE },
            { group: ["**/data/**", "**/data"], message: SIM_PURITY_MESSAGE },
          ],
        },
      ],
      "no-restricted-globals": [
        "error",
        ...[
          "window",
          "document",
          "navigator",
          "performance",
          "localStorage",
          "requestAnimationFrame",
          "fetch",
        ].map((name) => ({ name, message: SIM_PURITY_MESSAGE })),
      ],
      "no-restricted-properties": [
        "error",
        { object: "Math", property: "random", message: SIM_PURITY_MESSAGE },
        { object: "Date", property: "now", message: SIM_PURITY_MESSAGE },
      ],
      "no-restricted-syntax": [
        "error",
        { selector: "NewExpression[callee.name='Date']", message: SIM_PURITY_MESSAGE },
      ],
    },
  },

  // ── 渲染層對狀態唯讀（提醒性質，靠型別上的 Readonly 為主）─────────
  {
    files: ["src/render/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [{ group: ["**/app/**", "**/app"], message: "render 不得依賴 app。" }],
        },
      ],
    },
  },
);
