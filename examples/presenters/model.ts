import path from "node:path";

import type {
  BrowserEntryItem,
  BrowserNavAction,
  BrowserUiAction,
  BrowserViewModel,
  FileViewModel,
} from "./types.ts";

interface BrowserErrorResult {
  ok: false;
  error: {
    code: string;
    message: string;
  };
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

interface BrowserViewModelOptions {
  fallbackPath?: string;
}

function displayPath(relativePath: string): string {
  return relativePath === "" ? "/" : `/${relativePath}`;
}

function parentPathFor(filePath: string): string {
  const dirname = path.posix.dirname(filePath);
  return dirname === "." ? "" : dirname;
}

function metadataLines(result: StatResult): string[] {
  const lines = [
    `类型：${result.type}`,
    `可读：${result.readable ? "是" : "否"}`,
    `文本预览：${result.is_text_likely ? "是" : "否"}`,
  ];

  if (result.size !== null) {
    lines.push(`大小：${result.size} B`);
  }

  lines.push(`修改时间：${result.mtime}`);

  return lines;
}

function errorTitleFor(code: string): string {
  switch (code) {
    case "NOT_FOUND":
      return "目标不存在";
    case "ACCESS_DENIED":
    case "INVALID_PATH":
      return "路径不可访问";
    case "NOT_TEXT":
      return "该文件不可预览";
    default:
      return "当前操作失败";
  }
}

function recoveryAction(
  fallbackPath: string | undefined,
  rootLabel = "⬅️ 返回根目录",
): BrowserNavAction {
  if (fallbackPath && fallbackPath !== "") {
    return {
      kind: "go-parent",
      label: "⬅️ 返回目录",
      path: fallbackPath,
      page: 1,
    };
  }

  return {
    kind: "go-root",
    label: rootLabel,
    path: "",
    page: 1,
  };
}

function entryActionFor(entry: ListResult["entries"][number]): BrowserUiAction {
  if (entry.type === "directory") {
    return { kind: "open-directory", path: entry.path, page: 1 };
  }

  if (entry.type === "file") {
    return { kind: "open-file", path: entry.path, offset: 0 };
  }

  return { kind: "show-meta", path: entry.path };
}

function mapListResult(result: ListResult): BrowserViewModel {
  const entries: BrowserEntryItem[] = result.entries.map((entry) => ({
    label: entry.name,
    emphasis: entry.type,
    action: entryActionFor(entry),
  }));
  const navigation: BrowserNavAction[] = [];

  if (result.parent_path !== null) {
    navigation.push({
      kind: "go-parent",
      label: "⬅️ 上级",
      path: result.parent_path,
      page: 1,
    });
  }

  if (result.has_prev) {
    navigation.push({
      kind: "go-prev-page",
      label: "⬅️ 上一页",
      path: result.path,
      page: result.page - 1,
    });
  }

  if (result.has_next) {
    navigation.push({
      kind: "go-next-page",
      label: "➡️ 下一页",
      path: result.path,
      page: result.page + 1,
    });
  }

  return {
    kind: "directory",
    title: "当前目录",
    pathLabel: displayPath(result.path),
    entries,
    navigation,
    hints: ["📁 目录可继续进入", "📄 文本文件可打开预览"],
  };
}

function mapReadTextResult(result: ReadTextResult): FileViewModel {
  const navigation: BrowserNavAction[] = [];

  if (result.truncated) {
    navigation.push({
      kind: "read-more",
      label: "📄 继续读取",
      path: result.path,
      offset: result.offset + result.max_bytes,
    });
  }

  navigation.push({
    kind: "show-meta",
    label: "ℹ️ 文件信息",
    path: result.path,
  });
  navigation.push({
    kind: "go-parent",
    label: "⬅️ 返回目录",
    path: parentPathFor(result.path),
    page: 1,
  });

  return {
    kind: "file",
    title: "文件预览",
    pathLabel: displayPath(result.path),
    content: result.content,
    navigation,
  };
}

function mapStatResult(result: StatResult): FileViewModel {
  return {
    kind: "file",
    title: "文件信息",
    pathLabel: displayPath(result.path),
    content: "",
    meta: metadataLines(result),
    navigation: [recoveryAction(parentPathFor(result.path), "⬅️ 返回目录")],
  };
}

function mapErrorResult(
  result: BrowserErrorResult,
  options: BrowserViewModelOptions,
): BrowserViewModel {
  return {
    kind: "error",
    title: errorTitleFor(result.error.code),
    message: result.error.message,
    recovery: [recoveryAction(options.fallbackPath)],
  };
}

export function toBrowserViewModel(
  result: BrowserResult,
  options: BrowserViewModelOptions = {},
): BrowserViewModel {
  if (!result.ok) {
    return mapErrorResult(result, options);
  }

  switch (result.action) {
    case "list":
      return mapListResult(result);
    case "read_text":
      return mapReadTextResult(result);
    case "stat":
      return mapStatResult(result);
  }
}
