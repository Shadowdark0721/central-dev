interface ToggleProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  hint?: string;
}

export function Toggle({ checked, onChange, label, hint }: ToggleProps) {
  return (
    <button
      type="button"
      className={`check-toggle check-toggle--block${checked ? " check-toggle--on" : ""}`}
      aria-pressed={checked}
      onClick={() => onChange(!checked)}
      title={hint}
    >
      <span className="check-toggle__mark" aria-hidden="true" />
      <span>{label}</span>
    </button>
  );
}