# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

This is an OpenClaw plugin package that provides safe, read-only filesystem browsing under a configured base path. It exposes a `file_browser` tool with three actions: `list`, `stat`, and `read_text`. The package includes an `examples/agent-telegram-flow` directory demonstrating Telegram-style directory navigation via inline button callbacks.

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
- `src/tool.ts` - Registers the `file_browser` tool and maps parameters to service calls
- `src/fs-service.ts` - Core filesystem operations: `list`, `stat`, `readText`
- `src/path-guard.ts` - Path resolution and security validation (rejects `..`, absolute paths, and escape attempts)
- `src/text-detect.ts` - Binary vs text file detection using byte sampling
- `src/types.ts` - Shared `BrowserAction` and `BrowserIntent` types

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

The `examples/agent-telegram-flow/` directory contains channel-specific code:
- `callback-protocol.ts` - Stateless, versioned callback encoding/decoding (format: `fb|v1|a=action|p=path|...`)
- `render.ts` - Renders tool results into Telegram text and inline keyboard matrices
- `handlers.ts` - Normalizes browse commands and callbacks into unified intents, dispatches `sendMessage` or `editMessage`

## Testing Approach

Tests use Vitest with Node environment and temporary directories created via `fs.mkdtemp()`. Test files mirror source structure in `tests/` directory. Tests cover path safety, filesystem behavior, callback parsing, and rendering.
