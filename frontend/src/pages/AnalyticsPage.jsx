import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BarChart3, Clock, CheckCircle2, Bug } from 'lucide-react';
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
import { CardSkeleton, Skeleton } from '../components/common/Skeleton';
import { ErrorBanner } from '../components/common/ErrorBanner';
import { EmptyState } from '../components/common/EmptyState';
import { SEVERITY_BADGE_STYLES, STATUS_BADGE_STYLES } from '../utils/constants';
import { formatRelativeTime, getErrorMessage } from '../utils/formatters';

const PALETTE = ['#6366f1', '#10b981', '#f59e0b', '#f43f5e', '#3b82f6', '#8b5cf6'];

export default function AnalyticsPage() {
  const [dashboard, setDashboard] = useState(null);
  const [bugStats, setBugStats] = useState(null);
  const [projStats, setProjStats] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [dash, bugs, projs] = await Promise.all([
        analyticsService.getDashboard(),
        analyticsService.getBugAnalytics(),
        analyticsService.getProjectAnalytics(),
      ]);
      setDashboard(dash);
      setBugStats(bugs);
      setProjStats(projs.projects || []);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load analytics'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <CardSkeleton rows={4} />
          <CardSkeleton rows={4} />
        </div>
      </div>
    );
  }

  if (error) {
    return <ErrorBanner message={error} onRetry={loadAnalytics} />;
  }

  const totalBugs = dashboard?.summary?.totalBugs ?? 0;
  const resolvedVsUnresolved = (bugStats?.resolvedVsUnresolved || []).filter((i) => i.count > 0);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
          <BarChart3 className="h-5 w-5 text-indigo-500" />
          Quality &amp; Resolution Analytics
        </h1>
        <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
          Live MongoDB aggregations across severity, developer workload, and resolution latency
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard
          label="Total Tracked Bugs"
          value={totalBugs}
          icon={Bug}
          accentClass="bg-indigo-500/10 text-indigo-500"
        />
        <StatCard
          label="Resolution Rate"
          value={`${dashboard?.resolutionStats?.resolutionRatePercent ?? 0}%`}
          icon={CheckCircle2}
          accentClass="bg-emerald-500/10 text-emerald-500"
          subtext={`${dashboard?.resolutionStats?.resolvedCount ?? 0} resolved`}
        />
        <StatCard
          label="Avg Resolution Time"
          value={`${bugStats?.avgResolutionTimeHours ?? 0} hrs`}
          icon={Clock}
          accentClass="bg-amber-500/10 text-amber-500"
          subtext="Mean (resolvedAt - createdAt)"
        />
      </div>

      {bugStats?.resolutionTimeDefinition && (
        <p className="rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
          <strong>Resolution Time Methodology:</strong> {bugStats.resolutionTimeDefinition}
        </p>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="tl-card p-5">
          <h2 className="mb-4 text-sm font-semibold text-slate-900 dark:text-slate-100">
            Bugs by Severity
          </h2>
          {totalBugs === 0 ? (
            <EmptyState icon={Bug} title="No bug data" description="No bugs recorded yet." />
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={bugStats?.bySeverity || []}>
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
                  <Bar dataKey="count" fill="#6366f1" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="tl-card p-5">
          <h2 className="mb-4 text-sm font-semibold text-slate-900 dark:text-slate-100">
            Bugs by Project
          </h2>
          {projStats.length === 0 ? (
            <EmptyState
              icon={BarChart3}
              title="No project metrics"
              description="Create or join a project to compare defect density."
            />
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={projStats}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.25} />
                  <XAxis dataKey="key" tick={{ fontSize: 12, fill: '#94a3b8' }} />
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
                  <Bar dataKey="openBugs" name="Open" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="resolvedBugs" name="Resolved" fill="#10b981" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="tl-card p-5">
          <h2 className="mb-4 text-sm font-semibold text-slate-900 dark:text-slate-100">
            Resolved vs Unresolved
          </h2>
          {resolvedVsUnresolved.length === 0 ? (
            <EmptyState icon={CheckCircle2} title="No data" description="No bugs available." />
          ) : (
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={resolvedVsUnresolved}
                    dataKey="count"
                    nameKey="name"
                    innerRadius={48}
                    outerRadius={78}
                    paddingAngle={4}
                  >
                    {resolvedVsUnresolved.map((entry, idx) => (
                      <Cell
                        key={entry.name}
                        fill={entry.name === 'Resolved' ? '#10b981' : PALETTE[idx % PALETTE.length]}
                      />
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
          )}
          <div className="mt-2 flex justify-center gap-4 text-xs">
            {(bugStats?.resolvedVsUnresolved || []).map((item) => (
              <span key={item.name} className="text-slate-600 dark:text-slate-300">
                {item.name}: <strong>{item.count}</strong>
              </span>
            ))}
          </div>
        </div>

        <div className="tl-card p-5 lg:col-span-2">
          <h2 className="mb-4 text-sm font-semibold text-slate-900 dark:text-slate-100">
            Developer Workload
          </h2>
          {(bugStats?.developerWorkload || []).length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              No bugs are currently assigned to developers.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 uppercase text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <tr>
                    <th className="py-2 pr-4">Developer</th>
                    <th className="py-2 px-3">Role</th>
                    <th className="py-2 px-3 text-right">Assigned</th>
                    <th className="py-2 px-3 text-right">Open</th>
                    <th className="py-2 pl-3 text-right">Resolved</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {(bugStats?.developerWorkload || []).map((dev) => (
                    <tr key={dev.developerId}>
                      <td className="py-2.5 pr-4 font-medium text-slate-900 dark:text-slate-100">
                        {dev.name}
                      </td>
                      <td className="py-2.5 px-3 text-slate-500 dark:text-slate-400">{dev.role}</td>
                      <td className="py-2.5 px-3 text-right font-semibold">{dev.totalAssigned}</td>
                      <td className="py-2.5 px-3 text-right text-blue-600 dark:text-blue-400">
                        {dev.openCount}
                      </td>
                      <td className="py-2.5 pl-3 text-right text-emerald-600 dark:text-emerald-400">
                        {dev.resolvedCount}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      <div className="tl-card p-5">
        <h2 className="mb-4 text-sm font-semibold text-slate-900 dark:text-slate-100">
          Recently Reported Bugs
        </h2>
        {(bugStats?.recentBugs || []).length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">No recent bug reports.</p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {(bugStats?.recentBugs || []).map((b) => (
              <Link
                key={b._id}
                to={`/bugs/${b._id}`}
                className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-mono font-semibold text-indigo-600 dark:text-indigo-400">
                    {b.bugKey}
                  </span>
                  <span className="truncate font-medium text-slate-900 dark:text-slate-100">
                    {b.title}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <Badge styleClass={SEVERITY_BADGE_STYLES[b.severity]}>{b.severity}</Badge>
                  <Badge styleClass={STATUS_BADGE_STYLES[b.status]}>{b.status}</Badge>
                  <span className="text-slate-400">{formatRelativeTime(b.createdAt)}</span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
