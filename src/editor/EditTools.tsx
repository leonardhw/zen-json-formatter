import { Icon } from "../ui/icons";
import { OverflowMenu } from "../ui/OverflowMenu";
import type { JsonEditorHandle } from "./JsonEditor";

export interface EditToolsProps {
  /** Names the controls for assistive tech: "Pane 1", "Popup". */
  name: string;
  editor: () => JsonEditorHandle | null;
  disabled?: boolean;
  onSort: (direction: "asc" | "desc") => void;
}

/** Sort / expand all / collapse all, next to Find (jsoneditoronline's toolbar has the same trio). */
export function EditTools({ name, editor, disabled, onSort }: EditToolsProps) {
  return (
    <div className="edit-tools" role="group" aria-label={`${name} edit tools`}>
      <OverflowMenu
        label={`Sort keys in ${name}`}
        trigger={{ icon: "sort" }}
        title="Sort keys"
        disabled={disabled}
        items={[
          { label: "Sort keys A → Z", icon: "sort", onSelect: () => onSort("asc") },
          { label: "Sort keys Z → A", icon: "sort", onSelect: () => onSort("desc") },
        ]}
      />
      <button className="icon-button" type="button" aria-label="Expand all" title="Expand all"
        disabled={disabled} onClick={() => editor()?.unfoldAll()}>
        <Icon name="expandAll" />
      </button>
      <button className="icon-button" type="button" aria-label="Collapse all" title="Collapse all"
        disabled={disabled} onClick={() => editor()?.foldAll()}>
        <Icon name="collapseAll" />
      </button>
    </div>
  );
}
