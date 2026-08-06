interface SpinnerProps {
  size?: number;
  className?: string;
  label?: string;
}

export function Spinner({ size = 28, className = "", label = "Cargando" }: SpinnerProps) {
  return (
    <div
      role="status"
      aria-label={label}
      className={`flex items-center justify-center py-10 ${className}`}
    >
      <span
        aria-hidden
        style={{
          width: size,
          height: size,
          borderRadius: "50%",
          border: "2px solid rgba(255, 255, 255, 0.12)",
          borderTopColor: "var(--accent)",
          boxShadow: "var(--accent-glow)",
          animation: "btn-spin 720ms linear infinite",
          display: "inline-block",
        }}
      />
    </div>
  );
}
