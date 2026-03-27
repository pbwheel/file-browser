# Telegram File Browser Example

This example shows how an internal OpenClaw agent can turn a browse request or a Telegram `callback_data` click into repeated `file_browser` tool calls plus `sendMessage` or `editMessage` responses.

## Purpose

The plugin stays channel-agnostic. This example layer handles:

- normalizing natural-language browse input
- decoding Telegram callback payloads
- rendering directory, file, and error views
- choosing `sendMessage` or `editMessage`

## Tool Contract Summary

The example assumes one tool named `file_browser` with the following request shape:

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

At the OpenClaw tool boundary, the tool returns a wrapped content object:

```json
{
  "content": [
    {
      "type": "json",
      "json": {
        "ok": true,
        "action": "list",
        "path": "app",
        "entries": []
      }
    }
  ]
}
```

The example layer reads the browser envelope from `content[0].json` and turns that envelope into Telegram text plus inline keyboard payloads.

## Callback Protocol Summary

Telegram buttons use a compact, stateless callback format:

```text
fb|v1|a=list|p=app/logs|pg=2
fb|v1|a=stat|p=app/package.json
fb|v1|a=read_text|p=app/package.json|o=8192
```

Rules:

- `a` matches the tool action exactly
- `p` is always relative to the configured `basePath`
- `pg` is used for directory pagination
- `o` is used for chunked text reads
- reserved characters in `p` are encoded so the callback remains reversible

## Natural-Language Browse Example

Input:

```text
浏览 /app
```

Normalized intent:

```json
{
  "action": "list",
  "path": "app",
  "page": 1
}
```

Example tool call:

```json
{
  "action": "list",
  "path": "app",
  "page": 1,
  "page_size": 12,
  "show_hidden": false
}
```

Example tool result:

```json
{
  "content": [
    {
      "type": "json",
      "json": {
        "ok": true,
        "action": "list",
        "path": "app",
        "name": "app",
        "parent_path": "",
        "page": 1,
        "page_size": 12,
        "has_prev": false,
        "has_next": false,
        "entries": []
      }
    }
  ]
}
```

## Callback Example

Input:

```text
callback_data: fb|v1|a=read_text|p=app/logs/app.log|o=8192
```

Normalized intent:

```json
{
  "action": "read_text",
  "path": "app/logs/app.log",
  "offset": 8192
}
```

Example tool call:

```json
{
  "action": "read_text",
  "path": "app/logs/app.log",
  "offset": 8192,
  "max_bytes": 8192
}
```

Example tool result:

```json
{
  "content": [
    {
      "type": "json",
      "json": {
        "ok": true,
        "action": "read_text",
        "path": "app/logs/app.log",
        "offset": 8192,
        "max_bytes": 8192,
        "truncated": true,
        "content": "<next chunk here>"
      }
    }
  ]
}
```

## Example `sendMessage` Payload

Use `sendMessage` for the first browse request or when there is no editable message context:

```json
{
  "method": "sendMessage",
  "text": "当前目录：/app/logs\n\n请选择：\n- 📁 目录可继续进入\n- 📄 文本文件可打开预览",
  "replyMarkup": {
    "inline_keyboard": [
      [
        { "text": "📁 archive", "callback_data": "fb|v1|a=list|p=app/logs/archive|pg=1" },
        { "text": "📄 app.log", "callback_data": "fb|v1|a=read_text|p=app/logs/app.log|o=0" }
      ],
      [
        { "text": "⬅️ 上级", "callback_data": "fb|v1|a=list|p=app|pg=1" }
      ]
    ]
  }
}
```

## Example `editMessage` Payload

Use `editMessage` for callback-driven navigation when the current message can be updated in place:

```json
{
  "method": "editMessage",
  "text": "文件：/app/logs/app.log\n偏移：8192\n\n<next chunk here>",
  "replyMarkup": {
    "inline_keyboard": [
      [
        { "text": "📄 继续读取", "callback_data": "fb|v1|a=read_text|p=app/logs/app.log|o=16384" },
        { "text": "ℹ️ 文件信息", "callback_data": "fb|v1|a=stat|p=app/logs/app.log" }
      ],
      [
        { "text": "⬅️ 返回目录", "callback_data": "fb|v1|a=list|p=app/logs|pg=1" }
      ]
    ]
  }
}
```

## Handler Expectations

- Natural-language browse input is normalized and sent as `sendMessage`
- Callback-driven navigation prefers `editMessage`
- If callback decoding fails, the example returns a recoverable error view
- If a stale directory callback fails, the example falls back to the parent path or root
- If `editMessage` is not available, the example falls back to `sendMessage`

## Files

- `callback-protocol.ts`: callback encoding and decoding
- `render.ts`: directory, file, and error view rendering
- `handlers.ts`: example intent routing and Telegram action selection
