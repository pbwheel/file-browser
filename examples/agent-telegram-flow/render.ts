import path from "node:path";

import { encodeCallback } from "./callback-protocol.ts";

type BrowserEntryType = "directory" | "file" | "symlink" | "other";

interface BrowserEntry {
  name: string;
  path: string;
  type: BrowserEntryType;
  size: number | null;
  mtime: string;
}

interface ListResult {
  ok: true;
  action: "list";
  path: string;
  name: string;
  parent_path: string | null;
  page: number;
  page_size: number;
  has_prev: boolean;
  has_next: boolean;
  entries: BrowserEntry[];
}

interface ReadTextResult {
  ok: true;
  action: "read_text";
  path: string;
  offset: number;
  max_bytes: number;
  truncated: boolean;
  content: string;
}

interface BrowserErrorResult {
  ok: false;
  error: {
    code: string;
    message: string;
  };
}

interface TelegramButton {
  text: string;
  callback_data: string;
}

export interface TelegramView {
  text: string;
  replyMarkup: {
    inline_keyboard: TelegramButton[][];
  };
}

function displayPath(relativePath: string): string {
  return relativePath === "" ? "/" : `/${relativePath}`;
}

function chunkButtons(buttons: TelegramButton[], size = 2): TelegramButton[][] {
  const rows: TelegramButton[][] = [];

  for (let index = 0; index < buttons.length; index += size) {
    rows.push(buttons.slice(index, index + size));
  }

  return rows;
}

function directoryPathFor(filePath: string): string {
  const dirname = path.posix.dirname(filePath);
  return dirname === "." ? "" : dirname;
}

export function renderDirectoryView(result: ListResult): TelegramView {
  const directoryButtons = result.entries
    .filter((entry) => entry.type === "directory")
    .map((entry) => ({
      text: `📁 ${entry.name}`,
      callback_data: encodeCallback({
        action: "list",
        path: entry.path,
        page: 1,
      }),
    }));

  const fileButtons = result.entries
    .filter((entry) => entry.type !== "directory")
    .map((entry) => ({
      text: `📄 ${entry.name}`,
      callback_data:
        entry.type === "file"
          ? encodeCallback({
              action: "read_text",
              path: entry.path,
              offset: 0,
            })
          : encodeCallback({
              action: "stat",
              path: entry.path,
            }),
    }));

  const navigationButtons: TelegramButton[] = [];

  if (result.parent_path !== null) {
    navigationButtons.push({
      text: "⬅️ 上级",
      callback_data: encodeCallback({
        action: "list",
        path: result.parent_path,
        page: 1,
      }),
    });
  }

  if (result.has_prev) {
    navigationButtons.push({
      text: "⬅️ 上一页",
      callback_data: encodeCallback({
        action: "list",
        path: result.path,
        page: result.page - 1,
      }),
    });
  }

  if (result.has_next) {
    navigationButtons.push({
      text: "➡️ 下一页",
      callback_data: encodeCallback({
        action: "list",
        path: result.path,
        page: result.page + 1,
      }),
    });
  }

  return {
    text: `当前目录：${displayPath(result.path)}\n\n请选择：\n- 📁 目录可继续进入\n- 📄 文本文件可打开预览`,
    replyMarkup: {
      inline_keyboard: [
        ...chunkButtons(directoryButtons),
        ...chunkButtons(fileButtons),
        ...(navigationButtons.length > 0 ? [navigationButtons] : []),
      ],
    },
  };
}

export function renderFileView(result: ReadTextResult): TelegramView {
  const directoryPath = directoryPathFor(result.path);
  const rows: TelegramButton[][] = [];

  if (result.truncated) {
    rows.push([
      {
        text: "📄 继续读取",
        callback_data: encodeCallback({
          action: "read_text",
          path: result.path,
          offset: result.offset + result.max_bytes,
        }),
      },
      {
        text: "ℹ️ 文件信息",
        callback_data: encodeCallback({
          action: "stat",
          path: result.path,
        }),
      },
    ]);
  } else {
    rows.push([
      {
        text: "ℹ️ 文件信息",
        callback_data: encodeCallback({
          action: "stat",
          path: result.path,
        }),
      },
    ]);
  }

  rows.push([
    {
      text: "⬅️ 返回目录",
      callback_data: encodeCallback({
        action: "list",
        path: directoryPath,
        page: 1,
      }),
    },
  ]);

  return {
    text: `文件：${displayPath(result.path)}\n偏移：${result.offset}\n\n${result.content}`,
    replyMarkup: {
      inline_keyboard: rows,
    },
  };
}

function errorMessageFor(code: string): string {
  switch (code) {
    case "NOT_FOUND":
      return "路径不存在";
    case "ACCESS_DENIED":
    case "INVALID_PATH":
      return "路径不可访问";
    case "NOT_TEXT":
      return "该文件不是可预览的文本文件";
    default:
      return "当前操作失败，请稍后重试";
  }
}

export function renderErrorView(
  result: BrowserErrorResult,
  fallbackPath = "",
): TelegramView {
  return {
    text: errorMessageFor(result.error.code),
    replyMarkup: {
      inline_keyboard: [
        [
          {
            text: fallbackPath === "" ? "⬅️ 返回根目录" : "⬅️ 返回目录",
            callback_data: encodeCallback({
              action: "list",
              path: fallbackPath,
              page: 1,
            }),
          },
        ],
      ],
    },
  };
}
