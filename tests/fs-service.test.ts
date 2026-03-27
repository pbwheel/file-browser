import * as fs from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { beforeEach, describe, expect, it } from "vitest";

import { createFileBrowserService } from "../src/fs-service.ts";

function expectOk<T extends { ok: boolean }>(
  result: T,
): asserts result is Extract<T, { ok: true }> {
  expect(result.ok).toBe(true);

  if (!result.ok) {
    throw new Error("expected successful result");
  }
}

function expectError<T extends { ok: boolean }>(
  result: T,
): asserts result is Extract<T, { ok: false }> {
  expect(result.ok).toBe(false);

  if (result.ok) {
    throw new Error("expected error result");
  }
}

describe("file browser service", () => {
  let rootPath: string;

  beforeEach(async () => {
    rootPath = await fs.mkdtemp(path.join(tmpdir(), "file-browser-"));

    await fs.mkdir(path.join(rootPath, "app"));
    await fs.mkdir(path.join(rootPath, "logs"));
    await fs.mkdir(path.join(rootPath, "sealed"));
    await fs.writeFile(path.join(rootPath, "notes.txt"), "hello world\n");
    await fs.writeFile(path.join(rootPath, ".secret"), "hidden");
    await fs.writeFile(
      path.join(rootPath, "blob.bin"),
      Buffer.from([0x00, 0xff, 0x01, 0x02]),
    );
    await fs.writeFile(path.join(rootPath, "locked.txt"), "top secret\n");
    await fs.chmod(path.join(rootPath, "locked.txt"), 0o000);
    await fs.chmod(path.join(rootPath, "sealed"), 0o400);
    await fs.symlink(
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
    expectOk(result);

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

    expectError(binaryResult);
    expect(binaryResult.error.code).toBe("NOT_TEXT");
    expectError(symlinkResult);
    expect(symlinkResult.error.code).toBe("UNSUPPORTED");
  });

  it("maps permission failures to ACCESS_DENIED", async () => {
    const service = createFileBrowserService({
      basePath: rootPath,
      maxEntries: 10,
      maxReadBytes: 8,
      allowHidden: false,
    });

    const result = await service.readText({
      path: "locked.txt",
      offset: 0,
      maxBytes: 8,
    });

    expectError(result);
    expect(result.error.code).toBe("ACCESS_DENIED");
  });

  it("reports readable based on actual access checks", async () => {
    const service = createFileBrowserService({
      basePath: rootPath,
      maxEntries: 10,
      maxReadBytes: 8,
      allowHidden: false,
    });

    const result = await service.stat({ path: "locked.txt" });

    expect(result).toMatchObject({
      ok: true,
      action: "stat",
      path: "locked.txt",
      readable: false,
      is_text_likely: false,
    });
  });

  it("treats directories without execute permission as unreadable", async () => {
    const service = createFileBrowserService({
      basePath: rootPath,
      maxEntries: 10,
      maxReadBytes: 8,
      allowHidden: false,
    });

    const result = await service.stat({ path: "sealed" });

    expect(result).toMatchObject({
      ok: true,
      action: "stat",
      path: "sealed",
      type: "directory",
      readable: false,
      is_text_likely: false,
    });
  });
});
