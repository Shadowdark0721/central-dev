import { MESSAGE_PLACEHOLDERS } from "@central-dev/shared";

interface VariableToolbarProps {
  onInsert: (placeholder: string) => void;
}

export function VariableToolbar({ onInsert }: VariableToolbarProps) {
  return (
    <div className="app-row" style={{ gap: 6, flexWrap: "wrap" }}>
      {MESSAGE_PLACEHOLDERS.map((placeholder) => (
        <button
          key={placeholder}
          type="button"
          className="chip chip--accent"
          onClick={() => onInsert(placeholder)}
          title={`Insertar ${placeholder}`}
        >
          {placeholder}
        </button>
      ))}
    </div>
  );
}