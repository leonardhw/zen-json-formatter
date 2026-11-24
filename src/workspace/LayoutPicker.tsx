import { OverflowMenu } from "../ui/OverflowMenu";
import { paneRects, presetsFor, type LayoutPreset, type LayoutPresetId } from "./paneLayout";

export interface LayoutPickerProps {
  paneCount: number;
  selected: LayoutPresetId;
  onSelect: (preset: LayoutPresetId) => void;
}

function Thumbnail({ preset }: { preset: LayoutPreset }) {
  return (
    <svg className="layout-thumbnail" viewBox="0 0 30 20" aria-hidden="true">
      {paneRects(preset).map((rect, index) => (
        <rect
          key={index}
          x={rect.x * 30 + 1}
          y={rect.y * 20 + 1}
          width={rect.width * 30 - 2}
          height={rect.height * 20 - 2}
          rx={1.5}
        />
      ))}
    </svg>
  );
}

/** "Layout" menu with the layouts for the current pane count; picking the current one resets its sizes. */
export function LayoutPicker({ paneCount, selected, onSelect }: LayoutPickerProps) {
  const presets = presetsFor(paneCount);
  return (
    <OverflowMenu
      label="Pane layout"
      trigger={{ icon: "layout", text: "Layout" }}
      disabled={presets.length < 2}
      title={presets.length < 2 ? "Add a pane to choose a layout" : "Pane layout"}
      items={presets.map((preset) => ({
        label: preset.label,
        graphic: <Thumbnail preset={preset} />,
        checked: preset.preset === selected,
        onSelect: () => onSelect(preset.preset),
      }))}
    />
  );
}
