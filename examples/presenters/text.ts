import type {
  BrowserNavAction,
  BrowserUiAction,
  BrowserViewModel,
} from "./types.ts";

function tagForEntry(emphasis: "directory" | "file" | "symlink" | "other"): string {
  switch (emphasis) {
    case "directory":
      return "[DIR]";
    case "file":
      return "[FILE]";
    case "symlink":
      return "[LINK]";
    default:
      return "[ITEM]";
  }
}

function commandForAction(
  action: BrowserNavAction | BrowserUiAction,
): string | null {
  switch (action.kind) {
    case "go-parent":
      return "back";
    case "go-root":
      return "root";
    case "go-prev-page":
      return "prev";
    case "go-next-page":
      return "next";
    case "read-more":
      return "more";
    case "show-meta":
      return "meta";
    default:
      return null;
  }
}

export function renderTextBrowser(vm: BrowserViewModel): { text: string } {
  switch (vm.kind) {
    case "directory": {
      const lines = [`${vm.title}：${vm.pathLabel}`, ""];

      vm.entries.forEach((entry, index) => {
        lines.push(`${index + 1}. ${tagForEntry(entry.emphasis)} ${entry.label}`);
      });

      if (vm.hints.length > 0) {
        lines.push("", `提示：${vm.hints.join("，")}`);
      }

      if (vm.navigation.length > 0) {
        lines.push("", `导航：${vm.navigation.map((action) => action.label).join("，")}`);
      }

      const commands = [
        ...vm.entries.map((_, index) => `open ${index + 1}`),
        ...vm.navigation
          .map((action) => commandForAction(action))
          .filter((command): command is string => command !== null),
      ];

      if (commands.length > 0) {
        lines.push("", `命令：${commands.join(", ")}`);
      }

      return { text: lines.join("\n") };
    }
    case "file": {
      const lines = [`${vm.title}：${vm.pathLabel}`, "", vm.content];

      if (vm.meta && vm.meta.length > 0) {
        lines.push("", ...vm.meta);
      }

      if (vm.navigation.length > 0) {
        lines.push("", `可用操作：${vm.navigation.map((action) => action.label).join("，")}`);
        const commands = vm.navigation
          .map((action) => commandForAction(action))
          .filter((command): command is string => command !== null);

        if (commands.length > 0) {
          lines.push(`命令：${commands.join(", ")}`);
        }
      }

      return { text: lines.join("\n") };
    }
    case "error": {
      const commands = vm.recovery
        .map((action) => commandForAction(action))
        .filter((command): command is string => command !== null);

      return {
        text: `错误：${vm.title}\n${vm.message}\n\n恢复：${vm.recovery
          .map((action) => action.label)
          .join("，")}${commands.length > 0 ? `\n命令：${commands.join(", ")}` : ""}`,
      };
    }
  }
}
