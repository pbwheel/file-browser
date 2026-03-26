import { constants } from "node:fs";
import { access, lstat, open, readdir } from "node:fs/promises";
import path from "node:path";

import { resolveBrowserPath } from "./path-guard.ts";
import { isTextLikely } from "./text-detect.ts";

type BrowserErrorCode =
  | "ACCESS_DENIED"
  | "INVALID_PATH"
  | "NOT_DIRECTORY"
  | "NOT_FOUND"
  | "NOT_TEXT"
  | "UNSUPPORTED";

interface BrowserErrorResult {
  ok: false;
  error: {
    code: BrowserErrorCode;
    message: string;
  };
}

interface FileBrowserConfig {
  basePath: string;
  maxEntries: number;
  maxReadBytes: number;
  allowHidden: boolean;
}

interface ListInput {
  path: string;
  page: number;
  pageSize: number;
  showHidden: boolean;
}

interface StatInput {
  path: string;
}

interface ReadTextInput {
  path: string;
  offset: number;
  maxBytes: number;
}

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

interface StatResult {
  ok: true;
  action: "stat";
  path: string;
  name: string;
  type: BrowserEntryType;
  size: number | null;
  mtime: string;
  readable: boolean;
  is_text_likely: boolean;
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

function errorResult(code: BrowserErrorCode, message: string): BrowserErrorResult {
  return {
    ok: false,
    error: { code, message },
  };
}

function fromThrownError(error: unknown): BrowserErrorResult {
  if (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error.code === "EACCES" || error.code === "EPERM")
  ) {
    return errorResult("ACCESS_DENIED", "path is not readable");
  }

  if (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "ENOENT"
  ) {
    return errorResult("NOT_FOUND", "path does not exist");
  }

  if (error instanceof Error) {
    const separatorIndex = error.message.indexOf(": ");

    if (separatorIndex > 0) {
      const code = error.message.slice(0, separatorIndex) as BrowserErrorCode;
      const message = error.message.slice(separatorIndex + 2);

      if (code === "ACCESS_DENIED" || code === "INVALID_PATH") {
        return errorResult(code, message);
      }
    }
  }

  return errorResult("NOT_FOUND", "path does not exist");
}

function entryTypeFromStats(stats: Awaited<ReturnType<typeof lstat>>): BrowserEntryType {
  if (stats.isDirectory()) {
    return "directory";
  }

  if (stats.isFile()) {
    return "file";
  }

  if (stats.isSymbolicLink()) {
    return "symlink";
  }

  return "other";
}

function shouldShowEntry(name: string, allowHidden: boolean): boolean {
  return allowHidden || !name.startsWith(".");
}

function parentPathFor(relativePath: string): string | null {
  if (relativePath === "") {
    return null;
  }

  const dirname = path.posix.dirname(relativePath);
  return dirname === "." ? "" : dirname;
}

async function statTextLikelihood(absolutePath: string): Promise<boolean> {
  const handle = await open(absolutePath, "r");

  try {
    const buffer = Buffer.alloc(512);
    const { bytesRead } = await handle.read(buffer, 0, buffer.length, 0);
    return isTextLikely(buffer.subarray(0, bytesRead));
  } finally {
    await handle.close();
  }
}

async function canReadPath(
  absolutePath: string,
  type: "directory" | "file",
): Promise<boolean> {
  try {
    const mode =
      type === "directory" ? constants.R_OK | constants.X_OK : constants.R_OK;

    await access(absolutePath, mode);
    return true;
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      (error.code === "EACCES" || error.code === "EPERM")
    ) {
      return false;
    }

    throw error;
  }
}

