import path from "node:path";

export interface ResolvedBrowserPath {
  relativePath: string;
  absolutePath: string;
  displayPath: string;
}

function pathError(code: "ACCESS_DENIED" | "INVALID_PATH", detail: string): Error {
  return new Error(`${code}: ${detail}`);
}

function normalizeProtocolPath(inputPath: string): string {
  const protocolPath = inputPath.replace(/\\/g, "/");

  if (protocolPath === "") {
    return "";
  }

  if (path.posix.isAbsolute(protocolPath)) {
    throw pathError("INVALID_PATH", "absolute paths are not allowed");
  }

  const rawSegments = protocolPath.split("/");

  if (rawSegments.includes("..")) {
    throw pathError("INVALID_PATH", "parent traversal is not allowed");
  }

  const normalized = path.posix.normalize(protocolPath);

  if (normalized === ".." || normalized.startsWith("../")) {
    throw pathError("INVALID_PATH", "parent traversal is not allowed");
  }

  return normalized === "." ? "" : normalized;
}

export function resolveBrowserPath(
  basePath: string,
  inputPath: string,
): ResolvedBrowserPath {
  const absoluteBasePath = path.resolve(basePath);
  const relativePath = normalizeProtocolPath(inputPath);
  const absolutePath = path.resolve(absoluteBasePath, relativePath);
  const baseRelativePath = path.relative(absoluteBasePath, absolutePath);

  if (
    baseRelativePath === ".." ||
    baseRelativePath.startsWith(`..${path.sep}`) ||
    path.isAbsolute(baseRelativePath)
  ) {
    throw pathError("ACCESS_DENIED", "resolved path escapes base path");
  }

  return {
    relativePath,
    absolutePath,
    displayPath: relativePath === "" ? "/" : `/${relativePath}`,
  };
}
