import { describe, expect, it, vi } from "vitest";

vi.mock("openclaw/plugin-sdk/plugin-entry", () => ({
  definePluginEntry: (entry: unknown) => entry,
}));

describe("plugin entry", () => {
  it("exports the file-browser plugin metadata", async () => {
    const { default: plugin } = await import("../index.ts");

    expect(plugin.id).toBe("file-browser");
    expect(plugin.name).toBe("File Browser");
  });
});
