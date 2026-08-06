import type { HTMLAttributes, ReactNode } from "react";

interface CardProps extends Omit<HTMLAttributes<HTMLDivElement>, "title"> {
  title?: ReactNode;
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
  title,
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
  const resolvedHeading = heading ?? title;
  const base = [
    "card",
    glass ? "liquid-glass liquid-glass--before" : "",
    elevated ? "card--elevated" : "",
    tight ? "card--tight" : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");
  return (
    <div className={base} {...rest}>
      {(resolvedHeading || actions) && (
        <div className="card-header">
          <div>
            {resolvedHeading && <div className="card-title">{resolvedHeading}</div>}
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
