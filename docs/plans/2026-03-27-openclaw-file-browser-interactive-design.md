# OpenClaw Interactive File Browser Design

**Date:** 2026-03-27

**Status:** Draft

**Goal:** Build a standard OpenClaw tool plugin that provides safe, read-only directory browsing, while reusing the built-in `message` tool for channel-specific interactive navigation on channels that already support buttons or components.

## Summary

This version replaces the earlier "tool + Telegram example only" design with a stricter split:

- The plugin owns filesystem access, path safety, pagination, and browse-session state
- The agent owns orchestration
- The `message` tool owns message delivery
- Each channel uses its own supported interactive schema

The core design choice is to keep the browser domain model channel-agnostic and move all UI rendering into a small presenter layer that maps one browse state into Telegram `buttons`, Discord `components`, Mattermost `buttons`, or plain text commands.

## Product Scope

### In Scope

- A standard OpenClaw native plugin using `definePluginEntry(...)`
- One browsing tool named `browse_dir`
- Optional plugin command `/browse` to start a deterministic browse session
- Read-only directory traversal under configured allowed roots
- Session-bound browse state with short-lived opaque tokens
- Channel-specific rendering adapters for Telegram, Discord, Mattermost, and text fallback
- Pagination for large directories
- Strong path normalization and root containment checks
- Tests for tool contract, token lifecycle, path safety, and presenter behavior

### Out of Scope

- File writes, deletes, renames, or moves
- Binary preview, download, or upload
- Full-text search
- Arbitrary per-user ACLs beyond configured allowed roots
- Creating or modifying OpenClaw channel plugins
- A universal cross-channel button schema

## Assumptions

- We are not building a new channel plugin
- We are not extending the built-in `message` tool schema from this plugin
- Existing channels already know how to render their own interactive payloads
- Interactive clicks are routed back to the agent as inbound messages by the active channel
- Non-interactive channels must degrade to text commands

These assumptions align with the current public OpenClaw docs and avoid depending on undocumented helper APIs.

## Recommended Approach

### Option A: Tool plugin + per-channel presenter adapters

This is the recommended design.

The plugin returns structured browse state plus an opaque `stateToken`. The agent then chooses a presenter based on the active channel and calls `message` with that channel's supported interactive payload.

Pros:

- Preserves clean separation between filesystem logic and chat platform behavior
- Avoids writing a new channel plugin
- Lets one browse domain support multiple channels
- Keeps the plugin independently testable

Cons:

- Requires explicit presenter code per supported channel
- The agent prompt or helper logic must branch by channel capability

### Option B: Tool plugin + text-only navigation

Pros:

- Simplest implementation
- No channel-specific rendering logic

Cons:

- Worse UX on channels that already support buttons
- More user error and more parsing ambiguity

### Option C: Custom channel plugin

Pros:

- Deepest platform-specific integration
- Can expose new channel-only affordances

Cons:

- Wrong abstraction level for this requirement
- High maintenance cost
- Ties browsing logic to one channel surface

## Architecture

```text
User
  -> active channel
  -> agent
  -> browse_dir tool
  -> browse state result
  -> presenter adapter
  -> message tool
  -> channel interaction payload
  -> user click / reply
  -> channel inbound message
  -> agent
  -> browse_dir tool
```

### Responsibility Split

- Plugin:
  - register `browse_dir`
  - optionally register `/browse`
  - manage browse-session state
  - validate and resolve paths
  - paginate directory contents
  - emit channel-agnostic browse state
- Agent:
  - decide whether to use command flow or natural-language flow
  - choose the correct presenter for the active channel
  - invoke `message` with the correct payload
  - handle click replies and degraded text commands
- Presenter layer:
  - map browse state to Telegram buttons
  - map browse state to Discord components
  - map browse state to Mattermost buttons
  - map browse state to plain text fallback

## Entry Flows

### Flow 1: Deterministic `/browse` command

This is the preferred first-hop flow.

1. User sends `/browse`
2. Plugin command starts a browse session at the default root or requested path
3. Plugin returns a normalized intent or directly triggers agent context that calls `browse_dir`
4. Agent renders the first page through the active presenter

This path is more reliable than forcing the LLM to infer the initial browse intent from free text.

### Flow 2: Natural language request

1. User sends `浏览 logs` or `browse /srv/app`
2. Agent parses intent
3. Agent calls `browse_dir(op="list", path="...")`
4. Agent renders the result

This should remain supported, but the command path is the primary UX.

### Flow 3: Click-driven navigation

1. User clicks a button or component
2. Channel routes the selection back as inbound message
3. Agent parses the callback or selected value
4. Agent calls `browse_dir` with `stateToken` plus the requested operation
5. Agent renders the next state

## Tool Contract

### Tool Name

```text
browse_dir
```

### Input Shape

```json
{
  "op": "list | open | up | root | page",
  "path": "string",
  "stateToken": "string",
  "entryIndex": 3,
  "page": 2
}
```

