import js from "@eslint/js";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["**/dist/**", "**/cdk.out/**", "**/node_modules/**"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ["packages/rating-engine/src/**/*.ts"],
    rules: {
      // Constitution Principle I: the engine is a pure function. These are the
      // lint-level half of the guard; tests/purity.test.ts is the other half.
      "no-restricted-globals": [
        "error",
        { name: "Date", message: "The rating engine must not read a clock." },
        { name: "fetch", message: "The rating engine must not perform I/O." },
      ],
      "no-restricted-properties": [
        "error",
        { object: "Math", property: "random", message: "The rating engine must be deterministic." },
        { object: "Date", property: "now", message: "The rating engine must not read a clock." },
      ],
    },
  },
);
