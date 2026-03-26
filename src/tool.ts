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

interface ToolApi {
  config: FileBrowserPluginConfig;
  registerTool(tool: {
    name: string;
    description: string;
    parameters: {
      type: "object";
      additionalProperties: false;
      required: string[];
      properties: Record<string, unknown>;
    };
    execute(toolCallId: string, params: FileBrowserToolParams): Promise<unknown>;
  }): void;
}

function asToolResult(json: unknown) {
  return {
    content: [
      {
        type: "json" as const,
        json,
      },
    ],
  };
}

export function registerFileBrowserTool(api: ToolApi): void {
  const service = createFileBrowserService(api.config);

  api.registerTool({
    name: "file_browser",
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
              maxBytes: params.max_bytes ?? api.config.maxReadBytes,
            }),
          );
      }
    },
  });
}
