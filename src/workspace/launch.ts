export type WorkspaceLaunch =
  | { mode: "panes"; source: string }
  | { mode: "comparison"; responseA: string };
