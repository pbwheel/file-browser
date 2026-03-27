# OpenClaw File Browser Presenter Design

**Date:** 2026-03-27

**Status:** Approved

**Goal:** Add a pure presenter layer that maps `file_browser` tool results into channel-specific message payloads without moving routing, callback parsing, or capability detection into the presenter.

## Summary

The presenter layer should sit between raw `file_browser` results and channel payload generation:

- Keep the existing `file_browser` tool contract unchanged
- Introduce a small channel-agnostic `BrowserViewModel`
- Map tool results into that `BrowserViewModel` once
- Let each channel presenter render payloads from the `BrowserViewModel`

This keeps display logic out of the tool result handlers while avoiding a larger stateful browsing redesign.

## Scope

### In Scope

- A pure presenter layer for `file_browser` results
- One intermediate `BrowserViewModel`
- Telegram presenter
- Text fallback presenter
- Tests for view-model mapping and presenter rendering

### Out of Scope

- Tool contract changes
- Session state or continuation tokens
- Channel capability detection
- Callback parsing or command parsing
- Message method selection such as `sendMessage` vs `editMessage`
- Discord and Mattermost presenters in v1

## Design Principles

- Keep the presenter pure: input is a view model, output is a payload
- Centralize business display decisions in one mapper
- Do not leak Telegram or text protocol details into the shared model
- Preserve the current stateless callback approach outside the presenter layer
- Optimize for Telegram and text fallback first

## Recommended Architecture

### Flow

```text
file_browser result
  -> toBrowserViewModel(...)
  -> BrowserViewModel
  -> renderTelegramBrowser(...) or renderTextBrowser(...)
  -> channel-specific message payload
```

### Responsibility Split

- Tool layer:
  - returns raw `file_browser` results
- View-model mapper:
  - converts tool results into display-ready state
  - decides titles, hints, recovery actions, and visible navigation
- Channel presenter:
  - converts the shared model into a channel payload
  - does not inspect raw tool results
- Routing layer outside presenter:
  - chooses channel
  - encodes actions into callback data
  - parses inbound callbacks or fallback text commands

## View Model

The presenter layer uses one small intermediate model:

```ts
type BrowserViewModel =
  | DirectoryViewModel
  | FileViewModel
  | ErrorViewModel;
```

### Directory View

```ts
interface DirectoryViewModel {
  kind: "directory";
  title: string;
  pathLabel: string;
  entries: BrowserEntryItem[];
  navigation: BrowserNavAction[];
  hints: string[];
}
```

### File View

```ts
interface FileViewModel {
  kind: "file";
  title: string;
  pathLabel: string;
  content: string;
  navigation: BrowserNavAction[];
  meta?: string[];
}
```

### Error View

```ts
interface ErrorViewModel {
  kind: "error";
  title: string;
  message: string;
  recovery: BrowserNavAction[];
}
```

### Entry and Action Types

```ts
interface BrowserEntryItem {
  label: string;
  emphasis: "directory" | "file" | "symlink" | "other";
  action: BrowserUiAction;
  secondaryAction?: BrowserUiAction;
}

type BrowserUiAction =
  | { kind: "open-directory"; path: string; page: number }
  | { kind: "open-file"; path: string; offset: number }
  | { kind: "show-meta"; path: string };

type BrowserNavAction =
  | { kind: "go-parent"; label: string; path: string; page: number }
  | { kind: "go-root"; label: string; path: string; page: number }
  | { kind: "go-prev-page"; label: string; path: string; page: number }
  | { kind: "go-next-page"; label: string; path: string; page: number }
  | { kind: "read-more"; label: string; path: string; offset: number }
  | { kind: "show-meta"; label: string; path: string };
```

The shared model intentionally does not contain:

- Telegram `callback_data`
- Text command protocol strings
- `inline_keyboard`
- message transport details

## Mapping Rules

All result-to-display decisions happen in `toBrowserViewModel(...)`.

### `list` Result

Map successful `list` results to `DirectoryViewModel`.

Rules:

- `title` should identify the current directory
- `pathLabel` should use the user-facing display path
- each entry becomes a `BrowserEntryItem`
- directory entries use `open-directory`
- regular files use `open-file`
- non-readable or non-previewable items may use `show-meta`
- pagination and parent navigation become `navigation`
- `hints` explain entry affordances

