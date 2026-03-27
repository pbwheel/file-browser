## Project Overview

This is an OpenClaw plugin package that provides safe, read-only filesystem browsing under a configured base path. It exposes a `file_browser` tool with three actions: `list`, `stat`, and `read_text`. The package also includes a pure presenter layer under `examples/presenters/` plus an `examples/agent-telegram-flow` directory showing how Telegram-style directory navigation is wired through callback parsing, view-model mapping, and Telegram payload rendering.

## Commands

```bash
# Run all tests
pnpm test

# Run a single test file
pnpm vitest run tests/path-guard.test.ts

# Type check
npx tsc --noEmit
```

## Architecture

### Plugin Structure

- `index.ts` - Plugin entry point using `definePluginEntry()` from OpenClaw SDK
- `src/tool.ts` - Registers the `file_browser` tool, reads plugin config from `api.pluginConfig`, and maps parameters to service calls
- `src/fs-service.ts` - Core filesystem operations: `list`, `stat`, `readText`
- `src/path-guard.ts` - Path resolution and security validation (rejects `..`, absolute paths, and escape attempts)
- `src/text-detect.ts` - Binary vs text file detection using byte sampling
- `src/types.ts` - Shared `BrowserAction` and `BrowserIntent` types

### Presenter Layer

The `examples/presenters/` directory contains the channel-agnostic presentation boundary:
- `types.ts` - Shared `BrowserViewModel`, entry items, and UI action types
- `model.ts` - Maps raw `file_browser` results into `BrowserViewModel`
- `telegram.ts` - Renders a `BrowserViewModel` into Telegram message payloads
- `text.ts` - Renders a `BrowserViewModel` into plain-text fallback output

Keep this layer pure:
- Input is raw tool result or `BrowserViewModel`
- Output is display-ready data or channel payload
- Do not move callback parsing, channel capability detection, or session routing into presenters

### Configuration

Plugin config is defined in `openclaw.plugin.json` with schema:
- `basePath` (required): Base directory allowed for browsing
- `maxEntries` (default 50): Max directory entries per page
- `maxReadBytes` (default 8192): Max bytes for text preview
- `allowHidden` (default false): Whether to show hidden files

### Security Model

The plugin is explicitly read-only:
- Rejects absolute paths and parent traversal (`..`)
- Normalizes paths before resolution
- Verifies resolved path remains under `basePath`
- Does not follow symbolic links
- Enforces result limits for directory listing and text reads

### Telegram Example Layer

The `examples/agent-telegram-flow/` directory contains Telegram-specific orchestration code:
- `callback-protocol.ts` - Stateless, versioned callback encoding/decoding (format: `fb|v1|a=action|p=path|...`)
- `render.ts` - Compatibility wrapper that routes Telegram rendering through the presenter layer
- `handlers.ts` - Normalizes browse commands and callbacks into unified intents, dispatches `sendMessage` or `editMessage`, and injects Telegram action encoding into the presenter

Current flow:
1. Parse browse command or callback input
2. Call `file_browser`
3. Map result with `toBrowserViewModel(...)`
4. Render Telegram payload with `renderTelegramBrowser(...)`
5. Encode Telegram callback values outside the presenter

## Testing Approach

Tests use Vitest with Node environment and temporary directories created via `fs.mkdtemp()`. Test files mirror source structure in `tests/` directory. Tests cover path safety, filesystem behavior, callback parsing, presenter view-model mapping, Telegram rendering, text fallback rendering, and handler integration.
