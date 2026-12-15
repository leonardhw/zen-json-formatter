import type { SVGProps } from "react";

/** Line icons (16 px, 1.5 px stroke) drawn for this project in a Lucide-like style. */
const PATHS = {
  search: "M7 12.5a5.5 5.5 0 1 0 0-11 5.5 5.5 0 0 0 0 11zM11 11l3.5 3.5",
  regex: "M11 2v6M8.4 3.5l5.2 3M8.4 6.5l5.2-3M3 13.5h3v-3H3z",
  filter: "M2 3h12l-4.5 5.5V13L6.5 14V8.5z",
  eye: "M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8zM8 10a2 2 0 1 0 0-4 2 2 0 0 0 0 4z",
  eyeOff: "M2 2l12 12M6.6 6.6a2 2 0 0 0 2.8 2.8M4.2 4.6C2.6 5.8 1.5 8 1.5 8S4 12.5 8 12.5c1.3 0 2.4-.4 3.4-1M7 3.6c.3-.1.7-.1 1-.1 4 0 6.5 4.5 6.5 4.5s-.5.9-1.4 1.9",
  chevronUp: "M4 10l4-4 4 4",
  chevronDown: "M4 6l4 4 4-4",
  chevronRight: "M6 4l4 4-4 4",
  close: "M4 4l8 8M12 4l-8 8",
  copy: "M5.5 5.5h7v8h-7zM3.5 10.5v-8h7",
  more: "M3.5 8h.01M8 8h.01M12.5 8h.01",
  layout: "M2 3h12v10H2zM8 3v10",
  compare: "M5 2v12M11 2v12M2 5h3M11 11h3M8 5l-3 0M8 11h3",
  plus: "M8 3v10M3 8h10",
  minus: "M3 8h10",
  reset: "M2.5 8a5.5 5.5 0 1 0 1.6-3.9M2.5 2.5v2.5h2.5",
  arrowLeft: "M13 8H3M7 4L3 8l4 4",
  history: "M2.5 8a5.5 5.5 0 1 0 1.6-3.9M2.5 2.5v2.5h2.5M8 5v3l2 1.5",
  keyboard: "M1.5 4h13v8h-13zM4 6.5h.01M6.5 6.5h.01M9 6.5h.01M11.5 6.5h.01M5 9.5h6",
  check: "M3 8.5l3 3 7-7",
  alert: "M8 1.75a6.25 6.25 0 1 0 0 12.5 6.25 6.25 0 0 0 0-12.5zM8 4.75v3.75M8 11.25h.01",
  open: "M9 2.5h4.5V7M13.5 2.5L7.5 8.5M12 9.5v4H2.5V4h4",
  moon: "M13.5 9.5A5.5 5.5 0 0 1 6.5 2.5a5.5 5.5 0 1 0 7 7z",
  sun: "M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM8 1v1.5M8 13.5V15M1 8h1.5M13.5 8H15M3 3l1 1M12 12l1 1M3 13l1-1M12 4l1-1",
  trash: "M2.5 4h11M6 4V2.5h4V4M4 4l.7 9.5h6.6L12 4",
  wand: "M3 13L11 5M10 2v2M13 5h-2M12.5 2.5l-1 1M3.5 3.5h.01M13 9h.01",
  viewFormatted: "M2 3h12M5 6.5h9M5 10h9M2 13.5h12",
  viewSmart: "M2 3h12M5 6.5h6M5 10h9M2 13.5h8",
  viewMinified: "M2 5h12M2 8h12M2 11h12",
  viewOriginal: "M3.5 1.5h6l3 3v10h-9zM9.5 1.5v3h3M5.5 8h5M5.5 11h5",
  sort: "M4 3v10M2 11l2 2 2-2M9 3.5h5M9 7.5h3.5M9 11.5h2",
  expandAll: "M4 6l4-4 4 4M4 10l4 4 4-4",
  collapseAll: "M4 2l4 4 4-4M4 14l4-4 4 4",
  minimal: "M2 6V2h4M14 6V2h-4M2 10v4h4M14 10v4h-4",
  replace: "M2.5 5h8.5M8.5 2.5L11 5 8.5 7.5M13.5 11H5M7.5 8.5L5 11l2.5 2.5",
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, ...props }: { name: IconName } & SVGProps<SVGSVGElement>) {
  return (
    <svg className="icon" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false" {...props}>
      <path d={PATHS[name]} />
    </svg>
  );
}

/** "Aa" drawn as text: clearer than any glyph for match case. */
export function CaseIcon() {
  return <span className="icon icon--text" aria-hidden="true">Aa</span>;
}
