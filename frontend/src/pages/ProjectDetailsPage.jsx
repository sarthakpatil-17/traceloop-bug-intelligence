import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Plus, UserPlus, UserMinus, Bug } from 'lucide-react';
import { projectService } from '../services/projectService';
import { bugService } from '../services/bugService';
import { userService } from '../services/userService';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Button } from '../components/common/Button';
import { Badge } from '../components/common/Badge';
import { CardSkeleton } from '../components/common/Skeleton';
import { ErrorBanner } from '../components/common/ErrorBanner';
import { EmptyState } from '../components/common/EmptyState';
import {
  PROJECT_STATUS_STYLES,
  ROLE_BADGE_STYLES,
  SEVERITY_BADGE_STYLES,
  STATUS_BADGE_STYLES,
} from '../utils/constants';
import { formatDateTime, formatRelativeTime, getErrorMessage } from '../utils/formatters';

export default function ProjectDetailsPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const toast = useToast();
  const isAdmin = user?.role === 'Admin';

  const [project, setProject] = useState(null);
  const [bugs, setBugs] = useState([]);
  const [allUsers, setAllUsers] = useState([]);
  const [selectedUserId, setSelectedUserId] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [memberActionLoading, setMemberActionLoading] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [projData, bugsRes] = await Promise.all([
        projectService.getById(id),
        bugService.list({ project: id, limit: 15 }),
      ]);
      setProject(projData);
      setBugs(bugsRes.bugs || []);
      if (isAdmin) {
        const usersList = await userService.list();
        setAllUsers(usersList);
      }
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load project details'));
    } finally {
      setLoading(false);
    }
  }, [id, isAdmin]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const memberUserIds = new Set(
    (project?.members || []).map((m) => (m.user?._id || m.user)?.toString())
  );
  const availableUsers = allUsers.filter((u) => !memberUserIds.has(u._id));

  const handleAddMember = async (e) => {
    e.preventDefault();
    if (!selectedUserId) return;
    setMemberActionLoading(true);
    try {
      const updated = await projectService.addMember(id, selectedUserId);
      setProject((prev) => ({ ...updated, bugStats: prev?.bugStats }));
      setSelectedUserId('');
      toast.success('Member added to project');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Could not add member'));
    } finally {
      setMemberActionLoading(false);
    }
  };

  const handleRemoveMember = async (memberId) => {
    setMemberActionLoading(true);
    try {
      const updated = await projectService.removeMember(id, memberId);
      setProject((prev) => ({ ...updated, bugStats: prev?.bugStats }));
      toast.success('Member removed from project');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Could not remove member'));
    } finally {
      setMemberActionLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <CardSkeleton rows={3} />
        <CardSkeleton rows={4} />
      </div>
    );
  }

  if (error || !project) {
    return <ErrorBanner message={error || 'Project not found'} onRetry={loadData} />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link
            to="/projects"
            className="mb-2 inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Projects
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="rounded bg-indigo-500/10 px-2.5 py-0.5 font-mono text-xs font-semibold text-indigo-600 dark:text-indigo-400">
              {project.key}
            </span>
            <h1 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
              {project.name}
            </h1>
            <Badge styleClass={PROJECT_STATUS_STYLES[project.status]}>{project.status}</Badge>
          </div>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{project.description}</p>
        </div>

        <Link to={`/bugs/new?projectId=${project._id}`}>
          <Button>
            <Plus className="h-4 w-4" />
            Report Bug in {project.key}
          </Button>
        </Link>
      </div>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div className="tl-card p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Total Bugs</p>
          <p className="mt-1 text-2xl font-semibold text-slate-900 dark:text-slate-100">
            {project.bugStats?.totalBugs ?? 0}
          </p>
        </div>
        <div className="tl-card p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Open Bugs</p>
          <p className="mt-1 text-2xl font-semibold text-blue-600 dark:text-blue-400">
            {project.bugStats?.openBugs ?? 0}
          </p>
        </div>
        <div className="tl-card p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Critical Bugs</p>
          <p className="mt-1 text-2xl font-semibold text-rose-600 dark:text-rose-400">
            {project.bugStats?.criticalBugs ?? 0}
          </p>
        </div>
        <div className="tl-card p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Resolved</p>
          <p className="mt-1 text-2xl font-semibold text-emerald-600 dark:text-emerald-400">
            {project.bugStats?.resolvedBugs ?? 0}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="tl-card p-5 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Project Bugs
            </h2>
            <Link
              to={`/bugs?project=${project._id}`}
              className="text-xs font-medium text-indigo-600 hover:text-indigo-500 dark:text-indigo-400"
            >
              Filter in Bug Tracker →
            </Link>
          </div>
          {bugs.length === 0 ? (
            <EmptyState
              icon={Bug}
              title="No bugs in this project"
              description="Everything looks clean. Report an issue if you spot a regression."
            />
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {bugs.map((b) => (
                <Link
                  key={b._id}
                  to={`/bugs/${b._id}`}
                  className="flex flex-wrap items-center justify-between gap-2 py-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                        {b.bugKey}
                      </span>
                      <span className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                        {b.title}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      Updated {formatRelativeTime(b.updatedAt)} ·{' '}
                      {b.assignee?.name ? `Assigned to ${b.assignee.name}` : 'Unassigned'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge styleClass={SEVERITY_BADGE_STYLES[b.severity]}>{b.severity}</Badge>
                    <Badge styleClass={STATUS_BADGE_STYLES[b.status]}>{b.status}</Badge>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>

        <div className="tl-card p-5 space-y-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Team Members ({project.members?.length || 0})
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Owner: {project.owner?.name} · Created {formatDateTime(project.createdAt)}
            </p>
          </div>

          {isAdmin && (
            <form onSubmit={handleAddMember} className="flex gap-2">
              <select
                value={selectedUserId}
                onChange={(e) => setSelectedUserId(e.target.value)}
                className="tl-input flex-1 text-xs"
                aria-label="Select user to add"
              >
                <option value="">Select team member...</option>
                {availableUsers.map((u) => (
                  <option key={u._id} value={u._id}>
                    {u.name} ({u.role})
                  </option>
                ))}
              </select>
              <Button
                type="submit"
                size="sm"
                disabled={!selectedUserId}
                loading={memberActionLoading}
              >
                <UserPlus className="h-3.5 w-3.5" />
                Add
              </Button>
            </form>
          )}

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {(project.members || [])
              .filter((m) => m?.user)
              .map((m) => {
                const member = m.user;
                const isOwner = member._id === project.owner?._id;
                return (
                  <div key={member._id} className="flex items-center justify-between py-2.5">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium text-slate-900 dark:text-slate-100">
                        {member.name} {isOwner && <span className="text-slate-400">(Owner)</span>}
                      </p>
                      <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                        {member.email}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge styleClass={ROLE_BADGE_STYLES[member.role]}>{member.role}</Badge>
                      {isAdmin && !isOwner && (
                        <button
                          type="button"
                          disabled={memberActionLoading}
                          onClick={() => handleRemoveMember(member._id)}
                          className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
                          aria-label={`Remove ${member.name}`}
                        >
                          <UserMinus className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
          </div>
        </div>
      </div>
    </div>
  );
}