### `read_text` Result

Map successful `read_text` results to `FileViewModel`.

Rules:

- show the current file path in `pathLabel`
- put preview text in `content`
- add `read-more` when `truncated` is true
- add `show-meta`
- add parent or root recovery navigation

### `stat` Result

Map successful `stat` results to `FileViewModel`.

Rules:

- render metadata as `meta`
- keep the page shape aligned with file preview
- do not introduce a separate stat page type in v1

### Error Result

Map all failures to `ErrorViewModel`.

Recommended title mapping:

- `NOT_FOUND` -> `目标不存在`
- `ACCESS_DENIED` or `INVALID_PATH` -> `路径不可访问`
- `NOT_TEXT` -> `该文件不可预览`
- fallback -> `当前操作失败`

Recovery policy:

- if a fallback directory is known, expose `go-parent`
- otherwise expose `go-root`

## Telegram Presenter

Suggested API:

```ts
function renderTelegramBrowser(
  vm: BrowserViewModel,
  encodeAction: (action: BrowserUiAction | BrowserNavAction) => string,
): TelegramMessagePayload
```

The Telegram presenter should:

- receive only `BrowserViewModel`
- receive action encoding as an injected dependency
- return text plus `replyMarkup.inline_keyboard`
- never inspect raw tool results

### Directory Rendering

- render `title` and `pathLabel` at the top
- render directory and file entries as two-column buttons
- use different visual labels for directories and files
- render only the primary entry action in v1
- place navigation actions on bottom rows

### File Rendering

- render path and content in message text
- place `read-more`, `show-meta`, and parent/root actions at the bottom

### Error Rendering

- render title and message
- render a compact recovery row

## Text Presenter

Suggested API:

```ts
function renderTextBrowser(vm: BrowserViewModel): { text: string }
```

The text presenter should:

- receive only `BrowserViewModel`
- return plain text only
- avoid embedding parsing rules into the presenter

### Directory Rendering

- show title and path
- render entries as a numbered list
- render a final hint block describing available commands

### File Rendering

- show path and content
- include a small command hint block for next actions

### Error Rendering

- show error title and message
- show a recovery hint

The text presenter may describe commands such as `open 3`, `next`, `back`, or `root`, but command interpretation remains outside the presenter layer.

## Module Layout

```text
examples/presenters/
  types.ts
  model.ts
  telegram.ts
  text.ts
  labels.ts
tests/
  presenter-model.test.ts
  presenter-telegram.test.ts
  presenter-text.test.ts
```

### Module Responsibilities

- `examples/presenters/types.ts`
  - shared presenter-layer types
- `examples/presenters/model.ts`
  - `toBrowserViewModel(...)`
  - error-title mapping
  - recovery-action selection
- `examples/presenters/telegram.ts`
  - Telegram payload rendering
- `examples/presenters/text.ts`
  - plain-text rendering
- `examples/presenters/labels.ts`
  - optional shared labels and icon decisions

## Testing Strategy

### View Model Tests

- `list` maps to `DirectoryViewModel`
- `read_text` maps to `FileViewModel`
- `stat` maps to metadata-oriented `FileViewModel`
- errors map to `ErrorViewModel`
- pagination and recovery actions are emitted correctly

### Telegram Presenter Tests

- directory entries render as button rows
- file pages render preview navigation
- errors render recovery actions
- every button uses the injected `encodeAction`

### Text Presenter Tests

- directories render numbered entries
- file previews render content and hints
- errors render readable recovery guidance

## Acceptance Criteria

The presenter design is complete when all of the following are true:

- The existing `file_browser` tool contract remains unchanged
- Raw tool results are translated into one shared `BrowserViewModel`
- Telegram and text payload generation no longer duplicate display decisions
- No channel-specific protocol fields appear in the shared view model
- Presenter modules remain pure and independently testable
- Callback parsing and channel capability detection remain outside the presenter layer

## Recommendation

Build v1 as:

- `BrowserViewModel` mapper
- Telegram presenter with injected action encoding
- Text presenter for fallback output
- focused tests for mapping and rendering

Do not add state tokens, route selection, or callback parsing into this layer. The presenter should stay a narrow formatting boundary.
