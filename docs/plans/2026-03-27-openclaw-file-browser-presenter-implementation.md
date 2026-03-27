# OpenClaw File Browser Presenter Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Add a pure presenter layer that maps existing `file_browser` tool results into a shared `BrowserViewModel`, then renders Telegram and text fallback payloads from that model.

**Architecture:** Keep the current `file_browser` tool contract and Telegram callback flow unchanged. Add a small presenter package under `examples/presenters/` with one result-to-view-model mapper plus two pure renderers, and update the Telegram example handler flow to consume the new presenter entry points.

**Tech Stack:** Node.js 22+, TypeScript (ESM), Vitest, existing `file_browser` types and Telegram example helpers

---

### Task 1: Add presenter-layer shared types

**Files:**
- Create: `examples/presenters/types.ts`
- Test: `tests/presenter-model.test.ts`

**Step 1: Write the failing test**

Add a type-focused smoke test in `tests/presenter-model.test.ts` that imports the new presenter-layer types and constructs one minimal `DirectoryViewModel`, one `FileViewModel`, and one `ErrorViewModel`.

```ts
import { describe, expect, it } from "vitest";
import type {
  BrowserEntryItem,
  BrowserViewModel,
} from "../examples/presenters/types.ts";

describe("presenter types", () => {
  it("supports directory, file, and error view models", () => {
    const entry: BrowserEntryItem = {
      label: "src",
      emphasis: "directory",
      action: { kind: "open-directory", path: "src", page: 1 },
    };

    const models: BrowserViewModel[] = [
      {
        kind: "directory",
        title: "当前目录",
        pathLabel: "/",
        entries: [entry],
        navigation: [],
        hints: [],
      },
      {
        kind: "file",
        title: "文件预览",
        pathLabel: "/README.md",
        content: "hello",
        navigation: [],
      },
      {
        kind: "error",
        title: "路径不可访问",
        message: "路径不可访问",
        recovery: [],
      },
    ];

    expect(models).toHaveLength(3);
  });
});
```

**Step 2: Run test to verify it fails**

Run: `pnpm vitest run tests/presenter-model.test.ts`
Expected: FAIL because `examples/presenters/types.ts` does not exist.

**Step 3: Write minimal implementation**

Create `examples/presenters/types.ts` with:

- `BrowserViewModel`
- `DirectoryViewModel`
- `FileViewModel`
- `ErrorViewModel`
- `BrowserEntryItem`
- `BrowserUiAction`
- `BrowserNavAction`

Use the exact union shapes from the approved presenter design and keep all types channel-agnostic.

**Step 4: Run test to verify it passes**

Run: `pnpm vitest run tests/presenter-model.test.ts`
Expected: PASS

**Step 5: Commit**

```bash
git add examples/presenters/types.ts tests/presenter-model.test.ts
git commit -m "feat: add presenter layer shared types"
```

### Task 2: Implement the result-to-view-model mapper

**Files:**
- Create: `examples/presenters/model.ts`
- Modify: `tests/presenter-model.test.ts`

**Step 1: Write the failing test**

Extend `tests/presenter-model.test.ts` with mapper tests for four cases:

- `list` result -> `DirectoryViewModel`
- `read_text` result -> `FileViewModel`
- `stat` result -> metadata-oriented `FileViewModel`
- error result -> `ErrorViewModel`

Use fixtures shaped like the current tool outputs from `src/fs-service.ts` and `examples/agent-telegram-flow/handlers.ts`.

```ts
it("maps list results into a directory view model", () => {
  const vm = toBrowserViewModel({
    ok: true,
    action: "list",
    path: "app",
    name: "app",
    parent_path: "",
    page: 1,
    page_size: 12,
    has_prev: false,
    has_next: true,
    entries: [
      {
        name: "src",
        path: "app/src",
        type: "directory",
        size: null,
        mtime: "2026-03-27T00:00:00.000Z",
      },
    ],
  });

  expect(vm.kind).toBe("directory");
  expect(vm.entries[0]?.action).toEqual({
    kind: "open-directory",
    path: "app/src",
    page: 1,
  });
});
```

**Step 2: Run test to verify it fails**

Run: `pnpm vitest run tests/presenter-model.test.ts`
Expected: FAIL because `toBrowserViewModel` does not exist.

