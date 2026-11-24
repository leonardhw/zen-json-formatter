export interface SwitchProps {
  checked: boolean;
  label: string;
  autoFocus?: boolean;
  onChange: (checked: boolean) => void;
}

/** On/off switch (32 × 18, accent when on) with its visible label on the left. */
export function Switch({ checked, label, autoFocus, onChange }: SwitchProps) {
  return (
    <button
      className="switch"
      type="button"
      role="switch"
      aria-checked={checked}
      autoFocus={autoFocus}
      onClick={() => onChange(!checked)}
    >
      <span className="switch__label">{label}</span>
      <span className="switch__track" aria-hidden="true"><span className="switch__knob" /></span>
    </button>
  );
}
