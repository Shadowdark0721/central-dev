import type { HTMLAttributes, ReactNode } from "react";

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  heading?: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  elevated?: boolean;
  tight?: boolean;
  glass?: boolean;
  children?: ReactNode;
  footer?: ReactNode;
}

export function Card({
  heading,
  subtitle,
  actions,
  elevated = false,
  tight = false,
  glass = true,
  className = "",
  children,
  footer,
  ...rest
}: CardProps) {
  const base = [
    "card",
    glass ? "liquid-glass" : "",
    elevated ? "card--elevated" : "",
    tight ? "card--tight" : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");
  return (
    <div className={base} {...rest}>
      {(heading || actions) && (
        <div className="card-header">
          <div>
            {heading && <div className="card-title">{heading}</div>}
            {subtitle && <div className="card-subtitle">{subtitle}</div>}
          </div>
          {actions && <div className="app-row">{actions}</div>}
        </div>
      )}
      {children && <div className="card-body">{children}</div>}
      {footer && <div className="card-footer">{footer}</div>}
    </div>
  );
}
