import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  FolderKanban,
  Bug,
  AlertCircle,
  Clock,
  CheckCircle2,
  Flame,
  Plus,
  Activity,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { analyticsService } from '../services/analyticsService';
import { StatCard } from '../components/dashboard/StatCard';
import { Badge } from '../components/common/Badge';
import { Button } from '../components/common/Button';
import { CardSkeleton, Skeleton } from '../components/common/Skeleton';
import { ErrorBanner } from '../components/common/ErrorBanner';
import { EmptyState } from '../components/common/EmptyState';
import { SEVERITY_BADGE_STYLES, STATUS_BADGE_STYLES } from '../utils/constants';
import { formatRelativeTime, getErrorMessage } from '../utils/formatters';

const STATUS_COLORS = {
  Open: '#3b82f6',
  'In Progress': '#6366f1',
  'In Review': '#8b5cf6',
  Resolved: '#10b981',
  Closed: '#64748b',
  Reopened: '#f43f5e',
};

const SEVERITY_COLORS = {
  Critical: '#f43f5e',
  High: '#f97316',
  Medium: '#f59e0b',
  Low: '#64748b',
};

export default function DashboardPage() {
  const [data, setData] = useState(null);
  const [activities, setActivities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [dash, recentActs] = await Promise.all([
        analyticsService.getDashboard(),
        analyticsService.getRecentActivities(8),
      ]);
      setData(dash);
      setActivities(recentActs);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load dashboard metrics'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          {Array.from({ length: 6 }).map((_, idx) => (
            <Skeleton key={idx} className="h-24 w-full" />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <CardSkeleton rows={4} />
          <CardSkeleton rows={4} />
        </div>
      </div>
    );
  }

  if (error) {
    return <ErrorBanner message={error} onRetry={loadDashboard} />;
  }

  const summary = data?.summary || {};
  const resolution = data?.resolutionStats || {};
  const nonZeroStatuses = (data?.byStatus || []).filter((item) => item.count > 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Engineering Overview
          </h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            Real-time bug intelligence across your accessible projects
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link to="/kanban">
            <Button variant="secondary" size="md">
              Open Kanban
            </Button>
          </Link>
          <Link to="/bugs/new">
            <Button size="md">
              <Plus className="h-4 w-4" />
              Report Bug
            </Button>
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <StatCard
          label="Total Projects"
          value={summary.totalProjects ?? 0}
          icon={FolderKanban}
          accentClass="bg-indigo-500/10 text-indigo-500"
        />
        <StatCard
          label="Total Bugs"
          value={summary.totalBugs ?? 0}
          icon={Bug}
          accentClass="bg-slate-500/10 text-slate-500 dark:text-slate-300"
        />
        <StatCard
          label="Open / Reopened"
          value={summary.openBugs ?? 0}
          icon={AlertCircle}
          accentClass="bg-blue-500/10 text-blue-500"
        />
        <StatCard
          label="In Progress"
          value={summary.inProgressBugs ?? 0}
          icon={Clock}
          accentClass="bg-violet-500/10 text-violet-500"
        />
        <StatCard
          label="Resolved / Closed"
          value={summary.resolvedBugs ?? 0}
          icon={CheckCircle2}
          accentClass="bg-emerald-500/10 text-emerald-500"
          subtext={`${resolution.resolutionRatePercent ?? 0}% rate`}
        />
        <StatCard
          label="Critical Bugs"
          value={summary.criticalBugs ?? 0}
          icon={Flame}
          accentClass="bg-rose-500/10 text-rose-500"
          subtext={`${resolution.avgResolutionTimeHours ?? 0}h avg`}
        />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="tl-card p-5">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Bugs by Severity
          </h2>
          <p className="mb-4 text-xs text-slate-500 dark:text-slate-400">
            Active and historical distribution across severity tiers
          </p>
          {summary.totalBugs === 0 ? (
            <EmptyState
              icon={Bug}
              title="No bug data yet"
              description="Report a bug in any project to visualize severity trends."
            />
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data?.bySeverity || []}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.25} />
                  <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#94a3b8' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#94a3b8' }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0f172a',
                      borderColor: '#1e293b',
                      borderRadius: '8px',
                      color: '#f8fafc',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                    {(data?.bySeverity || []).map((entry) => (
                      <Cell key={entry.name} fill={SEVERITY_COLORS[entry.name] || '#6366f1'} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="tl-card p-5">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Bugs by Status
          </h2>
          <p className="mb-4 text-xs text-slate-500 dark:text-slate-400">
            Resolution rate: {resolution.resolutionRatePercent ?? 0}% · Avg resolution:{' '}
            {resolution.avgResolutionTimeHours ?? 0} hrs
          </p>
          {nonZeroStatuses.length === 0 ? (
            <EmptyState
              icon={CheckCircle2}
              title="No status breakdown yet"
              description="Status proportions will appear once bugs are reported."
            />
          ) : (
            <div className="flex flex-col items-center gap-4 sm:flex-row">
              <div className="h-56 w-full sm:w-1/2">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={nonZeroStatuses}
                      dataKey="count"
                      nameKey="name"
                      innerRadius={52}
                      outerRadius={82}
                      paddingAngle={3}
                    >
                      {nonZeroStatuses.map((entry) => (
                        <Cell key={entry.name} fill={STATUS_COLORS[entry.name] || '#6366f1'} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0f172a',
                        borderColor: '#1e293b',
                        borderRadius: '8px',
                        color: '#f8fafc',
                        fontSize: '12px',
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="grid w-full grid-cols-2 gap-2 sm:w-1/2 sm:grid-cols-1">
                {(data?.byStatus || []).map((item) => (
                  <div
                    key={item.name}
                    className="flex items-center justify-between rounded-lg border border-slate-100 px-3 py-1.5 text-xs dark:border-slate-800"
                  >
                    <span className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: STATUS_COLORS[item.name] || '#6366f1' }}
                      />
                      {item.name}
                    </span>
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {item.count}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="tl-card p-5 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Recently Reported &amp; Updated Bugs
            </h2>
            <Link
              to="/bugs"
              className="text-xs font-medium text-indigo-600 hover:text-indigo-500 dark:text-indigo-400"
            >
              View all bugs →
            </Link>
          </div>
          {(data?.recentBugs || []).length === 0 ? (
            <EmptyState
              icon={Bug}
              title="No bugs reported yet"
              description="Submit your first bug report to start tracking issues."
              action={
                <Link to="/bugs/new">
                  <Button size="sm">Report Bug</Button>
                </Link>
              }
            />
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {(data?.recentBugs || []).map((bug) => (
                <Link
                  key={bug._id}
                  to={`/bugs/${bug._id}`}
                  className="flex flex-wrap items-center justify-between gap-3 py-3 transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                        {bug.bugKey}
                      </span>
                      <span className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                        {bug.title}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      {bug.project?.name} · Reported {formatRelativeTime(bug.createdAt)}
                      {bug.assignee?.name ? ` · Assigned to ${bug.assignee.name}` : ' · Unassigned'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge styleClass={SEVERITY_BADGE_STYLES[bug.severity]}>{bug.severity}</Badge>
                    <Badge styleClass={STATUS_BADGE_STYLES[bug.status]}>{bug.status}</Badge>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>

        <div className="tl-card p-5">
          <div className="mb-4 flex items-center gap-2">
            <Activity className="h-4 w-4 text-indigo-500" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Recent Activity
            </h2>
          </div>
          {activities.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              No recent activity recorded yet.
            </p>
          ) : (
            <div className="space-y-3">
              {activities.map((act) => (
                <div
                  key={act._id}
                  className="border-l-2 border-slate-200 pl-3 text-xs dark:border-slate-800"
                >
                  <p className="text-slate-800 dark:text-slate-200">{act.description}</p>
                  <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                    {act.actor?.name || 'System'} · {formatRelativeTime(act.createdAt)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
