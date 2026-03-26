import { describe, expect, it } from "vitest";

import { resolveBrowserPath } from "../src/path-guard.ts";

describe("resolveBrowserPath", () => {
  it("resolves root and nested relative paths under the base path", () => {
    const rootResult = resolveBrowserPath("/tmp/base", "");

    expect(rootResult).toEqual({
      relativePath: "",
      absolutePath: "/tmp/base",
      displayPath: "/",
    });

    const nestedResult = resolveBrowserPath("/tmp/base", "app/logs");

    expect(nestedResult).toEqual({
      relativePath: "app/logs",
      absolutePath: "/tmp/base/app/logs",
      displayPath: "/app/logs",
    });
  });

  it("rejects absolute paths", () => {
    expect(() => resolveBrowserPath("/tmp/base", "/etc/passwd")).toThrow(
      "INVALID_PATH",
    );
  });

  it("rejects parent traversal", () => {
    expect(() => resolveBrowserPath("/tmp/base", "../etc/passwd")).toThrow(
      "INVALID_PATH",
    );
    expect(() => resolveBrowserPath("/tmp/base", "app/../secret.txt")).toThrow(
      "INVALID_PATH",
    );
  });
});
