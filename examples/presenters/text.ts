import type { BrowserViewModel } from "./types.ts";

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

      return { text: lines.join("\n") };
    }
    case "file": {
      const lines = [`${vm.title}：${vm.pathLabel}`, "", vm.content];

      if (vm.meta && vm.meta.length > 0) {
        lines.push("", ...vm.meta);
      }

      if (vm.navigation.length > 0) {
        lines.push("", `可用操作：${vm.navigation.map((action) => action.label).join("，")}`);
      }

      return { text: lines.join("\n") };
    }
    case "error":
      return {
        text: `错误：${vm.title}\n${vm.message}\n\n恢复：${vm.recovery
          .map((action) => action.label)
          .join("，")}`,
      };
  }
}
