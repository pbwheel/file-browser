export interface BrowserEntryItem {
  label: string;
  emphasis: "directory" | "file" | "symlink" | "other";
  action: BrowserUiAction;
  secondaryAction?: BrowserUiAction;
}

export type BrowserUiAction =
  | { kind: "open-directory"; path: string; page: number }
  | { kind: "open-file"; path: string; offset: number }
  | { kind: "show-meta"; path: string };

export type BrowserNavAction =
  | { kind: "go-parent"; label: string; path: string; page: number }
  | { kind: "go-root"; label: string; path: string; page: number }
  | { kind: "go-prev-page"; label: string; path: string; page: number }
  | { kind: "go-next-page"; label: string; path: string; page: number }
  | { kind: "read-more"; label: string; path: string; offset: number }
  | { kind: "show-meta"; label: string; path: string };

export interface DirectoryViewModel {
  kind: "directory";
  title: string;
  pathLabel: string;
  entries: BrowserEntryItem[];
  navigation: BrowserNavAction[];
  hints: string[];
}

export interface FileViewModel {
  kind: "file";
  title: string;
  pathLabel: string;
  content: string;
  navigation: BrowserNavAction[];
  meta?: string[];
}

export interface ErrorViewModel {
  kind: "error";
  title: string;
  message: string;
  recovery: BrowserNavAction[];
}

export type BrowserViewModel =
  | DirectoryViewModel
  | FileViewModel
  | ErrorViewModel;
