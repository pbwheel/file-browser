import { describe, expect, it, vi } from "vitest";

import { renderTelegramBrowser } from "../examples/presenters/telegram.ts";

describe("renderTelegramBrowser", () => {
  it("renders directory entries in two-column rows and places navigation at the bottom", () => {
    const encodeAction = vi.fn((action) => JSON.stringify(action));
    const payload = renderTelegramBrowser(
      {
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
          {
            label: "logs",
            emphasis: "directory",
            action: { kind: "open-directory", path: "app/logs", page: 1 },
          },
        ],
        navigation: [
          { kind: "go-parent", label: "⬅️ 上级", path: "", page: 1 },
          { kind: "go-next-page", label: "➡️ 下一页", path: "app", page: 2 },
        ],
        hints: ["📁 目录可继续进入", "📄 文本文件可打开预览"],
      },
      encodeAction,
    );

    expect(payload.text).toContain("当前目录：/app");
    expect(payload.text).toContain("📁 目录可继续进入");
    expect(payload.replyMarkup.inline_keyboard).toEqual([
      [
        {
          text: "📁 src",
          callback_data: "{\"kind\":\"open-directory\",\"path\":\"app/src\",\"page\":1}",
        },
        {
          text: "📄 README.md",
          callback_data: "{\"kind\":\"open-file\",\"path\":\"app/README.md\",\"offset\":0}",
        },
      ],
      [
        {
          text: "📁 logs",
          callback_data: "{\"kind\":\"open-directory\",\"path\":\"app/logs\",\"page\":1}",
        },
      ],
      [
        {
          text: "⬅️ 上级",
          callback_data: "{\"kind\":\"go-parent\",\"label\":\"⬅️ 上级\",\"path\":\"\",\"page\":1}",
        },
        {
          text: "➡️ 下一页",
          callback_data: "{\"kind\":\"go-next-page\",\"label\":\"➡️ 下一页\",\"path\":\"app\",\"page\":2}",
        },
      ],
    ]);
    expect(encodeAction).toHaveBeenCalledTimes(5);
  });

  it("renders file views with follow-up actions", () => {
    const payload = renderTelegramBrowser(
      {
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
            kind: "show-meta",
            label: "ℹ️ 文件信息",
            path: "app/logs/app.log",
          },
        ],
      },
      (action) => JSON.stringify(action),
    );

    expect(payload.text).toContain("文件预览：/app/logs/app.log");
    expect(payload.text).toContain("hello");
    expect(payload.replyMarkup.inline_keyboard[0]).toEqual([
      {
        text: "📄 继续读取",
        callback_data:
          "{\"kind\":\"read-more\",\"label\":\"📄 继续读取\",\"path\":\"app/logs/app.log\",\"offset\":8192}",
      },
      {
        text: "ℹ️ 文件信息",
        callback_data:
          "{\"kind\":\"show-meta\",\"label\":\"ℹ️ 文件信息\",\"path\":\"app/logs/app.log\"}",
      },
    ]);
  });

  it("renders error views with a compact recovery row", () => {
    const payload = renderTelegramBrowser(
      {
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
      },
      (action) => JSON.stringify(action),
    );

    expect(payload.text).toContain("路径不可访问");
    expect(payload.text).toContain("path is not readable");
    expect(payload.replyMarkup.inline_keyboard).toEqual([
      [
        {
          text: "⬅️ 返回根目录",
          callback_data: "{\"kind\":\"go-root\",\"label\":\"⬅️ 返回根目录\",\"path\":\"\",\"page\":1}",
        },
      ],
    ]);
  });
});
