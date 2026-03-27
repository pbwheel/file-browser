import { describe, expect, it, vi } from "vitest";

import {
  handleBrowseCommand,
  handleTelegramCallback,
} from "../examples/agent-telegram-flow/handlers.ts";

describe("handleBrowseCommand", () => {
  it("turns a browse command into a sendMessage directory response", async () => {
    const callFileBrowser = vi.fn().mockResolvedValue({
      ok: true,
      action: "list",
      path: "app",
      name: "app",
      parent_path: "",
      page: 1,
      page_size: 12,
      has_prev: false,
      has_next: false,
      entries: [],
    });

    const response = await handleBrowseCommand("浏览 /app", { callFileBrowser });

    expect(callFileBrowser).toHaveBeenCalledWith({
      action: "list",
      path: "app",
      page: 1,
      page_size: 12,
      show_hidden: false,
    });
    expect(response.method).toBe("sendMessage");
    expect(response.text).toContain("当前目录：/app");
  });
});

describe("handleTelegramCallback", () => {
  it("uses editMessage for callback-driven directory navigation", async () => {
    const callFileBrowser = vi.fn().mockResolvedValue({
      ok: true,
      action: "list",
      path: "app/logs",
      name: "logs",
      parent_path: "app",
      page: 2,
      page_size: 12,
      has_prev: true,
      has_next: false,
      entries: [],
    });

    const response = await handleTelegramCallback(
      "callback_data: fb|v1|a=list|p=app/logs|pg=2",
      {
        callFileBrowser,
        canEditMessage: true,
      },
    );

    expect(callFileBrowser).toHaveBeenCalledWith({
      action: "list",
      path: "app/logs",
      page: 2,
      page_size: 12,
      show_hidden: false,
    });
    expect(response.method).toBe("editMessage");
  });

  it("returns to protocol root from a root-level stat view", async () => {
    const callFileBrowser = vi.fn().mockResolvedValue({
      ok: true,
      action: "stat",
      path: "package.json",
      name: "package.json",
      type: "file",
      size: 120,
      mtime: "2026-03-27T00:00:00.000Z",
      readable: true,
      is_text_likely: true,
    });

    const response = await handleTelegramCallback(
      "callback_data: fb|v1|a=stat|p=package.json",
      {
        callFileBrowser,
        canEditMessage: true,
      },
    );

    expect(response.text).toContain("文本预览：是");
    expect(response.replyMarkup.inline_keyboard[0][0].callback_data).toBe(
      "fb|v1|a=list|p=|pg=1",
    );
  });

  it("falls back to sendMessage when editMessage is unavailable", async () => {
    const callFileBrowser = vi.fn().mockResolvedValue({
      ok: false,
      error: {
        code: "NOT_FOUND",
        message: "path does not exist",
      },
    });

    const response = await handleTelegramCallback(
      "callback_data: fb|v1|a=read_text|p=app/logs/app.log|o=0",
      {
        callFileBrowser,
        canEditMessage: false,
      },
    );

    expect(callFileBrowser).toHaveBeenCalledWith({
      action: "read_text",
      path: "app/logs/app.log",
      offset: 0,
      max_bytes: 8192,
    });
    expect(response.method).toBe("sendMessage");
    expect(response.text).toContain("目标不存在");
  });

  it("returns a recoverable error view for malformed callback input", async () => {
    const callFileBrowser = vi.fn();

    const response = await handleTelegramCallback("callback_data: fb|v1|oops", {
      callFileBrowser,
      canEditMessage: true,
    });

    expect(callFileBrowser).not.toHaveBeenCalled();
    expect(response.method).toBe("editMessage");
    expect(response.text).toContain("路径不可访问");
    expect(response.replyMarkup.inline_keyboard[0][0].callback_data).toBe(
      "fb|v1|a=list|p=|pg=1",
    );
  });

  it("falls back to the parent directory when a nested list callback fails", async () => {
    const callFileBrowser = vi.fn().mockResolvedValue({
      ok: false,
      error: {
        code: "NOT_FOUND",
        message: "path does not exist",
      },
    });

    const response = await handleTelegramCallback(
      "callback_data: fb|v1|a=list|p=app/missing|pg=1",
      {
        callFileBrowser,
        canEditMessage: true,
      },
    );

    expect(response.replyMarkup.inline_keyboard[0][0].callback_data).toBe(
      "fb|v1|a=list|p=app|pg=1",
    );
  });

  it("does not mask downstream tool failures as malformed callback input", async () => {
    const callFileBrowser = vi.fn().mockRejectedValue(new Error("tool exploded"));

    await expect(
      handleTelegramCallback("callback_data: fb|v1|a=list|p=app|pg=1", {
        callFileBrowser,
        canEditMessage: true,
      }),
    ).rejects.toThrow("tool exploded");
  });
});
