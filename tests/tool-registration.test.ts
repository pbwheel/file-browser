import { describe, expect, it, vi } from "vitest";

const listMock = vi.fn();
const statMock = vi.fn();
const readTextMock = vi.fn();
const createFileBrowserServiceMock = vi.fn(() => ({
  list: listMock,
  stat: statMock,
  readText: readTextMock,
}));

vi.mock("openclaw/plugin-sdk/plugin-entry", () => ({
  definePluginEntry: (entry: unknown) => entry,
}));

vi.mock("../src/fs-service.ts", () => ({
  createFileBrowserService: createFileBrowserServiceMock,
}));

describe("file_browser tool registration", () => {
  it("registers the file_browser tool", async () => {
    const registerTool = vi.fn();
    const { default: plugin } = await import("../index.ts");

    plugin.register({
      config: {
        basePath: "/tmp/base",
        maxEntries: 50,
        maxReadBytes: 8192,
        allowHidden: false,
      },
      registerTool,
    });

    expect(registerTool).toHaveBeenCalledTimes(1);
    expect(registerTool).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "file_browser",
      }),
    );
  });

  it("executes list requests through the filesystem service", async () => {
    const registerTool = vi.fn();
    listMock.mockResolvedValueOnce({
      ok: true,
      action: "list",
      path: "",
      name: "",
      parent_path: null,
      page: 1,
      page_size: 12,
      has_prev: false,
      has_next: false,
      entries: [],
    });

    const { default: plugin } = await import("../index.ts");

    plugin.register({
      config: {
        basePath: "/tmp/base",
        maxEntries: 50,
        maxReadBytes: 8192,
        allowHidden: false,
      },
      registerTool,
    });

    const registeredTool = registerTool.mock.calls[0]?.[0];
    const result = await registeredTool.execute("tool-call-id", {
      action: "list",
      path: "",
      page: 1,
      page_size: 12,
      show_hidden: false,
    });

    expect(createFileBrowserServiceMock).toHaveBeenCalledWith({
      basePath: "/tmp/base",
      maxEntries: 50,
      maxReadBytes: 8192,
      allowHidden: false,
    });
    expect(listMock).toHaveBeenCalledWith({
      path: "",
      page: 1,
      pageSize: 12,
      showHidden: false,
    });
    expect(result).toEqual({
      ok: true,
      action: "list",
      path: "",
      name: "",
      parent_path: null,
      page: 1,
      page_size: 12,
      has_prev: false,
      has_next: false,
      entries: [],
    });
  });
});
