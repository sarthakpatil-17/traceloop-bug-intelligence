import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Bug, Plus, Search, ChevronLeft, ChevronRight } from 'lucide-react';
import { bugService } from '../services/bugService';
import { projectService } from '../services/projectService';
import { userService } from '../services/userService';
import { useDebounce } from '../hooks/useDebounce';
import { Button } from '../components/common/Button';
import { Badge } from '../components/common/Badge';
import { EmptyState } from '../components/common/EmptyState';
import { ErrorBanner } from '../components/common/ErrorBanner';
import { CardSkeleton } from '../components/common/Skeleton';
import {
  BUG_PRIORITIES,
  BUG_SEVERITIES,
  BUG_STATUSES,
  PRIORITY_BADGE_STYLES,
  SEVERITY_BADGE_STYLES,
  STATUS_BADGE_STYLES,
} from '../utils/constants';
import { formatRelativeTime, getErrorMessage } from '../utils/formatters';

export default function BugsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [bugs, setBugs] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0 });
  const [projects, setProjects] = useState([]);
  const [users, setUsers] = useState([]);

  const [search, setSearch] = useState(searchParams.get('search') || '');
  const debouncedSearch = useDebounce(search, 300);

  const [filters, setFilters] = useState({
    project: searchParams.get('project') || '',
    status: searchParams.get('status') || '',
    severity: searchParams.get('severity') || '',
    priority: searchParams.get('priority') || '',
    assignee: searchParams.get('assignee') || '',
    sortBy: searchParams.get('sortBy') || 'createdAt',
    sortOrder: searchParams.get('sortOrder') || 'desc',
    page: Number(searchParams.get('page')) || 1,
  });

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([projectService.list({ limit: 50 }), userService.list()])
      .then(([projRes, usersList]) => {
        setProjects(projRes.projects || []);
        setUsers(usersList || []);
      })
      .catch(() => {});
  }, []);

  const loadBugs = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = {
        search: debouncedSearch || undefined,
        project: filters.project || undefined,
        status: filters.status || undefined,
        severity: filters.severity || undefined,
        priority: filters.priority || undefined,
        assignee: filters.assignee || undefined,
        sortBy: filters.sortBy,
        sortOrder: filters.sortOrder,
        page: filters.page,
        limit: 12,
      };
      const res = await bugService.list(params);
      setBugs(res.bugs || []);
      setPagination(res.pagination || { page: 1, pages: 1, total: 0 });
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to fetch bugs'));
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, filters]);

  useEffect(() => {
    loadBugs();
  }, [loadBugs]);

  const updateFilter = (key, value) => {
    setFilters((prev) => {
      const next = { ...prev, [key]: value, page: key === 'page' ? value : 1 };
      const params = {};
      Object.entries(next).forEach(([k, v]) => {
        if (v) params[k] = String(v);
      });
      if (search) params.search = search;
      setSearchParams(params, { replace: true });
      return next;
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Bug Tracker
          </h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            {pagination.total} issue(s) across your accessible projects
          </p>
        </div>
        <Link to="/bugs/new">
          <Button>
            <Plus className="h-4 w-4" />
            Report Bug
          </Button>
        </Link>
      </div>

      <div className="tl-card p-4 space-y-3">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-6">
          <div className="relative md:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setFilters((prev) => ({ ...prev, page: 1 }));
              }}
              placeholder="Search bug ID, title, or description..."
              className="tl-input pl-9"
            />
          </div>

          <select
            value={filters.project}
            onChange={(e) => updateFilter('project', e.target.value)}
            className="tl-input"
            aria-label="Filter by project"
          >
            <option value="">All Projects</option>
            {projects.map((p) => (
              <option key={p._id} value={p._id}>
                {p.key} · {p.name}
              </option>
            ))}
          </select>

          <select
            value={filters.status}
            onChange={(e) => updateFilter('status', e.target.value)}
            className="tl-input"
            aria-label="Filter by status"
          >
            <option value="">All Statuses</option>
            {BUG_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          <select
            value={filters.severity}
            onChange={(e) => updateFilter('severity', e.target.value)}
            className="tl-input"
            aria-label="Filter by severity"
          >
            <option value="">All Severities</option>
            {BUG_SEVERITIES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          <select
            value={filters.priority}
            onChange={(e) => updateFilter('priority', e.target.value)}
            className="tl-input"
            aria-label="Filter by priority"
          >
            <option value="">All Priorities</option>
            {BUG_PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={filters.assignee}
              onChange={(e) => updateFilter('assignee', e.target.value)}
              className="tl-input w-48 text-xs"
              aria-label="Filter by assignee"
            >
              <option value="">Any Assignee</option>
              <option value="unassigned">Unassigned</option>
              {users.map((u) => (
                <option key={u._id} value={u._id}>
                  {u.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <span className="text-slate-500 dark:text-slate-400">Sort by</span>
            <select
              value={`${filters.sortBy}:${filters.sortOrder}`}
              onChange={(e) => {
                const [sortBy, sortOrder] = e.target.value.split(':');
                setFilters((prev) => ({ ...prev, sortBy, sortOrder, page: 1 }));
              }}
              className="tl-input w-44 text-xs"
              aria-label="Sort bugs"
            >
              <option value="createdAt:desc">Newest Created</option>
              <option value="createdAt:asc">Oldest Created</option>
              <option value="priority:desc">Highest Priority</option>
              <option value="severity:desc">Highest Severity</option>
              <option value="updatedAt:desc">Recently Updated</option>
            </select>
          </div>
        </div>
      </div>

      <ErrorBanner message={error} onRetry={loadBugs} />

      {loading ? (
        <CardSkeleton rows={6} />
      ) : bugs.length === 0 ? (
        <EmptyState
          icon={Bug}
          title="No matching bugs found"
          description="Adjust your filters or report a new bug to start tracking."
          action={
            <Link to="/bugs/new">
              <Button size="sm">Report Bug</Button>
            </Link>
          }
        />
      ) : (
        <div className="tl-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3">Key</th>
                  <th className="px-4 py-3">Title</th>
                  <th className="px-4 py-3">Severity</th>
                  <th className="px-4 py-3">Priority</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Assignee</th>
                  <th className="px-4 py-3 text-right">Created</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {bugs.map((bug) => (
                  <tr
                    key={bug._id}
                    className="transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                  >
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                      <Link to={`/bugs/${bug._id}`} className="hover:underline">
                        {bug.bugKey}
                      </Link>
                    </td>
                    <td className="max-w-xs px-4 py-3">
                      <Link
                        to={`/bugs/${bug._id}`}
                        className="block truncate font-medium text-slate-900 hover:text-indigo-600 dark:text-slate-100 dark:hover:text-indigo-400"
                      >
                        {bug.title}
                      </Link>
                      <span className="text-xs text-slate-400">{bug.project?.name}</span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <Badge styleClass={SEVERITY_BADGE_STYLES[bug.severity]}>{bug.severity}</Badge>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <Badge styleClass={PRIORITY_BADGE_STYLES[bug.priority]}>{bug.priority}</Badge>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <Badge styleClass={STATUS_BADGE_STYLES[bug.status]}>{bug.status}</Badge>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                      {bug.assignee?.name || <span className="text-slate-400">Unassigned</span>}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right text-xs text-slate-400">
                      {formatRelativeTime(bug.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {pagination.pages > 1 && (
            <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
              <span>
                Page {pagination.page} of {pagination.pages} ({pagination.total} total)
              </span>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={pagination.page <= 1}
                  onClick={() => updateFilter('page', pagination.page - 1)}
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  Prev
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={pagination.page >= pagination.pages}
                  onClick={() => updateFilter('page', pagination.page + 1)}
                >
                  Next
                  <ChevronRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
