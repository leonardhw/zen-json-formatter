import type { JsonDocumentView } from "../json/documentState";
import { Icon, type IconName } from "../ui/icons";

const VIEW_LABELS: Record<JsonDocumentView, string> = {
  original: "Original",
  formatted: "Formatted",
  smart: "Smart",
  minified: "Minified",
};

const VIEW_ICONS: Record<JsonDocumentView, IconName> = {
  original: "viewOriginal",
  formatted: "viewFormatted",
  smart: "viewSmart",
  minified: "viewMinified",
};

const VIEW_HINTS: Record<JsonDocumentView, string> = {
  original: "Original: the text as pasted",
  formatted: "Formatted: indent every level",
  smart: "Smart: keep small objects and arrays on one line",
  minified: "Minified: remove all whitespace",
};

export interface JsonViewControlProps {
  label?: string;
  view: JsonDocumentView;
  onSelect: (view: JsonDocumentView) => void;
}

export function JsonViewControl({ label = "JSON view", view, onSelect }: JsonViewControlProps) {
  return (
    <div className="json-view-control" role="group" aria-label={label}>
      {(["formatted", "smart", "minified", "original"] as const).map((option) => (
        <button
          key={option}
          aria-pressed={view === option}
          title={VIEW_HINTS[option]}
          aria-label={VIEW_LABELS[option]}
          className="json-view-control__button"
          type="button"
          onClick={() => onSelect(option)}
        >
          <Icon name={VIEW_ICONS[option]} />
        </button>
      ))}
    </div>
  );
}
