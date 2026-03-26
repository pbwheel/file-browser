export type BrowserAction = "list" | "stat" | "read_text";

export type BrowserIntent =
  | { action: "list"; path: string; page: number }
  | { action: "stat"; path: string }
  | { action: "read_text"; path: string; offset: number };
