export function previewText(text: string, length = 60): string {
  const collapsed = text.slice(0, length * 8).replace(/\s+/g, " ").trim();
  return collapsed.length > length ? `${collapsed.slice(0, length - 1)}…` : collapsed;
}

const startOfDay = (time: number) => new Date(time).setHours(0, 0, 0, 0);

/** "3 min ago", "5 h ago", then calendar days: "Yesterday", "Mon", "10 Nov". */
export function formatAge(savedAt: number, now: number): string {
  const minutes = Math.floor((now - savedAt) / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round((startOfDay(now) - startOfDay(savedAt)) / 86_400_000);
  if (days <= 1) return "Yesterday";
  const date = new Date(savedAt);
  if (days < 7) return date.toLocaleDateString("en-GB", { weekday: "short" });
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

export function formatSize(text: string): string {
  const bytes = new TextEncoder().encode(text).length;
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function isValidJson(text: string): boolean {
  if (text.trim() === "") return false;
  try {
    JSON.parse(text);
    return true;
  } catch {
    return false;
  }
}
