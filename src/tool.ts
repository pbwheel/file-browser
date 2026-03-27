import type { AnyAgentTool, OpenClawPluginApi } from "openclaw/plugin-sdk/plugin-entry";

import { createFileBrowserService } from "./fs-service.ts";

interface FileBrowserPluginConfig {
  basePath: string;
  maxEntries: number;
  maxReadBytes: number;
  allowHidden: boolean;
}

interface FileBrowserToolParams {
  action: "list" | "stat" | "read_text";
  path: string;
  page?: number;
  page_size?: number;
  show_hidden?: boolean;
  max_bytes?: number;
  offset?: number;
}

type ToolApi = Pick<OpenClawPluginApi, "pluginConfig" | "registerTool">;

interface RegisteredTool {
    name: string;
    label: string;
    description: string;
    parameters: {
      type: "object";
      additionalProperties: false;
      required: string[];
      properties: Record<string, unknown>;
    };
    execute: AnyAgentTool["execute"];
}

function resolvePluginConfig(
  pluginConfig: ToolApi["pluginConfig"],
): FileBrowserPluginConfig {
  const raw = pluginConfig ?? {};

  if (typeof raw.basePath !== "string") {
    throw new Error("file-browser plugin requires a string basePath");
  }

  return {
    basePath: raw.basePath,
    maxEntries:
      typeof raw.maxEntries === "number" ? raw.maxEntries : 50,
    maxReadBytes:
      typeof raw.maxReadBytes === "number" ? raw.maxReadBytes : 8192,
    allowHidden:
      typeof raw.allowHidden === "boolean" ? raw.allowHidden : false,
  };
}

function asToolResult(
  json: unknown,
): Awaited<ReturnType<AnyAgentTool["execute"]>> {
  return {
    content: [
      {
        type: "text" as const,
        text: JSON.stringify(json, null, 2),
      },
    ],
    details: json,
  };
}

export function registerFileBrowserTool(api: ToolApi): void {
  const config = resolvePluginConfig(api.pluginConfig);
  const service = createFileBrowserService(config);

  const tool: RegisteredTool = {
    name: "file_browser",
    label: "File Browser",
    description: "Browse files under a configured base path",
    parameters: {
      type: "object",
      additionalProperties: false,
      required: ["action", "path"],
      properties: {
        action: {
          type: "string",
          enum: ["list", "stat", "read_text"],
        },
        path: {
          type: "string",
        },
        page: {
          type: "integer",
          minimum: 1,
        },
        page_size: {
          type: "integer",
          minimum: 1,
        },
        show_hidden: {
          type: "boolean",
        },
        max_bytes: {
          type: "integer",
          minimum: 1,
        },
        offset: {
          type: "integer",
          minimum: 0,
        },
      },
    },
    async execute(_toolCallId, params) {
      switch (params.action) {
        case "list":
          return asToolResult(
            await service.list({
              path: params.path,
              page: params.page ?? 1,
              pageSize: params.page_size ?? 12,
              showHidden: params.show_hidden ?? false,
            }),
          );
        case "stat":
          return asToolResult(
            await service.stat({
              path: params.path,
            }),
          );
        case "read_text":
          return asToolResult(
            await service.readText({
              path: params.path,
              offset: params.offset ?? 0,
              maxBytes: params.max_bytes ?? config.maxReadBytes,
            }),
          );
      }

      throw new Error(`Unsupported action: ${String(params.action)}`);
    },
  };

  api.registerTool(tool);
}
