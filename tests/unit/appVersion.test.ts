import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// The mobile app reads this file at launch. See "Versión de la app" in the README.
describe("app-version.json", () => {
  it("has the latest store version of each platform as x.y.z", () => {
    const versions = JSON.parse(readFileSync("public/app-version.json", "utf8"));
    expect(Object.keys(versions).sort()).toEqual(["android", "ios"]);
    for (const platform of ["android", "ios"]) {
      expect(versions[platform].latest, platform).toMatch(/^\d+\.\d+\.\d+$/);
    }
  });
});
