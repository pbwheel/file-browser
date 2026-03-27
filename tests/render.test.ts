import { describe, expect, it } from "vitest";

import {
  renderDirectoryView,
  renderErrorView,
  renderFileView,
} from "../examples/agent-telegram-flow/render.ts";

describe("renderDirectoryView", () => {
  it("renders directory, file, and navigation buttons", () => {
    const view = renderDirectoryView({
      ok: true,
      action: "list",
      path: "app/logs",
      name: "logs",
      parent_path: "app",
      page: 1,
      page_size: 12,
      has_prev: false,
      has_next: true,
      entries: [
        {
          name: "archive",
          path: "app/logs/archive",
          type: "directory",
          size: null,
          mtime: "2026-03-26T00:00:00.000Z",
        },
        {
          name: "app.log",
          path: "app/logs/app.log",
          type: "file",
          size: 120,
          mtime: "2026-03-26T00:00:00.000Z",
        },
      ],
    });

    expect(view.text).toContain("当前目录：/app/logs");
    expect(view.replyMarkup.inline_keyboard[0][0]).toEqual({
      text: "📁 archive",
      callback_data: "fb|v1|a=list|p=app/logs/archive|pg=1",
    });
    expect(view.replyMarkup.inline_keyboard[0][1]).toEqual({
      text: "📄 app.log",
      callback_data: "fb|v1|a=read_text|p=app/logs/app.log|o=0",
    });
    expect(view.replyMarkup.inline_keyboard[1]).toEqual([
      {
        text: "⬅️ 上级",
        callback_data: "fb|v1|a=list|p=app|pg=1",
      },
      {
        text: "➡️ 下一页",
        callback_data: "fb|v1|a=list|p=app/logs|pg=2",
      },
    ]);
  });
});

describe("renderFileView", () => {
  it("renders file content and follow-up actions", () => {
    const view = renderFileView({
      ok: true,
      action: "read_text",
      path: "app/logs/app.log",
      offset: 0,
      max_bytes: 8192,
      truncated: true,
      content: "hello\n",
    });

    expect(view.text).toContain("文件预览：/app/logs/app.log");
    expect(view.text).toContain("hello");
    expect(view.replyMarkup.inline_keyboard[0]).toEqual([
      {
        text: "📄 继续读取",
        callback_data: "fb|v1|a=read_text|p=app/logs/app.log|o=8192",
      },
      {
        text: "ℹ️ 文件信息",
        callback_data: "fb|v1|a=stat|p=app/logs/app.log",
      },
      {
        text: "⬅️ 返回目录",
        callback_data: "fb|v1|a=list|p=app/logs|pg=1",
      },
    ]);
  });
});

describe("renderErrorView", () => {
  it("renders a recoverable error action", () => {
    const view = renderErrorView(
      {
        ok: false,
        error: {
          code: "NOT_TEXT",
          message: "file is not readable as text",
        },
      },
      "app/logs",
    );

    expect(view.text).toContain("该文件不可预览");
    expect(view.text).toContain("file is not readable as text");
    expect(view.replyMarkup.inline_keyboard[0][0]).toEqual({
      text: "⬅️ 返回目录",
      callback_data: "fb|v1|a=list|p=app/logs|pg=1",
    });
  });
});
