import { encodeCallback } from "./callback-protocol.ts";
import { toBrowserViewModel } from "../presenters/model.ts";
import {
  renderTelegramBrowser,
  type TelegramMessagePayload,
} from "../presenters/telegram.ts";
import type { BrowserNavAction, BrowserUiAction } from "../presenters/types.ts";

interface BrowserEntry {
  name: string;
  path: string;
  type: "directory" | "file" | "symlink" | "other";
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

export interface TelegramView extends TelegramMessagePayload {
}

function encodeTelegramAction(action: BrowserUiAction | BrowserNavAction): string {
  switch (action.kind) {
    case "open-directory":
      return encodeCallback({
        action: "list",
        path: action.path,
        page: action.page,
      });
    case "open-file":
      return encodeCallback({
        action: "read_text",
        path: action.path,
        offset: action.offset,
      });
    case "show-meta":
      return encodeCallback({
        action: "stat",
        path: action.path,
      });
    case "go-parent":
    case "go-root":
    case "go-prev-page":
    case "go-next-page":
      return encodeCallback({
        action: "list",
        path: action.path,
        page: action.page,
      });
    case "read-more":
      return encodeCallback({
        action: "read_text",
        path: action.path,
        offset: action.offset,
      });
  }
}

export function renderDirectoryView(result: ListResult): TelegramView {
  return renderTelegramBrowser(toBrowserViewModel(result), encodeTelegramAction);
}

export function renderFileView(result: ReadTextResult): TelegramView {
  return renderTelegramBrowser(toBrowserViewModel(result), encodeTelegramAction);
}

export function renderErrorView(
  result: BrowserErrorResult,
  fallbackPath = "",
): TelegramView {
  return renderTelegramBrowser(
    toBrowserViewModel(result, { fallbackPath }),
    encodeTelegramAction,
  );
}
