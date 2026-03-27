import { describe, expect, it } from "vitest";

import { toBrowserViewModel } from "../examples/presenters/model.ts";
import type {
  BrowserEntryItem,
  BrowserViewModel,
} from "../examples/presenters/types.ts";

describe("presenter types", () => {
  it("supports directory, file, and error view models", () => {
    const entry: BrowserEntryItem = {
      label: "src",
      emphasis: "directory",
      action: { kind: "open-directory", path: "src", page: 1 },
    };

    const models: BrowserViewModel[] = [
      {
        kind: "directory",
        title: "当前目录",
        pathLabel: "/",
        entries: [entry],
        navigation: [],
        hints: [],
      },
      {
        kind: "file",
        title: "文件预览",
        pathLabel: "/README.md",
        content: "hello",
        navigation: [],
      },
      {
        kind: "error",
        title: "路径不可访问",
        message: "路径不可访问",
        recovery: [],
      },
    ];

    expect(models).toHaveLength(3);
  });
});

describe("toBrowserViewModel", () => {
  it("maps list results into a directory view model", () => {
    const vm = toBrowserViewModel({
      ok: true,
      action: "list",
      path: "app",
      name: "app",
      parent_path: "",
      page: 1,
      page_size: 12,
      has_prev: false,
      has_next: true,
      entries: [
        {
          name: "src",
          path: "app/src",
          type: "directory",
          size: null,
          mtime: "2026-03-27T00:00:00.000Z",
        },
        {
          name: "server.log",
          path: "app/server.log",
          type: "file",
          size: 120,
          mtime: "2026-03-27T00:00:00.000Z",
        },
      ],
    });

    expect(vm).toMatchObject({
      kind: "directory",
      title: "当前目录",
      pathLabel: "/app",
      hints: [
        "📁 目录可继续进入",
        "📄 文本文件可打开预览",
      ],
    });
    expect(vm.kind).toBe("directory");

    if (vm.kind !== "directory") {
      throw new Error("expected directory view model");
    }

    expect(vm.entries[0]).toEqual({
      label: "src",
      emphasis: "directory",
      action: { kind: "open-directory", path: "app/src", page: 1 },
    });
    expect(vm.entries[1]).toEqual({
      label: "server.log",
      emphasis: "file",
      action: { kind: "open-file", path: "app/server.log", offset: 0 },
    });
    expect(vm.navigation).toEqual([
      { kind: "go-parent", label: "⬅️ 上级", path: "", page: 1 },
      { kind: "go-next-page", label: "➡️ 下一页", path: "app", page: 2 },
    ]);
  });

  it("maps read_text results into a file view model", () => {
    const vm = toBrowserViewModel({
      ok: true,
      action: "read_text",
      path: "app/logs/app.log",
      offset: 0,
      max_bytes: 8192,
      truncated: true,
      content: "hello\n",
    });

    expect(vm).toEqual({
      kind: "file",
      title: "文件预览",
      pathLabel: "/app/logs/app.log",
      content: "hello\n",
      meta: undefined,
      navigation: [
        {
          kind: "read-more",
          label: "📄 继续读取",
          path: "app/logs/app.log",
          offset: 8192,
        },
        {
          kind: "show-meta",
          label: "ℹ️ 文件信息",
          path: "app/logs/app.log",
        },
        {
          kind: "go-parent",
          label: "⬅️ 返回目录",
          path: "app/logs",
          page: 1,
        },
      ],
    });
  });

  it("maps stat results into a metadata-oriented file view model", () => {
    const vm = toBrowserViewModel({
      ok: true,
      action: "stat",
      path: "package.json",
      name: "package.json",
      type: "file",
      size: 120,
      mtime: "2026-03-27T00:00:00.000Z",
      readable: true,
      is_text_likely: true,
    });

    expect(vm).toEqual({
      kind: "file",
      title: "文件信息",
      pathLabel: "/package.json",
      content: "",
      meta: [
        "类型：file",
        "可读：是",
        "文本预览：是",
        "大小：120 B",
        "修改时间：2026-03-27T00:00:00.000Z",
      ],
      navigation: [
        {
          kind: "go-root",
          label: "⬅️ 返回目录",
          path: "",
          page: 1,
        },
      ],
    });
  });

  it("maps errors into an error view model with parent recovery", () => {
    const vm = toBrowserViewModel(
      {
        ok: false,
        error: {
          code: "NOT_TEXT",
          message: "file is not readable as text",
        },
      },
      { fallbackPath: "app/logs" },
    );

    expect(vm).toEqual({
      kind: "error",
      title: "该文件不可预览",
      message: "file is not readable as text",
      recovery: [
        {
          kind: "go-parent",
          label: "⬅️ 返回目录",
          path: "app/logs",
          page: 1,
        },
      ],
    });
  });

  it("falls back to root recovery when no parent path is known", () => {
    const vm = toBrowserViewModel({
      ok: false,
      error: {
        code: "ACCESS_DENIED",
        message: "path is not readable",
      },
    });

    expect(vm).toEqual({
      kind: "error",
      title: "路径不可访问",
      message: "path is not readable",
      recovery: [
        {
          kind: "go-root",
          label: "⬅️ 返回根目录",
          path: "",
          page: 1,
        },
      ],
    });
  });
});
