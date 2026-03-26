import {
  mkdtemp,
  mkdir,
  symlink,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { beforeEach, describe, expect, it } from "vitest";

import { createFileBrowserService } from "../src/fs-service.ts";

describe("file browser service", () => {
  let rootPath: string;

  beforeEach(async () => {
    rootPath = await mkdtemp(path.join(tmpdir(), "file-browser-"));

    await mkdir(path.join(rootPath, "app"));
    await mkdir(path.join(rootPath, "logs"));
    await writeFile(path.join(rootPath, "notes.txt"), "hello world\n");
    await writeFile(path.join(rootPath, ".secret"), "hidden");
    await writeFile(
      path.join(rootPath, "blob.bin"),
      Buffer.from([0x00, 0xff, 0x01, 0x02]),
    );
    await symlink(
      path.join(rootPath, "notes.txt"),
      path.join(rootPath, "notes-link.txt"),
    );
  });

  it("lists directories before files, filters hidden items, and enforces maxEntries", async () => {
    const service = createFileBrowserService({
      basePath: rootPath,
      maxEntries: 2,
      maxReadBytes: 8,
      allowHidden: false,
    });

    const result = await service.list({
      path: "",
      page: 1,
      pageSize: 12,
      showHidden: false,
    });

    expect(result).toMatchObject({
      ok: true,
      action: "list",
      path: "",
      has_prev: false,
      has_next: true,
    });
    expect(result.entries.map((entry) => [entry.name, entry.type])).toEqual([
      ["app", "directory"],
      ["logs", "directory"],
    ]);
  });

  it("returns file metadata without following symlinks", async () => {
    const service = createFileBrowserService({
      basePath: rootPath,
      maxEntries: 10,
      maxReadBytes: 8,
      allowHidden: false,
    });

    const result = await service.stat({ path: "notes-link.txt" });

    expect(result).toMatchObject({
      ok: true,
      action: "stat",
      path: "notes-link.txt",
      type: "symlink",
      readable: false,
      is_text_likely: false,
    });
  });

  it("reads a bounded text chunk and reports truncation", async () => {
    const service = createFileBrowserService({
      basePath: rootPath,
      maxEntries: 10,
      maxReadBytes: 8,
      allowHidden: false,
    });

    const result = await service.readText({
      path: "notes.txt",
      offset: 0,
      maxBytes: 64,
    });

    expect(result).toMatchObject({
      ok: true,
      action: "read_text",
      path: "notes.txt",
      offset: 0,
      max_bytes: 8,
      truncated: true,
      content: "hello wo",
    });
  });

  it("rejects non-text files and symlinks for readText", async () => {
    const service = createFileBrowserService({
      basePath: rootPath,
      maxEntries: 10,
      maxReadBytes: 8,
      allowHidden: false,
    });

    const binaryResult = await service.readText({
      path: "blob.bin",
      offset: 0,
      maxBytes: 8,
    });
    const symlinkResult = await service.readText({
      path: "notes-link.txt",
      offset: 0,
      maxBytes: 8,
    });

    expect(binaryResult.ok).toBe(false);
    expect(binaryResult.error.code).toBe("NOT_TEXT");
    expect(symlinkResult.ok).toBe(false);
    expect(symlinkResult.error.code).toBe("UNSUPPORTED");
  });
});