**Step 3: Write minimal implementation**

Create `examples/presenters/model.ts` with:

- helper for display path labels
- error-title mapping
- fallback recovery action logic
- `toBrowserViewModel(result, options?)`

Implementation rules:

- `list` creates `DirectoryViewModel`
- directories use `open-directory`
- files use `open-file`
- non-directory non-file entries may use `show-meta`
- `read_text` creates `FileViewModel`
- `stat` creates metadata-oriented `FileViewModel`
- errors create `ErrorViewModel`

Keep the mapper pure. Do not import Telegram helpers or callback code.

**Step 4: Run test to verify it passes**

Run: `pnpm vitest run tests/presenter-model.test.ts`
Expected: PASS

**Step 5: Commit**

```bash
git add examples/presenters/model.ts tests/presenter-model.test.ts
git commit -m "feat: add browser result view model mapper"
```

### Task 3: Add the Telegram presenter

**Files:**
- Create: `examples/presenters/telegram.ts`
- Create: `tests/presenter-telegram.test.ts`

**Step 1: Write the failing test**

Create `tests/presenter-telegram.test.ts` with cases for:

- directory views render two-column entry buttons
- navigation renders in bottom rows
- file views render `read-more` when present
- error views render a compact recovery row
- every button value is produced by the injected encoder

```ts
import { describe, expect, it, vi } from "vitest";
import { renderTelegramBrowser } from "../examples/presenters/telegram.ts";

describe("renderTelegramBrowser", () => {
  it("uses the injected encoder for entry and navigation buttons", () => {
    const encodeAction = vi.fn((action) => JSON.stringify(action));
    const payload = renderTelegramBrowser(
      {
        kind: "directory",
        title: "当前目录",
        pathLabel: "/app",
        entries: [
          {
            label: "src",
            emphasis: "directory",
            action: { kind: "open-directory", path: "app/src", page: 1 },
          },
        ],
        navigation: [
          { kind: "go-root", label: "根目录", path: "", page: 1 },
        ],
        hints: [],
      },
      encodeAction,
    );

    expect(encodeAction).toHaveBeenCalledTimes(2);
    expect(payload.replyMarkup.inline_keyboard[0][0].callback_data).toContain("open-directory");
  });
});
```

**Step 2: Run test to verify it fails**

Run: `pnpm vitest run tests/presenter-telegram.test.ts`
Expected: FAIL because `examples/presenters/telegram.ts` does not exist.

**Step 3: Write minimal implementation**

Create `examples/presenters/telegram.ts` with:

- a small `TelegramMessagePayload` interface
- `renderTelegramBrowser(vm, encodeAction)`
- helpers to chunk entry buttons into two-column rows
- rendering branches for `directory`, `file`, and `error`

Rendering rules:

- directory entries render primary actions only
- navigation renders on bottom rows
- file content is included in text
- errors render title, message, and recovery buttons

Do not import callback parsing or handler code.

**Step 4: Run test to verify it passes**

Run: `pnpm vitest run tests/presenter-telegram.test.ts`
Expected: PASS

**Step 5: Commit**

```bash
git add examples/presenters/telegram.ts tests/presenter-telegram.test.ts
git commit -m "feat: add telegram browser presenter"
```

### Task 4: Add the text presenter

**Files:**
- Create: `examples/presenters/text.ts`
- Create: `tests/presenter-text.test.ts`

**Step 1: Write the failing test**

Create `tests/presenter-text.test.ts` with cases for:

- directories render numbered entries
- file previews render content and command hints
- errors render readable recovery hints

```ts
import { describe, expect, it } from "vitest";
import { renderTextBrowser } from "../examples/presenters/text.ts";

describe("renderTextBrowser", () => {
  it("renders directory entries as a numbered list", () => {
    const payload = renderTextBrowser({
      kind: "directory",
      title: "当前目录",
      pathLabel: "/app",
      entries: [
        {
          label: "src",
          emphasis: "directory",
          action: { kind: "open-directory", path: "app/src", page: 1 },
        },
      ],
      navigation: [],
      hints: ["open 1"],
    });

    expect(payload.text).toContain("1. [DIR] src");
  });
});
```

