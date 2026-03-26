import type { BrowserAction, BrowserIntent } from "../../src/types.ts";

const PREFIX = "fb";
const VERSION = "v1";

function encodePath(path: string): string {
  return encodeURIComponent(path).replace(/%2F/gi, "/");
}

function decodePath(path: string): string {
  try {
    return decodeURIComponent(path);
  } catch {
    throw new Error(`Malformed callback path: ${path}`);
  }
}

function assertAction(value: string): asserts value is BrowserAction {
  if (value !== "list" && value !== "stat" && value !== "read_text") {
    throw new Error(`Unsupported callback action: ${value}`);
  }
}

function decodePart(part: string): [string, string] {
  const separatorIndex = part.indexOf("=");

  if (separatorIndex <= 0) {
    throw new Error(`Malformed callback part: ${part}`);
  }

  return [part.slice(0, separatorIndex), part.slice(separatorIndex + 1)];
}

export function encodeCallback(intent: BrowserIntent): string {
  switch (intent.action) {
    case "list":
      return `${PREFIX}|${VERSION}|a=list|p=${encodePath(intent.path)}|pg=${intent.page}`;
    case "stat":
      return `${PREFIX}|${VERSION}|a=stat|p=${encodePath(intent.path)}`;
    case "read_text":
      return `${PREFIX}|${VERSION}|a=read_text|p=${encodePath(intent.path)}|o=${intent.offset}`;
  }
}

export function decodeCallback(value: string): BrowserIntent {
  const parts = value.split("|");

  if (parts.length < 4 || parts[0] !== PREFIX || parts[1] !== VERSION) {
    throw new Error(`Malformed callback: ${value}`);
  }

  const fields = new Map(parts.slice(2).map(decodePart));
  const action = fields.get("a");
  const rawPath = fields.get("p");

  if (!action) {
    throw new Error("Malformed callback: missing action");
  }

  assertAction(action);

  if (rawPath === undefined) {
    throw new Error("Malformed callback: missing path");
  }

  const path = decodePath(rawPath);

  switch (action) {
    case "list": {
      const page = Number(fields.get("pg"));

      if (!Number.isInteger(page) || page < 1) {
        throw new Error("Malformed callback: invalid page");
      }

      return { action, path, page };
    }
    case "stat":
      return { action, path };
    case "read_text": {
      const offset = Number(fields.get("o"));

      if (!Number.isInteger(offset) || offset < 0) {
        throw new Error("Malformed callback: invalid offset");
      }

      return { action, path, offset };
    }
  }
}