### Input Rules

- `path` is allowed only on first-hop `list`
- `stateToken` is required for all follow-up actions
- `entryIndex` is used by `open`
- `page` is used by `page`
- The tool ignores unknown fields
- The tool must reject missing `stateToken` on continuation calls

### Recommended Operation Semantics

- `list`
  - Start a browse session at the requested path or default root
- `open`
  - Open the indexed entry from the current page
  - If the entry is a directory, navigate into it
  - If the entry is a file, return file metadata but do not preview contents in v1
- `up`
  - Navigate to the parent directory
- `root`
  - Navigate back to the browse-session root
- `page`
  - Navigate to another page of the current directory

## Tool Output

### Success Shape

```json
{
  "ok": true,
  "stateToken": "br_7Q9x2m",
  "session": {
    "browserInstanceId": "bws_01",
    "rootLabel": "workspace",
    "rootPath": "/srv/workspace"
  },
  "view": {
    "cwd": "src",
    "displayPath": "/src",
    "hasParent": true,
    "page": 1,
    "pageSize": 8,
    "totalEntries": 23,
    "hasPrevPage": false,
    "hasNextPage": true
  },
  "entries": [
    {
      "index": 0,
      "name": "components",
      "kind": "directory"
    },
    {
      "index": 1,
      "name": "tool.ts",
      "kind": "file"
    }
  ],
  "actions": {
    "allowOpen": true,
    "allowUp": true,
    "allowRoot": true,
    "allowPaging": true
  }
}
```

### Error Shape

```json
{
  "ok": false,
  "error": {
    "code": "INVALID_PATH | ACCESS_DENIED | NOT_FOUND | NOT_DIRECTORY | INVALID_TOKEN | EXPIRED_TOKEN | STALE_ACTION | UNSUPPORTED_OP",
    "message": "human readable message",
    "recoverable": true
  },
  "recovery": {
    "stateToken": "br_7Q9x2m",
    "canGoRoot": true,
    "canRetry": false
  }
}
```

## Browse State Model

The previous "session -> currentPath" model is not sufficient. The plugin should keep a session-bound browse state record.

### State Record

```ts
interface BrowseStateRecord {
  browserInstanceId: string;
  sessionKey: string;
  rootPath: string;
  currentPath: string;
  page: number;
  pageSize: number;
  revision: number;
  expiresAt: string;
}
```

### Token Design

- `stateToken` is opaque to the channel and the user
- Token payload should at minimum bind:
  - `sessionKey`
  - `browserInstanceId`
  - `revision`
  - short random id
- Token TTL should be short, such as 10 to 30 minutes
- Tokens should be single-context and rejected across sessions

### Why This Is Required

Without revisioned state, these cases are unsafe or confusing:

- User clicks an old button from a stale message
- User double-clicks the same control
- User opens two browse sessions in the same chat
- User navigates between pages while another action is still in flight

## State Storage

### Minimal v1

Use in-memory plugin state keyed by `sessionKey + browserInstanceId`.

Pros:

- Simple to implement
- Easy to expire

Cons:

- Lost on gateway restart
- Old tokens become invalid after process restart

This is acceptable for v1 if errors degrade cleanly.

### Future v2

Persist to a lightweight local store if restart survival becomes important.

## Path Safety Model

The plugin must be strict here. This is the highest-risk area.

### Configuration

```json
{
  "roots": [
    {
      "id": "workspace",
      "label": "Workspace",
      "path": "/srv/workspace"
    }
  ],
  "defaultRootId": "workspace",
  "pageSize": 8,
  "maxPageSize": 20,
  "stateTtlSeconds": 1200,
  "allowHidden": false
}
```

### Required Protections

- Only browse configured roots
- Resolve every target with `realpath`
- Re-check that resolved target remains inside the chosen root
- Reject absolute paths from user input
- Reject `..` path traversal
- Reject symlink escapes
- Normalize separators before resolution
- Enforce directory-only semantics for navigation operations
- Cap entry count per page

### Symlink Policy

The tool may follow symlinks only when the resolved target still remains under the same allowed root. Otherwise it must reject with `ACCESS_DENIED`.

## Presenter Contract

The tool does not return raw button payloads. It returns browse state. Presenters consume that state and emit channel-specific message payloads.

### Presenter Input

```ts
interface BrowseRenderModel {
  stateToken: string;
  displayPath: string;
  hasParent: boolean;
  page: number;
  hasPrevPage: boolean;
  hasNextPage: boolean;
  entries: Array<{
    index: number;
    name: string;
    kind: "directory" | "file";
  }>;
}
```

### Telegram Presenter

- Use `buttons`
- Button value examples:
  - `browse:open:<token>:0`
  - `browse:up:<token>`
  - `browse:root:<token>`
  - `browse:page:<token>:2`
