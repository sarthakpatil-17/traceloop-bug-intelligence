import { Link } from 'react-router-dom';
import { Sparkles, ExternalLink, Info } from 'lucide-react';
import { Badge } from '../common/Badge';
import { SEVERITY_BADGE_STYLES, STATUS_BADGE_STYLES } from '../../utils/constants';

export function DuplicateMatchesPanel({ matches, checking, hasChecked, threshold }) {
  if (checking) {
    return (
      <div className="rounded-xl border border-indigo-500/25 bg-indigo-500/5 p-4 text-xs text-slate-600 dark:text-slate-300">
        Checking existing open bugs for text similarity...
      </div>
    );
  }

  if (!hasChecked) {
    return (
      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900/50 dark:text-slate-400">
        <div className="flex items-center gap-2 font-medium text-slate-700 dark:text-slate-300">
          <Info className="h-4 w-4 text-indigo-500" />
          Duplicate Detection Ready
        </div>
        <p className="mt-1 leading-relaxed">
          Select a project and enter a bug title and description to check for potentially similar
          open issues using Jaccard token similarity.
        </p>
      </div>
    );
  }

  if (!matches || matches.length === 0) {
    return (
      <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-4 text-xs text-emerald-700 dark:text-emerald-300">
        No similar open bugs exceeded the {Math.round((threshold || 0.25) * 100)}% text-similarity
        threshold. Looks like a new issue!
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-amber-500/35 bg-amber-500/5 p-4 space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 shrink-0 text-amber-500" />
          <div>
            <h3 className="text-xs font-semibold text-amber-800 dark:text-amber-300">
              Possible Similar Bugs (Suggestions — Not Confirmed Duplicates)
            </h3>
            <p className="text-[11px] text-amber-700/80 dark:text-amber-400/80">
              Review these open issues before submitting. You can still submit if this bug is
              distinct.
            </p>
          </div>
        </div>
      </div>

      <div className="space-y-2">
        {matches.map((match) => (
          <div
            key={match._id}
            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/20 bg-white px-3 py-2 dark:bg-slate-900"
          >
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                  {match.bugKey}
                </span>
                <span className="truncate text-xs font-medium text-slate-900 dark:text-slate-100">
                  {match.title}
                </span>
              </div>
              <div className="mt-1 flex items-center gap-1.5">
                <Badge styleClass={SEVERITY_BADGE_STYLES[match.severity]}>{match.severity}</Badge>
                <Badge styleClass={STATUS_BADGE_STYLES[match.status]}>{match.status}</Badge>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="rounded-md bg-amber-500/15 px-2 py-0.5 text-xs font-semibold text-amber-700 dark:text-amber-300">
                {match.similarityPercent}% match
              </span>
              <Link
                to={`/bugs/${match._id}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Inspect <ExternalLink className="h-3 w-3" />
              </Link>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
