import { useEffect, useState } from 'react';
import { Modal } from '../common/Modal';
import { Button } from '../common/Button';
import { ErrorBanner } from '../common/ErrorBanner';
import { PROJECT_STATUSES } from '../../utils/constants';
import { userService } from '../../services/userService';
import { getErrorMessage } from '../../utils/formatters';

export function ProjectFormModal({ open, onClose, onSubmit, initialProject = null }) {
  const isEditing = Boolean(initialProject);
  const [name, setName] = useState('');
  const [key, setKey] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState('Active');
  const [memberIds, setMemberIds] = useState([]);
  const [users, setUsers] = useState([]);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError('');
    if (initialProject) {
      setName(initialProject.name || '');
      setKey(initialProject.key || '');
      setDescription(initialProject.description || '');
      setStatus(initialProject.status || 'Active');
    } else {
      setName('');
      setKey('');
      setDescription('');
      setStatus('Active');
      setMemberIds([]);
      userService
        .list()
        .then(setUsers)
        .catch(() => setUsers([]));
    }
  }, [open, initialProject]);

  const toggleMember = (userId) => {
    setMemberIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const payload = isEditing
        ? { name: name.trim(), description: description.trim(), status }
        : {
            name: name.trim(),
            key: key.trim().toUpperCase(),
            description: description.trim(),
            status,
            memberIds,
          };
      await onSubmit(payload);
      onClose();
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to save project'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEditing ? `Edit Project (${initialProject.key})` : 'Create New Project'}
      subtitle={
        isEditing
          ? 'Update project metadata and lifecycle status'
          : 'Project key is used to generate sequential bug IDs (e.g. PAY-001)'
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <ErrorBanner message={error} />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <label htmlFor="proj-name" className="tl-label">
              Project Name
            </label>
            <input
              id="proj-name"
              type="text"
              required
              minLength={2}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Payment Gateway"
              className="tl-input"
            />
          </div>
          <div>
            <label htmlFor="proj-key" className="tl-label">
              Project Key
            </label>
            <input
              id="proj-key"
              type="text"
              required
              disabled={isEditing}
              maxLength={8}
              value={key}
              onChange={(e) => setKey(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
              placeholder="PAY"
              className="tl-input font-mono uppercase"
            />
          </div>
        </div>

        <div>
          <label htmlFor="proj-status" className="tl-label">
            Status
          </label>
          <select
            id="proj-status"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="tl-input"
          >
            {PROJECT_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="proj-desc" className="tl-label">
            Description
          </label>
          <textarea
            id="proj-desc"
            required
            minLength={5}
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe the service scope, repository, or component..."
            className="tl-input"
          />
        </div>

        {!isEditing && users.length > 0 && (
          <div>
            <span className="tl-label">Initial Team Members</span>
            <div className="max-h-36 space-y-1.5 overflow-y-auto rounded-lg border border-slate-200 p-2.5 dark:border-slate-800">
              {users.map((u) => (
                <label
                  key={u._id}
                  className="flex cursor-pointer items-center justify-between rounded px-2 py-1 text-xs hover:bg-slate-50 dark:hover:bg-slate-800/60"
                >
                  <span className="flex items-center gap-2 text-slate-800 dark:text-slate-200">
                    <input
                      type="checkbox"
                      checked={memberIds.includes(u._id)}
                      onChange={() => toggleMember(u._id)}
                      className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                    />
                    {u.name}
                  </span>
                  <span className="text-slate-400">{u.role}</span>
                </label>
              ))}
            </div>
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={submitting}>
            {isEditing ? 'Save Changes' : 'Create Project'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
