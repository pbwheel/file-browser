import { describe, expect, it } from "vitest";

import { renderTextBrowser } from "../examples/presenters/text.ts";

describe("renderTextBrowser", () => {
  it("renders directory entries as a numbered list with hints", () => {
    const payload = renderTextBrowser({
      kind: "directory",
      title: "当前目录",
      pathLabel: "/app",
      entries: [
        {
          label: "src",
          emphasis: "directory",
          action: { kind: "open-directory", path: "app/src", page: 1 },
        },
        {
          label: "README.md",
          emphasis: "file",
          action: { kind: "open-file", path: "app/README.md", offset: 0 },
        },
      ],
      navigation: [
        {
          kind: "go-next-page",
          label: "➡️ 下一页",
          path: "app",
          page: 2,
        },
      ],
      hints: ["open 1", "next"],
    });

    expect(payload.text).toContain("当前目录：/app");
    expect(payload.text).toContain("1. [DIR] src");
    expect(payload.text).toContain("2. [FILE] README.md");
    expect(payload.text).toContain("提示：open 1");
    expect(payload.text).toContain("导航：➡️ 下一页");
  });

  it("derives fallback commands from navigation and entry position", () => {
    const payload = renderTextBrowser({
      kind: "directory",
      title: "当前目录",
      pathLabel: "/app",
      entries: [
        {
          label: "src",
          emphasis: "directory",
          action: { kind: "open-directory", path: "app/src", page: 1 },
        },
        {
          label: "README.md",
          emphasis: "file",
          action: { kind: "open-file", path: "app/README.md", offset: 0 },
        },
      ],
      navigation: [
        {
          kind: "go-parent",
          label: "⬅️ 返回目录",
          path: "",
          page: 1,
        },
        {
          kind: "go-next-page",
          label: "➡️ 下一页",
          path: "app",
          page: 2,
        },
      ],
      hints: [],
    });

    expect(payload.text).toContain("命令：open 1, open 2, back, next");
  });

  it("renders file previews with command hints", () => {
    const payload = renderTextBrowser({
      kind: "file",
      title: "文件预览",
      pathLabel: "/app/logs/app.log",
      content: "hello\n",
      navigation: [
        {
          kind: "read-more",
          label: "📄 继续读取",
          path: "app/logs/app.log",
          offset: 8192,
        },
        {
          kind: "go-parent",
          label: "⬅️ 返回目录",
          path: "app/logs",
          page: 1,
        },
      ],
      meta: ["类型：file"],
    });

    expect(payload.text).toContain("文件预览：/app/logs/app.log");
    expect(payload.text).toContain("hello");
    expect(payload.text).toContain("类型：file");
    expect(payload.text).toContain("可用操作：📄 继续读取，⬅️ 返回目录");
    expect(payload.text).toContain("命令：more, back");
  });

  it("renders errors with recovery guidance", () => {
    const payload = renderTextBrowser({
      kind: "error",
      title: "目标不存在",
      message: "path does not exist",
      recovery: [
        {
          kind: "go-root",
          label: "⬅️ 返回根目录",
          path: "",
          page: 1,
        },
      ],
    });

    expect(payload.text).toContain("错误：目标不存在");
    expect(payload.text).toContain("path does not exist");
    expect(payload.text).toContain("恢复：⬅️ 返回根目录");
    expect(payload.text).toContain("命令：root");
  });
});
