# OpenClaw File Browser Design

**Date:** 2026-03-26

**Status:** Approved

**Goal:** Build a standard OpenClaw tool plugin that provides safe, read-only filesystem browsing under a configured base path, plus an end-to-end example showing how an internal OpenClaw agent can turn Telegram inline button callbacks into repeated `file_browser` tool calls and `sendMessage`/`editMessage` responses.

## Summary

The project will be a publishable OpenClaw native plugin package with one tool, `file_browser`, and an `examples/agent-telegram-flow` directory that demonstrates Telegram-style directory navigation. The plugin stays channel-agnostic and returns structured JSON. The example layer handles callback encoding, callback parsing, text rendering, and Telegram button layout.

This design keeps the tool layer reusable and testable while still proving the complete interaction loop:

1. User sends a browse request such as `浏览 /app`
2. Agent normalizes it into a `file_browser` tool call
3. Agent renders tool output as Telegram text plus inline buttons
4. User clicks a button
5. Telegram sends `callback_data` back to the agent
6. Agent parses the callback and issues the next `file_browser` call
7. Agent updates the message with `editMessage` or falls back to `sendMessage`

## Scope

### In Scope

- A standard OpenClaw tool plugin using `definePluginEntry(...)`
- One tool named `file_browser`
- Three actions: `list`, `stat`, `read_text`
- Read-only browsing under a configured `basePath`
- Path safety and escape prevention
- Directory pagination
- Text file preview by byte range
- Example code for internal OpenClaw agent/skill use with Telegram callback handling
- Example callback protocol and Telegram button rendering helpers
- Tests for path safety, filesystem behavior, callback parsing, and rendering

### Out of Scope

- File writes, deletes, renames, or moves
- Binary or image previews
- File download/upload flows
- Search
- Server-side browsing sessions or persistent history
- Full Telegram channel plugin implementation
- Per-user ACL or advanced authorization rules

## Recommended Architecture

### Approach

Use a pure tool plugin plus example integration code.

This is the recommended option because it preserves a clean boundary:

- The plugin is responsible only for safe, structured filesystem access
- The example is responsible for Telegram-specific callback and rendering logic
- The plugin remains reusable across other channels or agents

### Alternatives Considered

#### 1. Plugin only, with protocol documented but no end-to-end example

Pros:

- Smallest implementation
- Lowest maintenance burden

Cons:

- Does not prove the Telegram callback flow
- Leaves too much integration ambiguity

#### 2. Plugin plus Telegram-aware helper module inside the plugin package

Pros:

- More reusable UI helpers
- Less work for downstream agent code

Cons:

- Pulls Telegram concepts into the tool package
- Weakens separation between tool and channel concerns

#### 3. Telegram-integrated template package

Pros:

- Fastest initial adoption

Cons:

- No longer a clean standard OpenClaw tool plugin
- Harder to publish, test, and reuse

## Repository Layout

```text
file-browser/
  package.json
  openclaw.plugin.json
  tsconfig.json
  index.ts
  src/
    types.ts
    tool.ts
    fs-service.ts
    path-guard.ts
    text-detect.ts
  examples/
    agent-telegram-flow/
      README.md
      callback-protocol.ts
      render.ts
      handlers.ts
      sample-prompts.md
  docs/
    plans/
      2026-03-26-openclaw-file-browser-design.md
```

### Responsibility Split

- `index.ts`
  - Declares the OpenClaw plugin entry with `definePluginEntry(...)`
  - Calls registration logic
- `src/tool.ts`
  - Registers the `file_browser` tool
  - Maps input parameters to service calls
  - Maps service results to OpenClaw tool output
- `src/fs-service.ts`
  - Implements `list`, `stat`, and `read_text`
  - Uses guarded paths only
- `src/path-guard.ts`
  - Resolves and validates relative paths against `basePath`
  - Rejects escape attempts and disallowed path shapes
- `src/text-detect.ts`
  - Determines whether a file is likely text
