import {
  Children,
  isValidElement,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type SelectHTMLAttributes,
} from "react";

type OptionData = {
  value: string;
  label: string;
  disabled?: boolean;
};

function collectOptions(children: ReactNode): OptionData[] {
  const options: OptionData[] = [];
  Children.forEach(children, (child) => {
    if (!isValidElement(child)) return;
    if (child.type !== "option") return;
    const props = child.props as {
      value?: string | number;
      disabled?: boolean;
      children?: ReactNode;
    };
    options.push({
      value: String(props.value ?? ""),
      label: String(props.children ?? ""),
      disabled: Boolean(props.disabled),
    });
  });
  return options;
}

export function Select({
  children,
  className = "",
  value,
  defaultValue,
  onChange,
  disabled,
  style,
  id,
  name,
  required,
  "aria-label": ariaLabel,
}: SelectHTMLAttributes<HTMLSelectElement>) {
  const options = useMemo(() => collectOptions(children), [children]);
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const controlled = value !== undefined;
  const [internal, setInternal] = useState(
    String(defaultValue ?? options[0]?.value ?? ""),
  );
  const current = String(controlled ? value : internal);
  const selected =
    options.find((option) => option.value === current) ?? options[0] ?? null;

  useEffect(() => {
    const onDoc = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  const pick = (next: string) => {
    if (!controlled) setInternal(next);
    if (onChange) {
      const event = {
        target: { value: next, name: name ?? "" },
        currentTarget: { value: next, name: name ?? "" },
      } as unknown as React.ChangeEvent<HTMLSelectElement>;
      onChange(event);
    }
    setOpen(false);
  };

  return (
    <div
      ref={rootRef}
      className={`select-menu${open ? " select-menu--open" : ""}${className ? ` ${className}` : ""}`}
      style={style}
    >
      {name ? (
        <input type="hidden" name={name} value={current} required={required} />
      ) : null}
      <button
        type="button"
        id={id}
        className="select-menu__trigger"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={() => {
          if (!disabled) setOpen((prev) => !prev);
        }}
      >
        <span className="select-menu__value">{selected?.label ?? ""}</span>
        <span className="select-menu__chevron" aria-hidden="true" />
      </button>
      {open ? (
        <div className="select-menu__panel" role="listbox">
          {options.map((option) => (
            <button
              key={`${option.value}:${option.label}`}
              type="button"
              role="option"
              aria-selected={option.value === current}
              disabled={option.disabled}
              className={`select-menu__option${
                option.value === current ? " select-menu__option--selected" : ""
              }`}
              onClick={() => pick(option.value)}
            >
              {option.label}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