- Two item buttons per row
- Navigation row at the bottom

### Discord Presenter

- Use `components`
- Prefer buttons for entry actions
- If entry count exceeds button limits, switch page-first and expose a select menu for entries
- Avoid sending components to forum parent channels

### Mattermost Presenter

- Use `buttons`
- Ensure generated action IDs survive Mattermost restrictions
- Expect all buttons to disappear after click
- Prefer compact recovery rendering

### Text Fallback Presenter

Render plain text:

```text
Current directory: /src
1. [DIR] components
2. [FILE] tool.ts
Commands: open 1, open 2, back, root, next, prev
```

Supported text commands:

- `open <n>`
- `back`
- `root`
- `next`
- `prev`

## Agent Orchestration

The agent should use one small routing layer:

1. Inspect active channel
2. Inspect whether that channel supports interactive responses in the current context
3. Choose presenter
4. Send message
5. Parse click results or fallback text replies back into one continuation intent

### Suggested Internal Intent

```ts
type BrowseContinuationIntent =
  | { op: "open"; stateToken: string; entryIndex: number }
  | { op: "up"; stateToken: string }
  | { op: "root"; stateToken: string }
  | { op: "page"; stateToken: string; page: number };
```

## File and Module Layout

```text
file-browser/
  index.ts
  openclaw.plugin.json
  src/
    types.ts
    path-guard.ts
    state-store.ts
    token.ts
    fs-service.ts
    tool.ts
    command.ts
  examples/
    presenters/
      telegram.ts
      discord.ts
      mattermost.ts
      text.ts
    agent-flow/
      parse-inbound.ts
      route-browse.ts
  tests/
    path-guard.test.ts
    token.test.ts
    state-store.test.ts
    tool-registration.test.ts
    tool-flow.test.ts
    presenter-telegram.test.ts
    presenter-discord.test.ts
    presenter-mattermost.test.ts
    presenter-text.test.ts
```

### Module Responsibilities

- `src/path-guard.ts`
  - normalize input path
  - enforce root containment
  - reject traversal and invalid targets
- `src/state-store.ts`
  - create, read, update, expire browse sessions
- `src/token.ts`
  - mint and validate opaque continuation tokens
- `src/fs-service.ts`
  - list directory contents and metadata
- `src/tool.ts`
  - expose `browse_dir`
- `src/command.ts`
  - optional `/browse` command entry
- `examples/presenters/*`
  - channel-specific rendering only
- `examples/agent-flow/*`
  - inbound parsing and presenter selection

## Error Handling

### User-Facing Mapping

- `INVALID_TOKEN`
  - `这个浏览会话已失效，请重新打开`
- `EXPIRED_TOKEN`
  - `这个浏览会话已过期，请重新开始`
- `STALE_ACTION`
  - `这条按钮已经不是当前状态，请重新选择`
- `ACCESS_DENIED`
  - `目标路径不可访问`
- `NOT_FOUND`
  - `目标不存在`
- `NOT_DIRECTORY`
  - `只能进入目录`

### Recovery Policy

- If there is still a valid root session, offer `返回根目录`
- If token is invalid or expired, offer `重新开始`
- If the channel is non-interactive, print fallback commands again

## Testing Strategy

### Unit Tests

- path normalization and root containment
- symlink escape rejection
- token minting and validation
- state expiration
- stale revision rejection
- directory sorting and pagination
- presenter output for each channel adapter

### Integration Tests

- `/browse` start flow
- natural-language `list` start flow
- click `open` into child directory
- click `up`
- click `root`
- click stale button
- text fallback `open 2`
- gateway restart behavior for in-memory state loss

### Manual Validation Matrix

- Telegram DM
- Discord normal channel
- Discord thread
- Mattermost channel
- One non-interactive surface

## Rollout Plan

### Phase 1

- implement `browse_dir`
- implement in-memory browse state
- implement Telegram presenter
- implement text fallback

### Phase 2

- add Discord presenter
- add Mattermost presenter
- refine button density and pagination UX

### Phase 3

- decide whether restart-persistent state is necessary
- consider file metadata preview or text preview as a separate follow-up

## Acceptance Criteria

The design is complete when all of the following are true:

- The package is still a standard OpenClaw tool plugin
- Filesystem logic is completely decoupled from channel rendering
- The tool returns browse state, not raw channel button payloads
- Browse state is guarded by session-bound, expiring opaque tokens
- Old or replayed buttons are safely rejected
- Browsing cannot escape configured allowed roots
- Telegram, Discord, and Mattermost can each render the same browse state using their own message payloads
- Non-interactive channels can complete the flow with text commands

## Recommendation

Build v1 as:

- `browse_dir` tool
- optional `/browse` command
- in-memory session-bound browse state
- Telegram presenter
- text fallback

Do not build a custom channel plugin unless a future requirement demands a new platform or a platform-specific interactive surface that existing channel plugins do not expose.
