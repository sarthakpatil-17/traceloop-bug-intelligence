import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Pencil, Trash2, CheckCircle2, Paperclip } from 'lucide-react';
import { bugService } from '../services/bugService';
import { projectService } from '../services/projectService';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Button } from '../components/common/Button';
import { Badge } from '../components/common/Badge';
import { Modal } from '../components/common/Modal';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { CardSkeleton } from '../components/common/Skeleton';
import { ErrorBanner } from '../components/common/ErrorBanner';
import { ResolutionModal } from '../components/bugs/ResolutionModal';
import { CommentSection } from '../components/bugs/CommentSection';
import { ActivityTimeline } from '../components/bugs/ActivityTimeline';
import {
  ALLOWED_STATUS_TRANSITIONS,
  BUG_PRIORITIES,
  BUG_SEVERITIES,
  PRIORITY_BADGE_STYLES,
  ROLE_ALLOWED_TARGETS,
  SEVERITY_BADGE_STYLES,
  STATUS_BADGE_STYLES,
} from '../utils/constants';
import { formatDateTime, getErrorMessage, resolveUploadUrl } from '../utils/formatters';

export default function BugDetailsPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [bug, setBug] = useState(null);
  const [comments, setComments] = useState([]);
  const [activities, setActivities] = useState([]);
  const [projectMembers, setProjectMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [resolutionOpen, setResolutionOpen] = useState(false);
  const [statusSaving, setStatusSaving] = useState(false);
  const [triageBusy, setTriageBusy] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [editOpen, setEditOpen] = useState(false);
  const [editForm, setEditForm] = useState({});
  const [savingEdit, setSavingEdit] = useState(false);

  const loadBugWorkspace = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [bugData, commentList, activityList] = await Promise.all([
        bugService.getById(id),
        bugService.getComments(id),
        bugService.getActivities(id),
      ]);
      setBug(bugData);
      setComments(commentList);
      setActivities(activityList);

      const projId = bugData.project?._id || bugData.project;
      if (projId) {
        const proj = await projectService.getById(projId);
        setProjectMembers((proj.members || []).map((m) => m.user).filter(Boolean));
      }
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to load bug details'));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadBugWorkspace();
  }, [loadBugWorkspace]);

  const refreshActivities = async () => {
    try {
      const list = await bugService.getActivities(id);
      setActivities(list);
    } catch {
      // ignore background refresh errors
    }
  };

  const handleStatusChange = async (nextStatus) => {
    if (!nextStatus || nextStatus === bug.status) return;
    if (nextStatus === 'Resolved') {
      setResolutionOpen(true);
      return;
    }
    setStatusSaving(true);
    try {
      const updated = await bugService.updateStatus(bug._id, { status: nextStatus });
      setBug(updated);
      toast.success(`Status moved to ${nextStatus}`);
      await refreshActivities();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Status transition failed'));
    } finally {
      setStatusSaving(false);
    }
  };

  const handleResolveConfirm = async (resolutionSummary) => {
    setStatusSaving(true);
    try {
      const updated = await bugService.updateStatus(bug._id, {
        status: 'Resolved',
        resolutionSummary,
      });
      setBug(updated);
      setResolutionOpen(false);
      toast.success(`${bug.bugKey} marked as Resolved`);
      await refreshActivities();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to resolve bug'));
    } finally {
      setStatusSaving(false);
    }
  };

  const handleAssign = async (assigneeId) => {
    setTriageBusy(true);
    try {
      const updated = await bugService.assign(bug._id, assigneeId || null);
      setBug(updated);
      toast.success(updated.assignee ? `Assigned to ${updated.assignee.name}` : 'Bug unassigned');
      await refreshActivities();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Assignment failed'));
    } finally {
      setTriageBusy(false);
    }
  };

  const handleQuickFieldChange = async (field, value) => {
    setTriageBusy(true);
    try {
      const updated = await bugService.update(bug._id, { [field]: value });
      setBug(updated);
      toast.success(`Updated ${field}`);
      await refreshActivities();
    } catch (err) {
      toast.error(getErrorMessage(err, `Failed to update ${field}`));
    } finally {
      setTriageBusy(false);
    }
  };

  const openEditModal = () => {
    setEditForm({
      title: bug.title,
      description: bug.description,
      severity: bug.severity,
      priority: bug.priority,
      environment: bug.environment || '',
      stepsToReproduce: bug.stepsToReproduce,
      expectedResult: bug.expectedResult,
      actualResult: bug.actualResult,
      browserOs: bug.browserOs || '',
    });
    setEditOpen(true);
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    setSavingEdit(true);
    try {
      const updated = await bugService.update(bug._id, editForm);
      setBug(updated);
      setEditOpen(false);
      toast.success('Bug updated');
      await refreshActivities();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to save changes'));
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await bugService.remove(bug._id);
      toast.success(`Soft-deleted ${bug.bugKey}`);
      navigate('/bugs', { replace: true });
    } catch (err) {
      toast.error(getErrorMessage(err, 'Could not delete bug'));
    } finally {
      setDeleting(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <CardSkeleton rows={4} />
        <CardSkeleton rows={4} />
      </div>
    );
  }

  if (error || !bug) {
    return <ErrorBanner message={error || 'Bug not found'} onRetry={loadBugWorkspace} />;
  }

  const isAdmin = user?.role === 'Admin';
  const isReporter = bug.reporter?._id === user?._id;
  const isAssignee = bug.assignee?._id === user?._id;
  const canEdit = isAdmin || isReporter || isAssignee;
  const canAssign = isAdmin || user?.role === 'Developer';
  const canDelete = isAdmin || (isReporter && bug.status === 'Open');

  const allowedNext = (ALLOWED_STATUS_TRANSITIONS[bug.status] || []).filter((target) =>
    (ROLE_ALLOWED_TARGETS[user?.role] || []).includes(target)
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <Link
            to="/bugs"
            className="mb-2 inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Bugs
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded bg-indigo-500/10 px-2.5 py-0.5 font-mono text-xs font-semibold text-indigo-600 dark:text-indigo-400">
              {bug.bugKey}
            </span>
            <Badge styleClass={STATUS_BADGE_STYLES[bug.status]}>{bug.status}</Badge>
            <Badge styleClass={SEVERITY_BADGE_STYLES[bug.severity]}>{bug.severity}</Badge>
            <Badge styleClass={PRIORITY_BADGE_STYLES[bug.priority]}>{bug.priority}</Badge>
          </div>
          <h1 className="mt-2 text-xl font-semibold text-slate-900 dark:text-slate-100">
            {bug.title}
          </h1>
        </div>

        <div className="flex items-center gap-2">
          {canEdit && (
            <Button variant="secondary" size="sm" onClick={openEditModal}>
              <Pencil className="h-3.5 w-3.5" />
              Edit
            </Button>
          )}
          {canDelete && (
            <Button variant="danger" size="sm" onClick={() => setDeleteOpen(true)}>
              <Trash2 className="h-3.5 w-3.5" />
              Delete
            </Button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <div className="tl-card p-5 space-y-5">
            <div>
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Description
              </h2>
              <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-slate-800 dark:text-slate-200">
                {bug.description}
              </p>
            </div>

            <div>
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Steps to Reproduce
              </h2>
              <pre className="mt-2 whitespace-pre-wrap rounded-lg border border-slate-200 bg-slate-50 p-3 font-sans text-sm text-slate-800 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-200">
                {bug.stepsToReproduce}
              </pre>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/5 p-3.5">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                  Expected Result
                </h3>
                <p className="mt-1.5 whitespace-pre-wrap text-sm text-slate-700 dark:text-slate-300">
                  {bug.expectedResult}
                </p>
              </div>
              <div className="rounded-lg border border-rose-500/20 bg-rose-500/5 p-3.5">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-rose-700 dark:text-rose-400">
                  Actual Result
                </h3>
                <p className="mt-1.5 whitespace-pre-wrap text-sm text-slate-700 dark:text-slate-300">
                  {bug.actualResult}
                </p>
              </div>
            </div>

            {bug.resolutionSummary && (
              <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-4">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="h-4 w-4" />
                  Resolution Summary
                </div>
                <p className="mt-1.5 text-sm text-slate-800 dark:text-slate-100">
                  {bug.resolutionSummary}
                </p>
              </div>
            )}

            {bug.attachment?.url && (
              <div>
                <h2 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <Paperclip className="h-3.5 w-3.5" /> Screenshot Attachment (
                  {bug.attachment.originalName})
                </h2>
                <a
                  href={resolveUploadUrl(bug.attachment.url)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-block overflow-hidden rounded-lg border border-slate-200 dark:border-slate-800"
                >
                  <img
                    src={resolveUploadUrl(bug.attachment.url)}
                    alt={bug.attachment.originalName || 'Bug attachment'}
                    className="max-h-72 object-contain bg-slate-950"
                  />
                </a>
              </div>
            )}
          </div>

          <CommentSection
            bugId={bug._id}
            comments={comments}
            onCommentsChange={(next) => {
              setComments(next);
              refreshActivities();
            }}
          />
        </div>

        <div className="space-y-6">
          <div className="tl-card p-5 space-y-4">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Triage &amp; Metadata
            </h2>

            <div>
              <label htmlFor="detail-status" className="tl-label">
                Workflow Status
              </label>
              <select
                id="detail-status"
                disabled={statusSaving || allowedNext.length === 0}
                value={bug.status}
                onChange={(e) => handleStatusChange(e.target.value)}
                className="tl-input"
              >
                <option value={bug.status}>{bug.status} (Current)</option>
                {allowedNext.map((s) => (
                  <option key={s} value={s}>
                    Move to → {s}
                  </option>
                ))}
              </select>
              {allowedNext.length === 0 && (
                <p className="mt-1 text-[11px] text-slate-400">
                  No transitions permitted for your role from {bug.status}.
                </p>
              )}
            </div>

            <div>
              <label htmlFor="detail-assignee" className="tl-label">
                Assigned Developer
              </label>
              {canAssign ? (
                <select
                  id="detail-assignee"
                  disabled={triageBusy}
                  value={bug.assignee?._id || ''}
                  onChange={(e) => handleAssign(e.target.value)}
                  className="tl-input"
                >
                  <option value="">Unassigned</option>
                  {projectMembers.map((m) => (
                    <option key={m._id} value={m._id}>
                      {m.name} ({m.role})
                    </option>
                  ))}
                </select>
              ) : (
                <p className="text-sm text-slate-700 dark:text-slate-200">
                  {bug.assignee?.name || 'Unassigned'}
                </p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="detail-severity" className="tl-label">
                  Severity
                </label>
                {canEdit ? (
                  <select
                    id="detail-severity"
                    disabled={triageBusy}
                    value={bug.severity}
                    onChange={(e) => handleQuickFieldChange('severity', e.target.value)}
                    className="tl-input text-xs"
                  >
                    {BUG_SEVERITIES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                ) : (
                  <Badge styleClass={SEVERITY_BADGE_STYLES[bug.severity]}>{bug.severity}</Badge>
                )}
              </div>

              <div>
                <label htmlFor="detail-priority" className="tl-label">
                  Priority
                </label>
                {canEdit ? (
                  <select
                    id="detail-priority"
                    disabled={triageBusy}
                    value={bug.priority}
                    onChange={(e) => handleQuickFieldChange('priority', e.target.value)}
                    className="tl-input text-xs"
                  >
                    {BUG_PRIORITIES.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                ) : (
                  <Badge styleClass={PRIORITY_BADGE_STYLES[bug.priority]}>{bug.priority}</Badge>
                )}
              </div>
            </div>

            <dl className="space-y-2 border-t border-slate-100 pt-3 text-xs dark:border-slate-800">
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500 dark:text-slate-400">Project</dt>
                <dd className="font-medium text-slate-900 dark:text-slate-100">
                  <Link
                    to={`/projects/${bug.project?._id}`}
                    className="text-indigo-600 hover:underline dark:text-indigo-400"
                  >
                    {bug.project?.key} · {bug.project?.name}
                  </Link>
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500 dark:text-slate-400">Reporter</dt>
                <dd className="font-medium text-slate-900 dark:text-slate-100">
                  {bug.reporter?.name}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500 dark:text-slate-400">Environment</dt>
                <dd className="text-slate-800 dark:text-slate-200">{bug.environment || '—'}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500 dark:text-slate-400">Browser / OS</dt>
                <dd className="text-slate-800 dark:text-slate-200">{bug.browserOs || '—'}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500 dark:text-slate-400">Created</dt>
                <dd className="text-slate-800 dark:text-slate-200">
                  {formatDateTime(bug.createdAt)}
                </dd>
              </div>
              {bug.resolvedAt && (
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500 dark:text-slate-400">Resolved</dt>
                  <dd className="text-emerald-600 dark:text-emerald-400">
                    {formatDateTime(bug.resolvedAt)}
                  </dd>
                </div>
              )}
            </dl>
          </div>

          <ActivityTimeline activities={activities} />
        </div>
      </div>

      <ResolutionModal
        open={resolutionOpen}
        onClose={() => setResolutionOpen(false)}
        onConfirm={handleResolveConfirm}
        bugKey={bug.bugKey}
        loading={statusSaving}
      />

      <ConfirmDialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={handleDelete}
        loading={deleting}
        title={`Delete ${bug.bugKey}?`}
        description="This soft-deletes the bug from active views and analytics while preserving its audit trail."
        confirmLabel="Soft Delete"
      />

      <Modal open={editOpen} onClose={() => setEditOpen(false)} title={`Edit ${bug.bugKey}`}>
        <form onSubmit={handleSaveEdit} className="space-y-4">
          <div>
            <label htmlFor="edit-title" className="tl-label">
              Title
            </label>
            <input
              id="edit-title"
              type="text"
              required
              minLength={3}
              value={editForm.title || ''}
              onChange={(e) => setEditForm((p) => ({ ...p, title: e.target.value }))}
              className="tl-input"
            />
          </div>
          <div>
            <label htmlFor="edit-desc" className="tl-label">
              Description
            </label>
            <textarea
              id="edit-desc"
              rows={3}
              required
              minLength={10}
              value={editForm.description || ''}
              onChange={(e) => setEditForm((p) => ({ ...p, description: e.target.value }))}
              className="tl-input"
            />
          </div>
          <div>
            <label htmlFor="edit-steps" className="tl-label">
              Steps to Reproduce
            </label>
            <textarea
              id="edit-steps"
              rows={3}
              required
              value={editForm.stepsToReproduce || ''}
              onChange={(e) => setEditForm((p) => ({ ...p, stepsToReproduce: e.target.value }))}
              className="tl-input"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="edit-env" className="tl-label">
                Environment
              </label>
              <input
                id="edit-env"
                type="text"
                value={editForm.environment || ''}
                onChange={(e) => setEditForm((p) => ({ ...p, environment: e.target.value }))}
                className="tl-input"
              />
            </div>
            <div>
              <label htmlFor="edit-browser" className="tl-label">
                Browser / OS
              </label>
              <input
                id="edit-browser"
                type="text"
                value={editForm.browserOs || ''}
                onChange={(e) => setEditForm((p) => ({ ...p, browserOs: e.target.value }))}
                className="tl-input"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setEditOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={savingEdit}>
              Save Changes
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
