import type { JsonDocumentView } from "../json/documentState";

const VIEW_LABELS: Record<JsonDocumentView, string> = {
  original: "Original",
  formatted: "Formatted",
  smart: "Smart",
  minified: "Minified",
};

const VIEW_HINTS: Record<JsonDocumentView, string> = {
  original: "Show the text as pasted",
  formatted: "Indent every level",
  smart: "Indent, but keep small objects and arrays on one line",
  minified: "Remove all whitespace",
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
          className="json-view-control__button"
          type="button"
          onClick={() => onSelect(option)}
        >
          {VIEW_LABELS[option]}
        </button>
      ))}
    </div>
  );
}