**Step 2: Run test to verify it fails**

Run: `pnpm vitest run tests/presenter-text.test.ts`
Expected: FAIL because `examples/presenters/text.ts` does not exist.

**Step 3: Write minimal implementation**

Create `examples/presenters/text.ts` with:

- `renderTextBrowser(vm)`
- one renderer per view-model kind
- numbered output for directory entries
- small hint blocks for navigation and recovery

Keep the text output readable and compact. Do not generate parseable command protocol values in this file.

**Step 4: Run test to verify it passes**

Run: `pnpm vitest run tests/presenter-text.test.ts`
Expected: PASS

**Step 5: Commit**

```bash
git add examples/presenters/text.ts tests/presenter-text.test.ts
git commit -m "feat: add text browser presenter"
```

### Task 5: Route the Telegram example through the presenter layer

**Files:**
- Modify: `examples/agent-telegram-flow/handlers.ts`
- Modify: `tests/handlers.test.ts`

**Step 1: Write the failing test**

Update `tests/handlers.test.ts` so the handler expectations still pass after rendering is delegated to:

- `toBrowserViewModel(...)`
- `renderTelegramBrowser(...)`

Add one focused assertion that malformed callback recovery still returns a root recovery button after the presenter refactor.

**Step 2: Run test to verify it fails**

Run: `pnpm vitest run tests/handlers.test.ts`
Expected: FAIL because handlers still call the old inline render functions.

**Step 3: Write minimal implementation**

Modify `examples/agent-telegram-flow/handlers.ts` to:

- convert tool results through `toBrowserViewModel(...)`
- render Telegram payloads through `renderTelegramBrowser(...)`
- keep callback parsing, fallback path calculation, and `sendMessage` vs `editMessage` logic unchanged
- adapt the existing callback encoder into the injected `encodeAction` function

Do not move routing logic into the presenter modules.

**Step 4: Run test to verify it passes**

Run: `pnpm vitest run tests/handlers.test.ts`
Expected: PASS

**Step 5: Commit**

```bash
git add examples/agent-telegram-flow/handlers.ts tests/handlers.test.ts
git commit -m "refactor: route telegram flow through presenter layer"
```

### Task 6: Remove or reduce legacy Telegram-only rendering helpers

**Files:**
- Modify: `examples/agent-telegram-flow/render.ts`
- Modify: `tests/render.test.ts`

**Step 1: Write the failing test**

Decide whether `examples/agent-telegram-flow/render.ts` becomes:

- a thin compatibility wrapper over the new presenter, or
- dead code that should be removed

Write tests to match the chosen direction. The simpler option is to keep a wrapper temporarily and verify it delegates to the presenter layer.

**Step 2: Run test to verify it fails**

Run: `pnpm vitest run tests/render.test.ts`
Expected: FAIL because the file shape no longer matches the test expectations.

**Step 3: Write minimal implementation**

Refactor `examples/agent-telegram-flow/render.ts` so there is one source of truth for Telegram rendering.

Preferred implementation:

- keep only compatibility exports if still needed by tests or examples
- otherwise delete duplicate rendering logic and update imports

**Step 4: Run test to verify it passes**

Run: `pnpm vitest run tests/render.test.ts`
Expected: PASS

**Step 5: Commit**

```bash
git add examples/agent-telegram-flow/render.ts tests/render.test.ts
git commit -m "refactor: remove duplicate telegram rendering logic"
```

### Task 7: Run full verification

**Files:**
- Modify: none unless verification exposes failures

**Step 1: Run focused presenter and handler tests**

Run:

```bash
pnpm vitest run tests/presenter-model.test.ts tests/presenter-telegram.test.ts tests/presenter-text.test.ts tests/handlers.test.ts tests/render.test.ts
```

Expected: PASS

**Step 2: Run the full test suite**

Run:

```bash
pnpm test
```

Expected: PASS

**Step 3: Run type checking**

Run:

```bash
npx tsc --noEmit
```

Expected: PASS

**Step 4: Commit final verification-only follow-up if needed**

If any test fixtures or imports had to be cleaned up during verification, commit them:

```bash
git add .
git commit -m "test: finalize presenter layer verification"
```

If no extra changes were needed, skip this commit.
