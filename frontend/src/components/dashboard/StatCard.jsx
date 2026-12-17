export function StatCard({ label, value, icon: Icon, accentClass = 'text-indigo-500 bg-indigo-500/10', subtext }) {
  return (
    <div className="tl-card p-4">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-slate-500 dark:text-slate-400">{label}</span>
        {Icon && (
          <span className={`flex h-8 w-8 items-center justify-center rounded-lg ${accentClass}`}>
            <Icon className="h-4 w-4" />
          </span>
        )}
      </div>
      <div className="mt-2 flex items-baseline justify-between gap-2">
        <span className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
          {value}
        </span>
        {subtext && (
          <span className="text-xs text-slate-500 dark:text-slate-400">{subtext}</span>
        )}
      </div>
    </div>
  );
}
