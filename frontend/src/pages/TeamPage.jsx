import { useCallback, useEffect, useState } from 'react';
import { Users, Search } from 'lucide-react';
import { userService } from '../services/userService';
import { projectService } from '../services/projectService';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useDebounce } from '../hooks/useDebounce';
import { Badge } from '../components/common/Badge';
import { CardSkeleton } from '../components/common/Skeleton';
import { ErrorBanner } from '../components/common/ErrorBanner';
import { EmptyState } from '../components/common/EmptyState';
import { ROLE_BADGE_STYLES, USER_ROLES } from '../utils/constants';
import { getErrorMessage, getInitials } from '../utils/formatters';

export default function TeamPage() {
  const { user: currentUser } = useAuth();
  const toast = useToast();
  const isAdmin = currentUser?.role === 'Admin';

  const [users, setUsers] = useState([]);
  const [projects, setProjects] = useState([]);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const debouncedSearch = useDebounce(search, 300);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [updatingId, setUpdatingId] = useState(null);

  const loadTeam = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [usersList, projectsRes] = await Promise.all([
        userService.list({
          search: debouncedSearch || undefined,
          role: roleFilter || undefined,
        }),
        projectService.list({ limit: 50 }),
      ]);
      setUsers(usersList || []);
      setProjects(projectsRes.projects || []);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load team directory'));
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, roleFilter]);

  useEffect(() => {
    loadTeam();
  }, [loadTeam]);

  const handleRoleChange = async (userId, newRole) => {
    setUpdatingId(userId);
    try {
      const updated = await userService.updateRole(userId, newRole);
      setUsers((prev) => prev.map((u) => (u._id === userId ? updated : u)));
      toast.success(`Updated ${updated.name}'s role to ${newRole}`);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to update role'));
    } finally {
      setUpdatingId(null);
    }
  };

  const getUserProjectKeys = (userId) =>
    projects
      .filter(
        (p) =>
          p.owner?._id === userId ||
          (p.members || []).some((m) => (m.user?._id || m.user) === userId)
      )
      .map((p) => p.key);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
          <Users className="h-5 w-5 text-indigo-500" />
          Team Members
        </h1>
        <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
          Workspace directory, role assignments, and accessible project memberships
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search team members by name, email, or title..."
            className="tl-input pl-9"
          />
        </div>
        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          className="tl-input w-full sm:w-44"
          aria-label="Filter by role"
        >
          <option value="">All Roles</option>
          {USER_ROLES.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </select>
      </div>

      <ErrorBanner message={error} onRetry={loadTeam} />

      {loading ? (
        <CardSkeleton rows={5} />
      ) : users.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No matching team members"
          description="Try clearing your search or role filter."
        />
      ) : (
        <div className="tl-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3">Member</th>
                  <th className="px-4 py-3">Job Title</th>
                  <th className="px-4 py-3">Projects</th>
                  <th className="px-4 py-3">Role</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {users.map((member) => {
                  const memberKeys = getUserProjectKeys(member._id);
                  return (
                    <tr key={member._id}>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600/15 text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                            {getInitials(member.name)}
                          </span>
                          <div>
                            <p className="font-medium text-slate-900 dark:text-slate-100">
                              {member.name}
                              {member._id === currentUser?._id && (
                                <span className="ml-1.5 text-xs text-slate-400">(You)</span>
                              )}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              {member.email}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                        {member.jobTitle || '—'}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1">
                          {memberKeys.length === 0 ? (
                            <span className="text-xs text-slate-400">None visible</span>
                          ) : (
                            memberKeys.map((k) => (
                              <span
                                key={k}
                                className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                              >
                                {k}
                              </span>
                            ))
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        {isAdmin ? (
                          <select
                            value={member.role}
                            disabled={updatingId === member._id}
                            onChange={(e) => handleRoleChange(member._id, e.target.value)}
                            className="tl-input w-36 py-1 text-xs"
                            aria-label={`Change role for ${member.name}`}
                          >
                            {USER_ROLES.map((r) => (
                              <option key={r} value={r}>
                                {r}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <Badge styleClass={ROLE_BADGE_STYLES[member.role]}>{member.role}</Badge>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
