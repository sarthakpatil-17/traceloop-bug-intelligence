import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Upload, Sparkles } from 'lucide-react';
import { projectService } from '../services/projectService';
import { bugService } from '../services/bugService';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useDebounce } from '../hooks/useDebounce';
import { Button } from '../components/common/Button';
import { ErrorBanner } from '../components/common/ErrorBanner';
import { DuplicateMatchesPanel } from '../components/bugs/DuplicateMatchesPanel';
import { BUG_PRIORITIES, BUG_SEVERITIES } from '../utils/constants';
import { getErrorMessage } from '../utils/formatters';

export default function CreateBugPage() {
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialProjectId = searchParams.get('projectId') || '';

  const [projects, setProjects] = useState([]);
  const [selectedProject, setSelectedProject] = useState(null);
  const [form, setForm] = useState({
    projectId: initialProjectId,
    title: '',
    description: '',
    severity: 'Medium',
    priority: 'Normal',
    assigneeId: '',
    environment: 'Staging',
    stepsToReproduce: '',
    expectedResult: '',
    actualResult: '',
    browserOs: '',
  });
  const [screenshot, setScreenshot] = useState(null);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [dupState, setDupState] = useState({
    checking: false,
    hasChecked: false,
    matches: [],
    threshold: 0.25,
  });

  const debouncedTitle = useDebounce(form.title, 450);
  const debouncedDesc = useDebounce(form.description, 450);

  useEffect(() => {
    projectService
      .list({ limit: 50 })
      .then((res) => {
        const list = res.projects || [];
        setProjects(list);
        if (!initialProjectId && list.length > 0) {
          setForm((prev) => ({ ...prev, projectId: list[0]._id }));
        }
      })
      .catch(() => {});
  }, [initialProjectId]);

  useEffect(() => {
    const found = projects.find((p) => p._id === form.projectId) || null;
    setSelectedProject(found);
  }, [projects, form.projectId]);

  const runDuplicateCheck = async (projectId, title, description) => {
    if (!projectId || title.trim().length < 3) return;
    setDupState((prev) => ({ ...prev, checking: true }));
    try {
      const res = await bugService.checkDuplicates({
        projectId,
        title: title.trim(),
        description: description.trim(),
      });
      setDupState({
        checking: false,
        hasChecked: true,
        matches: res.matches || [],
        threshold: res.threshold ?? 0.25,
      });
    } catch {
      setDupState((prev) => ({ ...prev, checking: false }));
    }
  };

  useEffect(() => {
    if (form.projectId && debouncedTitle.trim().length >= 3) {
      runDuplicateCheck(form.projectId, debouncedTitle, debouncedDesc);
    }
  }, [form.projectId, debouncedTitle, debouncedDesc]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) {
      setScreenshot(null);
      return;
    }

    const allowedTypes = ['image/png', 'image/jpeg', 'image/webp'];
    if (!allowedTypes.includes(file.type)) {
      setError('Invalid file type. Please select a PNG, JPEG, or WebP image.');
      e.target.value = '';
      setScreenshot(null);
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setError('Selected screenshot exceeds the 5 MB size limit.');
      e.target.value = '';
      setScreenshot(null);
      return;
    }

    setError('');
    setScreenshot(file);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const payload = new FormData();
      Object.entries(form).forEach(([k, v]) => {
        if (v !== '' && v !== null && v !== undefined) {
          payload.append(k, typeof v === 'string' ? v.trim() : v);
        }
      });
      if (screenshot) {
        payload.append('screenshot', screenshot);
      }
      const created = await bugService.create(payload);
      toast.success(`Reported ${created.bugKey}`);
      navigate(`/bugs/${created._id}`);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to submit bug report'));
    } finally {
      setSubmitting(false);
    }
  };

  const canAssign = user?.role === 'Admin' || user?.role === 'Developer';
  const projectMembers = (selectedProject?.members || []).map((m) => m.user).filter(Boolean);

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <Link
          to="/bugs"
          className="mb-2 inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Bugs
        </Link>
        <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
          Report a New Bug
        </h1>
        <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
          Structured defect reporting with automated similar-issue suggestions
        </p>
      </div>

      <form onSubmit={handleSubmit} className="tl-card space-y-5 p-6">
        <ErrorBanner message={error} />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="bug-project" className="tl-label">
              Project
            </label>
            <select
              id="bug-project"
              name="projectId"
              required
              value={form.projectId}
              onChange={handleChange}
              className="tl-input"
            >
              <option value="">Select project...</option>
              {projects.map((p) => (
                <option key={p._id} value={p._id}>
                  {p.key} · {p.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="bug-severity" className="tl-label">
              Severity
            </label>
            <select
              id="bug-severity"
              name="severity"
              value={form.severity}
              onChange={handleChange}
              className="tl-input"
            >
              {BUG_SEVERITIES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="bug-priority" className="tl-label">
              Priority
            </label>
            <select
              id="bug-priority"
              name="priority"
              value={form.priority}
              onChange={handleChange}
              className="tl-input"
            >
              {BUG_PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between">
            <label htmlFor="bug-title" className="tl-label">
              Bug Title
            </label>
            <button
              type="button"
              onClick={() => runDuplicateCheck(form.projectId, form.title, form.description)}
              disabled={!form.projectId || form.title.trim().length < 3 || dupState.checking}
              className="mb-1.5 inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-500 disabled:opacity-50 dark:text-indigo-400"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Check Similar Bugs
            </button>
          </div>
          <input
            id="bug-title"
            name="title"
            type="text"
            required
            minLength={3}
            maxLength={180}
            value={form.title}
            onChange={handleChange}
            placeholder="e.g., Checkout webhook retries fail with 500 on duplicate idempotency key"
            className="tl-input"
          />
        </div>

        <div>
          <label htmlFor="bug-desc" className="tl-label">
            Detailed Description
          </label>
          <textarea
            id="bug-desc"
            name="description"
            required
            minLength={10}
            rows={3}
            value={form.description}
            onChange={handleChange}
            placeholder="Explain the technical context, frequency, and impact..."
            className="tl-input"
          />
        </div>

        <DuplicateMatchesPanel
          matches={dupState.matches}
          checking={dupState.checking}
          hasChecked={dupState.hasChecked}
          threshold={dupState.threshold}
        />

        <div>
          <label htmlFor="bug-steps" className="tl-label">
            Steps to Reproduce
          </label>
          <textarea
            id="bug-steps"
            name="stepsToReproduce"
            required
            minLength={3}
            rows={3}
            value={form.stepsToReproduce}
            onChange={handleChange}
            placeholder={'1. Navigate to ...\n2. Click ...\n3. Observe ...'}
            className="tl-input"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="bug-expected" className="tl-label">
              Expected Result
            </label>
            <textarea
              id="bug-expected"
              name="expectedResult"
              required
              minLength={2}
              rows={2}
              value={form.expectedResult}
              onChange={handleChange}
              placeholder="What should happen?"
              className="tl-input"
            />
          </div>
          <div>
            <label htmlFor="bug-actual" className="tl-label">
              Actual Result
            </label>
            <textarea
              id="bug-actual"
              name="actualResult"
              required
              minLength={2}
              rows={2}
              value={form.actualResult}
              onChange={handleChange}
              placeholder="What actually happened?"
              className="tl-input"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="bug-env" className="tl-label">
              Environment
            </label>
            <input
              id="bug-env"
              name="environment"
              type="text"
              value={form.environment}
              onChange={handleChange}
              placeholder="Production / Staging"
              className="tl-input"
            />
          </div>
          <div>
            <label htmlFor="bug-browser" className="tl-label">
              Browser / OS
            </label>
            <input
              id="bug-browser"
              name="browserOs"
              type="text"
              value={form.browserOs}
              onChange={handleChange}
              placeholder="Chrome 131 / macOS"
              className="tl-input"
            />
          </div>
          {canAssign && (
            <div>
              <label htmlFor="bug-assignee" className="tl-label">
                Assign Developer
              </label>
              <select
                id="bug-assignee"
                name="assigneeId"
                value={form.assigneeId}
                onChange={handleChange}
                className="tl-input"
              >
                <option value="">Unassigned</option>
                {projectMembers.map((m) => (
                  <option key={m._id} value={m._id}>
                    {m.name} ({m.role})
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        <div>
          <label htmlFor="bug-screenshot" className="tl-label">
            Screenshot Attachment (Optional · PNG, JPEG, WebP up to 5 MB)
          </label>
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex flex-1 cursor-pointer items-center gap-3 rounded-lg border border-dashed border-slate-300 px-4 py-3 text-xs text-slate-600 hover:border-indigo-500 dark:border-slate-700 dark:text-slate-300">
              <Upload className="h-4 w-4 text-slate-400" />
              <span className="truncate">
                {screenshot
                  ? `${screenshot.name} (${(screenshot.size / 1024).toFixed(1)} KB)`
                  : 'Choose an image file...'}
              </span>
              <input
                id="bug-screenshot"
                type="file"
                accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
                onChange={handleFileChange}
                className="hidden"
              />
            </label>
            {screenshot && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setScreenshot(null)}
              >
                Remove
              </Button>
            )}
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Link to="/bugs">
            <Button variant="secondary">Cancel</Button>
          </Link>
          <Button type="submit" loading={submitting}>
            Submit Bug Report
          </Button>
        </div>
      </form>
    </div>
  );
}
