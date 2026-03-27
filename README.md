# File Browser

Read-only OpenClaw plugin for browsing files under a configured base path.

It exposes one tool, `file_browser`, with three actions:

- `list`
- `stat`
- `read_text`

The repository also includes:

- a pure presenter layer in `examples/presenters/`
- a Telegram integration example in `examples/agent-telegram-flow/`

## Features

- Safe path resolution under a configured `basePath`
- Read-only filesystem access
- Directory pagination
- Text preview with byte limits
- Hidden-file filtering
- Telegram payload rendering via a shared `BrowserViewModel`
- Plain-text fallback rendering

## Install

```bash
pnpm install
```

This package is an OpenClaw plugin entry:

```json
{
  "openclaw": {
    "extensions": ["./index.ts"]
  }
}
```

## Configuration

Plugin config is defined in [openclaw.plugin.json](/Users/chan/github/file-browser/openclaw.plugin.json).

Supported fields:

- `basePath` required, base directory allowed for browsing
- `maxEntries` optional, defaults to `50`
- `maxReadBytes` optional, defaults to `8192`
- `allowHidden` optional, defaults to `false`

Example:

```json
{
  "basePath": "/srv/workspace",
  "maxEntries": 50,
  "maxReadBytes": 8192,
  "allowHidden": false
}
```

At runtime the plugin reads this configuration from `api.pluginConfig`.

## Tool Contract

Tool name:

```text
file_browser
```

Request shape:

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

Notes:

- `path` is always relative to `basePath`
- root is represented as `""`
- `page` and `page_size` apply to `list`
- `offset` and `max_bytes` apply to `read_text`

Example requests:

```json
{ "action": "list", "path": "", "page": 1, "page_size": 12 }
```

```json
{ "action": "stat", "path": "src/tool.ts" }
```

```json
{ "action": "read_text", "path": "README.md", "offset": 0, "max_bytes": 4096 }
```

## Repository Layout

```text
file-browser/
  index.ts
  openclaw.plugin.json
  src/
    tool.ts
    fs-service.ts
    path-guard.ts
    text-detect.ts
    types.ts
  examples/
    presenters/
      types.ts
      model.ts
      telegram.ts
      text.ts
    agent-telegram-flow/
      callback-protocol.ts
      render.ts
      handlers.ts
  tests/
```

## Architecture

### Tool Layer

- [index.ts](/Users/chan/github/file-browser/index.ts) registers the plugin entry
- [src/tool.ts](/Users/chan/github/file-browser/src/tool.ts) registers `file_browser`
- [src/fs-service.ts](/Users/chan/github/file-browser/src/fs-service.ts) implements filesystem operations
- [src/path-guard.ts](/Users/chan/github/file-browser/src/path-guard.ts) enforces path safety

### Presenter Layer

The presenter layer is intentionally pure.

- [types.ts](/Users/chan/github/file-browser/examples/presenters/types.ts) defines `BrowserViewModel`
- [model.ts](/Users/chan/github/file-browser/examples/presenters/model.ts) maps raw tool results into that view model
- [telegram.ts](/Users/chan/github/file-browser/examples/presenters/telegram.ts) renders Telegram payloads
- [text.ts](/Users/chan/github/file-browser/examples/presenters/text.ts) renders plain-text fallback output

This layer does not own:

- callback parsing
- channel capability detection
- message transport
- session state

### Telegram Example Flow

The Telegram example keeps callback handling outside the presenter:

1. Parse browse command or callback input
2. Call `file_browser`
3. Map the result with `toBrowserViewModel(...)`
4. Render a Telegram payload with `renderTelegramBrowser(...)`
5. Encode Telegram callback values outside the presenter

See:

- [callback-protocol.ts](/Users/chan/github/file-browser/examples/agent-telegram-flow/callback-protocol.ts)
- [handlers.ts](/Users/chan/github/file-browser/examples/agent-telegram-flow/handlers.ts)
- [render.ts](/Users/chan/github/file-browser/examples/agent-telegram-flow/render.ts)

## Security Model

The plugin is explicitly read-only:

- rejects absolute paths
- rejects parent traversal such as `..`
- normalizes protocol paths before resolution
- verifies the resolved path remains under `basePath`
- does not follow symlinks as browseable file targets
- caps directory listing size and text preview size

## Development

Run tests:

```bash
pnpm test
```

Run one test file:

```bash
pnpm vitest run tests/path-guard.test.ts
```

Run type checking:

```bash
npx tsc --noEmit
```

## Test Coverage

The test suite covers:

- path safety
- filesystem behavior
- callback parsing
- presenter view-model mapping
- Telegram rendering
- text fallback rendering
- handler integration
