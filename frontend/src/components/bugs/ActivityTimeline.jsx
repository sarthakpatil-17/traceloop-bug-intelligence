import { History } from 'lucide-react';
import { formatDateTime } from '../../utils/formatters';

export function ActivityTimeline({ activities }) {
  return (
    <div className="tl-card p-5 space-y-4">
      <div className="flex items-center gap-2">
        <History className="h-4 w-4 text-indigo-500" />
        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          Activity Timeline ({activities.length})
        </h2>
      </div>

      {activities.length === 0 ? (
        <p className="text-xs text-slate-500 dark:text-slate-400">No activity events yet.</p>
      ) : (
        <ol className="relative space-y-4 border-l border-slate-200 pl-4 dark:border-slate-800">
          {activities.map((item) => (
            <li key={item._id} className="relative">
              <span className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-indigo-500 dark:border-slate-900" />
              <p className="text-xs font-medium text-slate-800 dark:text-slate-200">
                {item.description}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                {item.actor?.name || 'System'} · {formatDateTime(item.createdAt)}
              </p>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
