import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const config = JSON.parse(
  readFileSync(resolve(process.cwd(), "src-tauri/tauri.conf.json"), "utf8"),
) as {
  app: {
    windows: {
      width: number;
      height: number;
      minWidth?: number;
      minHeight?: number;
    }[];
  };
};

const [mainWindow] = config.app.windows;
/** One 140px cover column plus 16px page gutters on each side (DESIGN.md). */
const NARROWEST_LAYOUT = 140 + 2 * 16;
/** Enough width for five 140px columns with 24px gutters and page padding. */
const FIVE_COLUMNS = 5 * 140 + 4 * 24 + 2 * 24;

describe("desktop window", () => {
  it("opens wide enough to show the cover grid as a shelf", () => {
    expect(mainWindow?.width).toBeGreaterThanOrEqual(FIVE_COLUMNS);
    expect(mainWindow?.height).toBeGreaterThanOrEqual(720);
  });

  it("cannot shrink below the narrowest layout the app supports", () => {
    expect(mainWindow?.minWidth).toBeGreaterThanOrEqual(NARROWEST_LAYOUT);
    expect(mainWindow?.minHeight).toBeGreaterThan(0);
    expect(mainWindow?.minWidth).toBeLessThanOrEqual(mainWindow?.width ?? 0);
  });
});
