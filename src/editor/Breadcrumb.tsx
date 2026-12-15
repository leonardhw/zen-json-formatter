import { useLayoutEffect, useRef } from "react";
import { formatJsonPath, type JsonPathSegment } from "../json/jsonPath";
import { Icon } from "../ui/icons";

export interface BreadcrumbProps {
  path: JsonPathSegment[];
  onCopyPath: (path: string) => void;
}

/** The cursor's JSON path above the editor. Clicking a segment copies the path up to it. */
export function Breadcrumb({ path, onCopyPath }: BreadcrumbProps) {
  const segments: { label: string; path: JsonPathSegment[] }[] = [
    { label: "$", path: [] },
    ...path.map((segment, index) => ({ label: String(segment), path: path.slice(0, index + 1) })),
  ];
  const trail = useRef<HTMLOListElement>(null);
  // A long path scrolls sideways; the current (last) segment stays in view.
  useLayoutEffect(() => {
    if (trail.current) trail.current.scrollLeft = trail.current.scrollWidth;
  }, [path]);
  return (
    <nav className="breadcrumb" aria-label="JSON path">
      <ol ref={trail}>
        {segments.map((segment, index) => (
          <li key={index}>
            {index > 0 ? <Icon name="chevronRight" className="icon breadcrumb__sep" /> : null}
            <button
              className="breadcrumb__segment"
              type="button"
              aria-current={index === segments.length - 1 ? "location" : undefined}
              title={`Copy ${formatJsonPath(segment.path)}`}
              onClick={() => onCopyPath(formatJsonPath(segment.path))}
            >
              {segment.label}
            </button>
          </li>
        ))}
      </ol>
      <span className="breadcrumb__hint" aria-hidden="true">Click a segment to copy its path</span>
    </nav>
  );
}
