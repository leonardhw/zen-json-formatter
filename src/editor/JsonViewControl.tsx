import type { JsonDocumentView } from "../json/documentState";

const VIEW_LABELS: Record<JsonDocumentView, string> = {
  original: "Original",
  formatted: "Formatted",
  minified: "Minified",
};

export interface JsonViewControlProps {
  label?: string;
  view: JsonDocumentView;
  onSelect: (view: JsonDocumentView) => void;
}

export function JsonViewControl({ label = "JSON view", view, onSelect }: JsonViewControlProps) {
  return (
    <div className="json-view-control" role="group" aria-label={label}>
      {(["formatted", "minified", "original"] as const).map((option) => (
        <button
          key={option}
          aria-pressed={view === option}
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
