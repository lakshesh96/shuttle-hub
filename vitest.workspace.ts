import { defineWorkspace } from "vitest/config";

export default defineWorkspace([
  {
    // The rating engine runs in complete isolation: no network, no AWS, no
    // credentials. Constitution Principle I depends on this staying true.
    test: {
      name: "rating-engine",
      root: "./packages/rating-engine",
      environment: "node",
    },
  },
  {
    test: {
      name: "api",
      root: "./apps/api",
      environment: "node",
    },
  },
]);
