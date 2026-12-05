import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(resolve(process.cwd(), "src/App.css"), "utf8");

/** Rules outside any at-rule, with their selector and declarations. */
function topLevelRules(source: string): { selector: string; body: string }[] {
  const rules: { selector: string; body: string }[] = [];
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
        const trimmed = selector.trim();
        if (!trimmed.startsWith("@")) rules.push({ selector: trimmed, body });
        selector = "";
      }
      continue;
    }
    if (depth === 0) selector += char;
    else if (depth === 1) body += char;
  }
  return rules;
}

/** Top-level rules (outside any at-rule) whose selector list includes `*`. */
function topLevelUniversalRules(source: string): string[] {
  return topLevelRules(source)
    .filter(({ selector }) => /(^|,)\s*\*(\s|,|$|::)/.test(selector))
    .map(({ body }) => body);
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

  it("does not need !important, because no top-level rule sets its own motion", () => {
    // The reduced-motion `*` rule is unlayered, so it outranks Tailwind's
    // layered utilities. An unlayered element rule with a transition (e.g.
    // `body { transition }`) would outrank `*` and keep animating.
    expect(css).not.toMatch(/!important/);
    const unconditionalMotion = topLevelRules(css).filter(
      ({ selector, body }) =>
        !selector.includes("*") && /(^|;|\s)(transition|animation)\s*:/.test(body),
    );
    expect(unconditionalMotion).toEqual([]);
  });
});
