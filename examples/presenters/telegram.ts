import type {
  BrowserEntryItem,
  BrowserNavAction,
  BrowserUiAction,
  BrowserViewModel,
} from "./types.ts";

interface TelegramButton {
  text: string;
  callback_data: string;
}

export interface TelegramMessagePayload {
  text: string;
  replyMarkup: {
    inline_keyboard: TelegramButton[][];
  };
}

function iconForEntry(entry: BrowserEntryItem): string {
  switch (entry.emphasis) {
    case "directory":
      return "📁";
    case "file":
      return "📄";
    case "symlink":
      return "🔗";
    default:
      return "•";
  }
}

function chunkButtons(buttons: TelegramButton[], size = 2): TelegramButton[][] {
  const rows: TelegramButton[][] = [];

  for (let index = 0; index < buttons.length; index += size) {
    rows.push(buttons.slice(index, index + size));
  }

  return rows;
}

function buttonForAction(
  label: string,
  action: BrowserUiAction | BrowserNavAction,
  encodeAction: (action: BrowserUiAction | BrowserNavAction) => string,
): TelegramButton {
  return {
    text: label,
    callback_data: encodeAction(action),
  };
}

function renderDirectory(
  vm: Extract<BrowserViewModel, { kind: "directory" }>,
  encodeAction: (action: BrowserUiAction | BrowserNavAction) => string,
): TelegramMessagePayload {
  const entryButtons = vm.entries.map((entry) =>
    buttonForAction(`${iconForEntry(entry)} ${entry.label}`, entry.action, encodeAction),
  );
  const navigationButtons = vm.navigation.map((action) =>
    buttonForAction(action.label, action, encodeAction),
  );
  const text = [`${vm.title}：${vm.pathLabel}`];

  if (vm.hints.length > 0) {
    text.push("", ...vm.hints);
  }

  return {
    text: text.join("\n"),
    replyMarkup: {
      inline_keyboard: [
        ...chunkButtons(entryButtons),
        ...(navigationButtons.length > 0 ? [navigationButtons] : []),
      ],
    },
  };
}

function renderFile(
  vm: Extract<BrowserViewModel, { kind: "file" }>,
  encodeAction: (action: BrowserUiAction | BrowserNavAction) => string,
): TelegramMessagePayload {
  const text = [`${vm.title}：${vm.pathLabel}`, "", vm.content];

  if (vm.meta && vm.meta.length > 0) {
    text.push("", ...vm.meta);
  }

  return {
    text: text.join("\n"),
    replyMarkup: {
      inline_keyboard:
        vm.navigation.length > 0
          ? [vm.navigation.map((action) => buttonForAction(action.label, action, encodeAction))]
          : [],
    },
  };
}

function renderError(
  vm: Extract<BrowserViewModel, { kind: "error" }>,
  encodeAction: (action: BrowserUiAction | BrowserNavAction) => string,
): TelegramMessagePayload {
  return {
    text: `${vm.title}\n${vm.message}`,
    replyMarkup: {
      inline_keyboard: [
        vm.recovery.map((action) => buttonForAction(action.label, action, encodeAction)),
      ],
    },
  };
}

export function renderTelegramBrowser(
  vm: BrowserViewModel,
  encodeAction: (action: BrowserUiAction | BrowserNavAction) => string,
): TelegramMessagePayload {
  switch (vm.kind) {
    case "directory":
      return renderDirectory(vm, encodeAction);
    case "file":
      return renderFile(vm, encodeAction);
    case "error":
      return renderError(vm, encodeAction);
  }
}
