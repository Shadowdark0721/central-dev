import type { ButtonHTMLAttributes, ReactNode } from "react";

type Variant = "primary" | "ghost" | "danger";
type Size = "sm" | "md" | "lg";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  iconLeft?: ReactNode;
  iconRight?: ReactNode;
}

export function Button({
  variant = "ghost",
  size = "md",
  loading = false,
  iconLeft,
  iconRight,
  className = "",
  children,
  disabled,
  type = "button",
  ...rest
}: ButtonProps) {
  const variantClass = `btn--${variant}`;
  const sizeClass = size === "md" ? "" : `btn--${size}`;
  const loadingClass = loading ? "btn--loading" : "";
  const classes = ["btn", variantClass, sizeClass, loadingClass, className]
    .filter(Boolean)
    .join(" ");
  return (
    <button
      type={type}
      className={classes}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {iconLeft}
      <span>{children}</span>
      {iconRight}
    </button>
  );
}
