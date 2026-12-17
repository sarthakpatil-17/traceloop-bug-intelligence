export function Badge({ children, styleClass = '', className = '' }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-medium ${styleClass} ${className}`}
    >
      {children}
    </span>
  );
}