export function createFileBrowserService(config: FileBrowserConfig) {
  return {
    async list(input: ListInput): Promise<ListResult | BrowserErrorResult> {
      try {
        const resolved = resolveBrowserPath(config.basePath, input.path);
        const targetStats = await lstat(resolved.absolutePath);

        if (!targetStats.isDirectory()) {
          return errorResult("NOT_DIRECTORY", "path is not a directory");
        }

        const showHidden = config.allowHidden && input.showHidden;
        const pageSize = Math.min(input.pageSize, config.maxEntries);
        const dirEntries = await readdir(resolved.absolutePath, { withFileTypes: true });
        const entries = await Promise.all(
          dirEntries
            .filter((entry) => shouldShowEntry(entry.name, showHidden))
            .map(async (entry) => {
              const entryPath = path.join(resolved.absolutePath, entry.name);
              const entryStats = await lstat(entryPath);
              const entryType = entryTypeFromStats(entryStats);
              const relativeEntryPath = resolved.relativePath
                ? path.posix.join(resolved.relativePath, entry.name)
                : entry.name;

              return {
                name: entry.name,
                path: relativeEntryPath,
                type: entryType,
                size: entryType === "file" ? entryStats.size : null,
                mtime: entryStats.mtime.toISOString(),
              } satisfies BrowserEntry;
            }),
        );

        entries.sort((left, right) => {
          const rank = (entry: BrowserEntry) => {
            switch (entry.type) {
              case "directory":
                return 0;
              case "file":
                return 1;
              case "symlink":
                return 2;
              default:
                return 3;
            }
          };

          return rank(left) - rank(right) || left.name.localeCompare(right.name);
        });

        const startIndex = (input.page - 1) * pageSize;
        const pageEntries = entries.slice(startIndex, startIndex + pageSize);

        return {
          ok: true,
          action: "list",
          path: resolved.relativePath,
          name: resolved.relativePath === "" ? "" : path.posix.basename(resolved.relativePath),
          parent_path: parentPathFor(resolved.relativePath),
          page: input.page,
          page_size: pageSize,
          has_prev: input.page > 1,
          has_next: startIndex + pageSize < entries.length,
          entries: pageEntries,
        };
      } catch (error) {
        return fromThrownError(error);
      }
    },

    async stat(input: StatInput): Promise<StatResult | BrowserErrorResult> {
      try {
        const resolved = resolveBrowserPath(config.basePath, input.path);
        const stats = await lstat(resolved.absolutePath);
        const type = entryTypeFromStats(stats);
        const readable =
          type === "file" || type === "directory"
            ? await canReadPath(resolved.absolutePath, type)
            : false;
        const isText =
          type === "file" && readable ? await statTextLikelihood(resolved.absolutePath) : false;

        return {
          ok: true,
          action: "stat",
          path: resolved.relativePath,
          name: path.posix.basename(resolved.relativePath),
          type,
          size: type === "file" ? stats.size : null,
          mtime: stats.mtime.toISOString(),
          readable,
          is_text_likely: isText,
        };
      } catch (error) {
        return fromThrownError(error);
      }
    },

    async readText(input: ReadTextInput): Promise<ReadTextResult | BrowserErrorResult> {
      try {
        const resolved = resolveBrowserPath(config.basePath, input.path);
        const stats = await lstat(resolved.absolutePath);

        if (!stats.isFile()) {
          return errorResult("UNSUPPORTED", "only regular files can be read");
        }

        const maxBytes = Math.min(input.maxBytes, config.maxReadBytes);
        const handle = await open(resolved.absolutePath, "r");

        try {
          const buffer = Buffer.alloc(maxBytes);
          const { bytesRead } = await handle.read(buffer, 0, maxBytes, input.offset);
          const chunk = buffer.subarray(0, bytesRead);

          if (!isTextLikely(chunk)) {
            return errorResult("NOT_TEXT", "file is not readable as text");
          }

          return {
            ok: true,
            action: "read_text",
            path: resolved.relativePath,
            offset: input.offset,
            max_bytes: maxBytes,
            truncated: input.offset + bytesRead < stats.size,
            content: chunk.toString("utf8"),
          };
        } finally {
          await handle.close();
        }
      } catch (error) {
        return fromThrownError(error);
      }
    },
  };
}
