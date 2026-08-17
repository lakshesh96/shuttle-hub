import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

/**
 * Structural guard for constitution Principle I.
 *
 * The rating engine must be a pure function of (ratings, result, settings):
 * no I/O, no clock, no randomness. These tests make that mechanically
 * enforceable rather than something a reviewer has to remember.
 */

const pkgRoot = new URL("..", import.meta.url).pathname;

function sourceFiles(dir: string): string[] {
  let out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) out = out.concat(sourceFiles(full));
    else if (entry.endsWith(".ts")) out.push(full);
  }
  return out;
}

describe("rating engine purity", () => {
  it("declares no runtime dependencies", () => {
    const pkg = JSON.parse(readFileSync(join(pkgRoot, "package.json"), "utf8")) as {
      dependencies?: Record<string, string>;
      peerDependencies?: Record<string, string>;
    };
    expect(Object.keys(pkg.dependencies ?? {})).toEqual([]);
    expect(Object.keys(pkg.peerDependencies ?? {})).toEqual([]);
  });

  it("never reads a clock, consults randomness, or performs I/O", () => {
    const banned: Array<[RegExp, string]> = [
      [/\bDate\.now\s*\(/, "Date.now()"],
      [/\bnew\s+Date\b/, "new Date()"],
      [/\bMath\.random\s*\(/, "Math.random()"],
      [/\bperformance\.now\s*\(/, "performance.now()"],
      [/from\s+["']node:/, "a node: builtin import"],
      [/from\s+["']@aws-sdk\//, "an AWS SDK import"],
      [/\bfetch\s*\(/, "fetch()"],
      [/\bcrypto\b/, "crypto"],
    ];

    const offences: string[] = [];
    for (const file of sourceFiles(join(pkgRoot, "src"))) {
      const text = readFileSync(file, "utf8");
      for (const [pattern, label] of banned) {
        if (pattern.test(text)) {
          offences.push(`${file.replace(pkgRoot, "")} uses ${label}`);
        }
      }
    }

    expect(offences).toEqual([]);
  });
});
