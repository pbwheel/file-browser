import { describe, expect, it } from "vitest";

import {
  decodeCallback,
  encodeCallback,
} from "../examples/agent-telegram-flow/callback-protocol.ts";

describe("callback protocol", () => {
  it("encodes and decodes a list callback", () => {
    const callback = encodeCallback({
      action: "list",
      path: "app/logs",
      page: 2,
    });

    expect(callback).toBe("fb|v1|a=list|p=app/logs|pg=2");
    expect(decodeCallback(callback)).toEqual({
      action: "list",
      path: "app/logs",
      page: 2,
    });
  });

  it("encodes and decodes a read_text callback", () => {
    const callback = encodeCallback({
      action: "read_text",
      path: "app/package.json",
      offset: 8192,
    });

    expect(callback).toBe("fb|v1|a=read_text|p=app/package.json|o=8192");
    expect(decodeCallback(callback)).toEqual({
      action: "read_text",
      path: "app/package.json",
      offset: 8192,
    });
  });

  it("round-trips a path containing a pipe", () => {
    const callback = encodeCallback({
      action: "stat",
      path: "app/a|b.log",
    });

    expect(callback).toBe("fb|v1|a=stat|p=app/a%7Cb.log");
    expect(decodeCallback(callback)).toEqual({
      action: "stat",
      path: "app/a|b.log",
    });
  });

  it("rejects malformed callbacks", () => {
    expect(() => decodeCallback("fb|v1|a=delete|p=app")).toThrow(
      "Unsupported callback action: delete",
    );
  });
});
