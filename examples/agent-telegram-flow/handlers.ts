import path from "node:path";

import type { BrowserIntent } from "../../src/types.ts";
import { decodeCallback, encodeCallback } from "./callback-protocol.ts";
import {
  renderErrorView,
  type TelegramView,
} from "./render.ts";
import { toBrowserViewModel } from "../presenters/model.ts";
import { renderTelegramBrowser } from "../presenters/telegram.ts";
import type { BrowserNavAction, BrowserUiAction } from "../presenters/types.ts";

interface BrowserErrorResult {
  ok: false;
  error: {
    code: string;
    message: string;
  };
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
  entries: Array<{
    name: string;
    path: string;
    type: "directory" | "file" | "symlink" | "other";
    size: number | null;
    mtime: string;
  }>;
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

interface StatResult {
  ok: true;
  action: "stat";
  path: string;
  name: string;
  type: "directory" | "file" | "symlink" | "other";
  size: number | null;
  mtime: string;
  readable: boolean;
  is_text_likely: boolean;
}

type BrowserResult = ListResult | ReadTextResult | StatResult | BrowserErrorResult;

type ToolRequest =
  | {
      action: "list";
      path: string;
      page: number;
      page_size: number;
      show_hidden: boolean;
    }
  | {
      action: "stat";
      path: string;
    }
  | {
      action: "read_text";
      path: string;
      offset: number;
      max_bytes: number;
    };

export interface HandlerDeps {
  callFileBrowser: (request: ToolRequest) => Promise<BrowserResult>;
  canEditMessage?: boolean;
}

export interface TelegramAction extends TelegramView {
  method: "sendMessage" | "editMessage";
}

function normalizeInputPath(inputPath: string): string {
  const trimmed = inputPath.trim();

  if (trimmed === "" || trimmed === "/") {
    return "";
  }

  return trimmed.replace(/^\/+/, "").replace(/\/+$/, "");
}

function parseBrowseCommand(input: string): BrowserIntent {
  const match = input.match(/^浏览(?:\s+(.*))?$/);

  if (!match) {
    throw new Error(`Unsupported browse command: ${input}`);
  }

  return {
    action: "list",
    path: normalizeInputPath(match[1] ?? ""),
    page: 1,
  };
}

function parseCallbackInput(input: string): BrowserIntent {
  const prefix = "callback_data:";

  if (!input.startsWith(prefix)) {
    throw new Error(`Unsupported callback input: ${input}`);
  }

  return decodeCallback(input.slice(prefix.length).trim());
}

function toToolRequest(intent: BrowserIntent): ToolRequest {
  switch (intent.action) {
    case "list":
      return {
        action: "list",
        path: intent.path,
        page: intent.page,
        page_size: 12,
        show_hidden: false,
      };
    case "stat":
      return {
        action: "stat",
        path: intent.path,
      };
    case "read_text":
      return {
        action: "read_text",
        path: intent.path,
        offset: intent.offset,
        max_bytes: 8192,
      };
  }
}

function fallbackPathForIntent(intent: BrowserIntent): string {
  const dirname = path.posix.dirname(intent.path);
  return dirname === "." ? "" : dirname;
}

function renderStatView(result: StatResult): TelegramView {
  const parentDirectory = path.posix.dirname(result.path);
  return renderTelegramBrowser(
    toBrowserViewModel(result, {
      fallbackPath: parentDirectory === "." ? "" : normalizeInputPath(parentDirectory),
    }),
    encodeTelegramAction,
  );
}

function renderResult(result: BrowserResult, fallbackPath: string): TelegramView {
  if (!result.ok) {
    return renderErrorView(result, fallbackPath);
  }

  if (result.action === "stat") {
    return renderStatView(result);
  }

  return renderTelegramBrowser(
    toBrowserViewModel(result, { fallbackPath }),
    encodeTelegramAction,
  );
}

async function handleIntent(
  intent: BrowserIntent,
  deps: HandlerDeps,
  method: "sendMessage" | "editMessage",
): Promise<TelegramAction> {
  const result = await deps.callFileBrowser(toToolRequest(intent));
  const view = renderResult(result, fallbackPathForIntent(intent));

  return {
    method,
    ...view,
  };
}

export async function handleBrowseCommand(
  input: string,
  deps: HandlerDeps,
): Promise<TelegramAction> {
  const intent = parseBrowseCommand(input);
  return handleIntent(intent, deps, "sendMessage");
}

export async function handleTelegramCallback(
  input: string,
  deps: HandlerDeps,
): Promise<TelegramAction> {
  const method = deps.canEditMessage === false ? "sendMessage" : "editMessage";

  try {
    const intent = parseCallbackInput(input);
    return handleIntent(intent, deps, method);
  } catch {
    const view = renderErrorView(
      {
        ok: false,
        error: {
          code: "INVALID_PATH",
          message: "malformed callback input",
        },
      },
      "",
    );

    return {
      method,
      ...view,
    };
  }
}
