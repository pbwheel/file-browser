import { definePluginEntry } from "openclaw/plugin-sdk/plugin-entry";

import { registerFileBrowserTool } from "./src/tool.ts";

export default definePluginEntry({
  id: "file-browser",
  name: "File Browser",
  description: "Browse files under a configured base path",
  register(api) {
    registerFileBrowserTool(api);
  },
});