- `src/types.ts`
  - Shared request and result shapes
- `examples/agent-telegram-flow/callback-protocol.ts`
  - Encodes and decodes Telegram callback payloads
- `examples/agent-telegram-flow/render.ts`
  - Renders tool results into Telegram text and inline button matrices
- `examples/agent-telegram-flow/handlers.ts`
  - Shows the agent flow for natural language and callback-driven navigation

## Plugin Packaging

The package follows the standard OpenClaw tool plugin path documented at [Building Plugins](https://docs.openclaw.ai/plugins/building-plugins).

### `package.json`

The package declares:

- `"type": "module"`
- `"openclaw": { "extensions": ["./index.ts"] }`

### `openclaw.plugin.json`

The manifest defines:

- `id`
- `name`
- `description`
- `configSchema`

Recommended config schema:

```json
{
  "type": "object",
  "additionalProperties": false,
  "properties": {
    "basePath": {
      "type": "string",
      "description": "Base directory allowed for browsing"
    },
    "maxEntries": {
      "type": "integer",
      "default": 50
    },
    "maxReadBytes": {
      "type": "integer",
      "default": 8192
    },
    "allowHidden": {
      "type": "boolean",
      "default": false
    }
  },
  "required": ["basePath"]
}
```

## Tool Contract

### Tool Name

```text
file_browser
```

### Request Shape

```json
{
  "action": "list | stat | read_text",
  "path": "string",
  "page": 1,
  "page_size": 12,
  "show_hidden": false,
  "max_bytes": 8192,
  "offset": 0
}
```

### Request Rules

- `path` is always relative to `basePath`
- The root directory is represented as `""`
- Paths use POSIX-style separators in the protocol
- `page` and `page_size` apply only to `list`
- `offset` and `max_bytes` apply only to `read_text`
- `show_hidden` may not override plugin-level hidden file restrictions if hidden files are globally disabled

## Tool Results

### `list`

```json
{
  "ok": true,
  "action": "list",
  "path": "app",
  "name": "app",
  "parent_path": "",
  "page": 1,
  "page_size": 12,
  "has_prev": false,
  "has_next": true,
  "entries": [
    {
      "name": "src",
      "path": "app/src",
      "type": "directory",
      "size": null,
      "mtime": "2026-03-26T09:12:33.000Z"
    },
    {
      "name": "package.json",
      "path": "app/package.json",
      "type": "file",
      "size": 812,
      "mtime": "2026-03-25T21:11:02.000Z"
    }
  ]
}
```

Behavior:

- Requires the target to be a directory
- Sorts directories first, then files, both by name
- Filters hidden items by default
- Paginates after filtering and sorting

### `stat`

```json
{
  "ok": true,
  "action": "stat",
  "path": "app/package.json",
  "name": "package.json",
  "type": "file",
  "size": 812,
  "mtime": "2026-03-25T21:11:02.000Z",
  "readable": true,
  "is_text_likely": true
}
```

Behavior:

- Works for files and directories
- Returns enough metadata for the agent to decide how to render next actions

### `read_text`

```json
{
  "ok": true,
  "action": "read_text",
  "path": "app/package.json",
  "offset": 0,
  "max_bytes": 8192,
  "truncated": false,
  "content": "{\n  \"name\": \"demo\"\n}\n"
}
```

Behavior:

- Requires a regular file
- Rejects non-text files
- Reads from `offset` up to `max_bytes`
- Sets `truncated` when more content remains

### Error Shape

```json
{
  "ok": false,
  "error": {
    "code": "NOT_FOUND | ACCESS_DENIED | NOT_DIRECTORY | NOT_FILE | NOT_TEXT | TOO_LARGE | INVALID_PATH | UNSUPPORTED",
    "message": "human readable message"
  }
}
```

Recommended error usage:

- `NOT_FOUND`
  - Path does not exist
- `ACCESS_DENIED`
  - Path resolves outside `basePath` or violates access policy
- `NOT_DIRECTORY`
  - `list` called on a non-directory
- `NOT_FILE`
  - `read_text` called on a directory or unsupported file-like object
- `NOT_TEXT`
  - File is not safe to preview as text
- `TOO_LARGE`
  - File or requested chunk exceeds configured limits
- `INVALID_PATH`
  - Malformed relative path or forbidden path shape
- `UNSUPPORTED`
  - Operation not supported for the target

## Filesystem Safety Model

The plugin is explicitly read-only and constrained by `basePath`.

### Required Protections

- Reject absolute paths
- Reject parent traversal (`..`) at the protocol layer
- Normalize the relative path before resolution
- Resolve against `basePath`
- Verify the resolved path still remains under `basePath`
- Do not follow symbolic links in the first version
- Enforce result limits for directory listing and text reads
- Hide dotfiles by default unless enabled

### Path Resolution Strategy

1. Receive the protocol path, such as `app/logs`
2. Normalize as a relative POSIX path
3. Convert to a filesystem path beneath `basePath`
4. Resolve to an absolute target
5. Verify the target is still inside the resolved absolute `basePath`
6. Reject otherwise

This logic belongs in `src/path-guard.ts` so the rest of the plugin can operate on trusted paths.

## Text Detection

The first version uses a conservative heuristic:

- Sample the first few kilobytes
- If the sample contains obvious binary control bytes, treat it as non-text
- Attempt UTF-8 decoding
- If decoding fails, reject as non-text

This is sufficient for logs, configs, and source files without adding MIME detection complexity.

## Telegram Callback Protocol

The callback payload is stateless and versioned.

### Format

```text
fb|v1|a=list|p=app/logs|pg=2
fb|v1|a=stat|p=app/package.json
fb|v1|a=read_text|p=app/package.json|o=8192
```

### Field Definitions

- `fb`
  - Fixed namespace prefix for file browser
- `v1`
  - Protocol version
- `a`
  - Action: `list`, `stat`, or `read_text`
- `p`
  - Relative POSIX path beneath `basePath`
- `pg`
  - Page number for directory browsing
- `o`
  - Byte offset for text preview continuation

### Callback Rules

- Callback actions should match tool actions exactly
- Root path is encoded as an empty `p=`
- The agent must reject malformed callbacks and render a recoverable error view
- No server-side session state is required

## Agent Example Flow

The example assumes an internal OpenClaw agent or skill environment where Telegram channel callbacks are surfaced back to the agent as text.

### Supported Inputs

- Natural language browse request such as `浏览 /app`
- Callback text containing `callback_data: fb|v1|a=list|p=app/logs|pg=2`

### Unified Intent Shape

The example should normalize both entry paths into a single internal intent:

```ts
type BrowserIntent =
  | { action: "list"; path: string; page: number }
  | { action: "stat"; path: string }
  | { action: "read_text"; path: string; offset: number };
```

This avoids maintaining separate execution logic for typed commands and button callbacks.

### Message Dispatch Strategy

- On first user browse request:
  - Use `sendMessage`
- On callback-driven navigation:
  - Prefer `editMessage`
- If `editMessage` fails:
  - Fall back to `sendMessage`

This produces a compact Telegram browsing experience while remaining resilient.

## Telegram Rendering Rules

### Directory View

Suggested message template:

```text
当前目录：/app/logs

请选择：
- 📁 目录可继续进入
- 📄 文本文件可打开预览
```

Suggested button policy:

- Two item buttons per row
- Directories before files
- Navigation row at the bottom
- Render `上级` only when not at root
- Render `上一页` and `下一页` only when relevant

Example button matrix:

```json
[
  [
    { "text": "📁 nginx", "callback_data": "fb|v1|a=list|p=app/logs/nginx|pg=1" },
    { "text": "📁 archive", "callback_data": "fb|v1|a=list|p=app/logs/archive|pg=1" }
  ],
  [
    { "text": "📄 app.log", "callback_data": "fb|v1|a=read_text|p=app/logs/app.log|o=0" },
    { "text": "📄 error.log", "callback_data": "fb|v1|a=read_text|p=app/logs/error.log|o=0" }
  ],
  [
    { "text": "⬅️ 上级", "callback_data": "fb|v1|a=list|p=app|pg=1" },
    { "text": "➡️ 下一页", "callback_data": "fb|v1|a=list|p=app/logs|pg=2" }
  ]
]
```

### File View

Suggested text includes:

- File path
- Read range
- Text chunk

Suggested buttons:

```json
[
  [
    { "text": "📄 继续读取", "callback_data": "fb|v1|a=read_text|p=app/logs/app.log|o=8192" },
    { "text": "ℹ️ 文件信息", "callback_data": "fb|v1|a=stat|p=app/logs/app.log" }
  ],
  [
    { "text": "⬅️ 返回目录", "callback_data": "fb|v1|a=list|p=app/logs|pg=1" }
  ]
]
```

### Error View

The example should translate internal tool errors into concise user-facing text:

- `NOT_FOUND` -> `路径不存在`
- `ACCESS_DENIED` or `INVALID_PATH` -> `路径不可访问`
- `NOT_TEXT` -> `该文件不是可预览的文本文件`
- Other failures -> `当前操作失败，请稍后重试`

Error views should include a recovery button when possible, such as:

- `返回上级`
- `返回根目录`
- `查看信息`

## Testing Strategy

### Unit Tests

- `src/path-guard.ts`
  - Valid root path
  - Nested relative path
  - Absolute path rejection
  - Parent traversal rejection
  - Symlink policy behavior
- `src/text-detect.ts`
  - UTF-8 text accepted
  - Binary sample rejected
- `examples/agent-telegram-flow/callback-protocol.ts`
  - Valid callback encoding
  - Valid callback decoding
  - Malformed callback rejection
- `examples/agent-telegram-flow/render.ts`
  - Directory button grouping
  - File action buttons
  - Navigation button visibility

### Integration Tests

Use temporary directories and files to verify:

- Root listing
- Nested listing
- Directory-first sorting
- Hidden file filtering
- `stat` on file and directory
- `read_text` chunking
- Binary rejection
- Invalid path rejection

### Documentation Examples

The example README should show:

- Expected user browse command
- Expected callback string
- Example tool request
- Example rendered message
- Example button matrix

## Implementation Constraints

- Keep the plugin small and dependency-light
- Prefer standard Node filesystem APIs and TypeBox for tool parameters
- Avoid channel coupling in `src/`
- Keep the example code explicit rather than overly abstract
- Favor deterministic tests built on temporary fixtures

## Risks and Mitigations

### Risk: Telegram callback payload drift

Mitigation:

- Keep the protocol versioned
- Provide central encode/decode helpers in the example
- Use matching action names between callbacks and the tool contract

### Risk: Path traversal or symlink escape

Mitigation:

- Centralize all path validation in `path-guard.ts`
- Keep symlinks disabled in the first version
- Add explicit tests for escape attempts

### Risk: Rendering logic becomes tool-specific business logic

Mitigation:

- Keep Telegram rendering in `examples/`
- Return generic structured JSON from the plugin

## Acceptance Criteria

The design is complete when implementation can satisfy all of the following:

- The package can be recognized as a standard OpenClaw tool plugin
- The plugin exposes one tool, `file_browser`
- `list`, `stat`, and `read_text` work within a configured `basePath`
- Escape attempts and disallowed paths are rejected safely
- The example can parse Telegram callback strings and generate the next tool call
- The example can render directory, file, and error views with inline buttons
- Tests cover safety, protocol, rendering, and core filesystem behavior

## Notes From Validation

The design was reviewed interactively and approved with these decisions:

- Deliverable is a publishable plugin package plus `examples/`
- The example targets an internal OpenClaw agent/skill flow
- The plugin remains channel-agnostic
- The callback format is stateless and versioned
- The first version is intentionally read-only and minimal
