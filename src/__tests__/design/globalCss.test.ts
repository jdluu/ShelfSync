import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(resolve(process.cwd(), "src/App.css"), "utf8");

/** Top-level rules (outside any at-rule) whose selector list includes `*`. */
function topLevelUniversalRules(source: string): string[] {
  const rules: string[] = [];
  let depth = 0;
  let selector = "";
  let body = "";
  for (const char of source.replace(/\/\*[\s\S]*?\*\//g, "")) {
    if (char === "{") {
      depth += 1;
      if (depth === 1) body = "";
      continue;
    }
    if (char === "}") {
      depth -= 1;
      if (depth === 0) {
        if (/(^|,)\s*\*(\s|,|$|::)/.test(selector.trim()) && !selector.trim().startsWith("@")) {
          rules.push(body);
        }
        selector = "";
      }
      continue;
    }
    if (depth === 0) selector += char;
    else if (depth === 1) body += char;
  }
  return rules;
}

describe("global CSS", () => {
  it("does not put a transition on every element", () => {
    // An unlayered `* { transition }` outranks Tailwind's layered utilities and
    // silently replaces every `transition-*` class in the app.
    const offenders = topLevelUniversalRules(css).filter((body) => /transition\s*:/.test(body));
    expect(offenders).toEqual([]);
  });

  it("still honours reduced motion", () => {
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)/);
  });
});
