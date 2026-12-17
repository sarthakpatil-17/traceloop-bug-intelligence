import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { DragDropContext, Droppable, Draggable } from '@hello-pangea/dnd';
import { Columns3, Plus, User } from 'lucide-react';
import { bugService } from '../services/bugService';
import { projectService } from '../services/projectService';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Badge } from '../components/common/Badge';
import { Button } from '../components/common/Button';
import { ErrorBanner } from '../components/common/ErrorBanner';
import { CardSkeleton } from '../components/common/Skeleton';
import { ResolutionModal } from '../components/bugs/ResolutionModal';
import {
  ALLOWED_STATUS_TRANSITIONS,
  KANBAN_COLUMNS,
  PRIORITY_BADGE_STYLES,
  ROLE_ALLOWED_TARGETS,
  SEVERITY_BADGE_STYLES,
} from '../utils/constants';
import { getErrorMessage } from '../utils/formatters';

const COLUMN_ACCENTS = {
  Open: 'border-t-blue-500',
  'In Progress': 'border-t-indigo-500',
  'In Review': 'border-t-violet-500',
  Resolved: 'border-t-emerald-500',
};

export default function KanbanPage() {
  const { user } = useAuth();
  const toast = useToast();

  const [projects, setProjects] = useState([]);
  const [selectedProject, setSelectedProject] = useState('');
  const [columns, setColumns] = useState({
    Open: [],
    'In Progress': [],
    'In Review': [],
    Resolved: [],
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [updatingId, setUpdatingId] = useState(null);
  const [pendingResolve, setPendingResolve] = useState(null);
  const [resolving, setResolving] = useState(false);

  const loadBoard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [projRes, bugRes] = await Promise.all([
        projectService.list({ limit: 50 }),
        bugService.list({ project: selectedProject || undefined, limit: 100 }),
      ]);
      setProjects(projRes.projects || []);

      const grouped = {
        Open: [],
        'In Progress': [],
        'In Review': [],
        Resolved: [],
      };
      for (const bug of bugRes.bugs || []) {
        if (grouped[bug.status]) {
          grouped[bug.status].push(bug);
        }
      }
      setColumns(grouped);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load Kanban board'));
    } finally {
      setLoading(false);
    }
  }, [selectedProject]);

  useEffect(() => {
    loadBoard();
  }, [loadBoard]);

  const handleDragEnd = async (result) => {
    const { source, destination, draggableId } = result;
    if (!destination) return;
    if (source.droppableId === destination.droppableId && source.index === destination.index) {
      return;
    }

    const fromCol = source.droppableId;
    const toCol = destination.droppableId;
    const movedBug = columns[fromCol]?.find((b) => b._id === draggableId);
    if (!movedBug) return;

    if (fromCol === toCol) {
      const reordered = Array.from(columns[fromCol]);
      const [removed] = reordered.splice(source.index, 1);
      reordered.splice(destination.index, 0, removed);
      setColumns((prev) => ({ ...prev, [fromCol]: reordered }));
      return;
    }

    const validNext = ALLOWED_STATUS_TRANSITIONS[fromCol] || [];
    if (!validNext.includes(toCol)) {
      toast.error(`Cannot move directly from "${fromCol}" to "${toCol}"`);
      return;
    }

    const roleAllowed = ROLE_ALLOWED_TARGETS[user?.role] || [];
    if (!roleAllowed.includes(toCol)) {
      toast.error(`Role "${user?.role}" is not permitted to move bugs to "${toCol}"`);
      return;
    }

    if (toCol === 'Resolved') {
      setPendingResolve({
        bug: movedBug,
        fromCol,
        fromIndex: source.index,
        toIndex: destination.index,
      });
      return;
    }

    const snapshot = columns;
    const nextFrom = Array.from(columns[fromCol]);
    const [removed] = nextFrom.splice(source.index, 1);
    const updatedBug = { ...removed, status: toCol };
    const nextTo = Array.from(columns[toCol]);
    nextTo.splice(destination.index, 0, updatedBug);

    setColumns((prev) => ({
      ...prev,
      [fromCol]: nextFrom,
      [toCol]: nextTo,
    }));
    setUpdatingId(movedBug._id);

    try {
      const persisted = await bugService.updateStatus(movedBug._id, { status: toCol });
      setColumns((prev) => ({
        ...prev,
        [toCol]: prev[toCol].map((b) => (b._id === persisted._id ? persisted : b)),
      }));
      toast.success(`Moved ${movedBug.bugKey} to ${toCol}`);
    } catch (err) {
      setColumns(snapshot);
      toast.error(getErrorMessage(err, 'Failed to persist status change; card restored'));
    } finally {
      setUpdatingId(null);
    }
  };

  const handleConfirmResolve = async (resolutionSummary) => {
    if (!pendingResolve) return;
    const { bug, fromCol, fromIndex, toIndex } = pendingResolve;
    setResolving(true);
    try {
      const persisted = await bugService.updateStatus(bug._id, {
        status: 'Resolved',
        resolutionSummary,
      });

      setColumns((prev) => {
        const nextFrom = Array.from(prev[fromCol]);
        nextFrom.splice(fromIndex, 1);
        const nextResolved = Array.from(prev.Resolved);
        nextResolved.splice(toIndex, 0, persisted);
        return { ...prev, [fromCol]: nextFrom, Resolved: nextResolved };
      });
      setPendingResolve(null);
      toast.success(`Resolved ${bug.bugKey}`);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to resolve bug'));
    } finally {
      setResolving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            <Columns3 className="h-5 w-5 text-indigo-500" />
            Kanban Board
          </h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            Drag cards across workflow stages to persist status updates
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            value={selectedProject}
            onChange={(e) => setSelectedProject(e.target.value)}
            className="tl-input w-52"
            aria-label="Filter Kanban board by project"
          >
            <option value="">All Projects</option>
            {projects.map((p) => (
              <option key={p._id} value={p._id}>
                {p.key} · {p.name}
              </option>
            ))}
          </select>

          <Link to="/bugs/new">
            <Button>
              <Plus className="h-4 w-4" />
              Report Bug
            </Button>
          </Link>
        </div>
      </div>

      <ErrorBanner message={error} onRetry={loadBoard} />

      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          {KANBAN_COLUMNS.map((col) => (
            <CardSkeleton key={col} rows={3} />
          ))}
        </div>
      ) : (
        <DragDropContext onDragEnd={handleDragEnd}>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
            {KANBAN_COLUMNS.map((colName) => (
              <div
                key={colName}
                className={`tl-card flex flex-col border-t-4 ${COLUMN_ACCENTS[colName]} p-3`}
              >
                <div className="mb-3 flex items-center justify-between px-1">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                    {colName}
                  </h2>
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    {columns[colName]?.length || 0}
                  </span>
                </div>

                <Droppable droppableId={colName}>
                  {(provided, snapshot) => (
                    <div
                      ref={provided.innerRef}
                      {...provided.droppableProps}
                      className={`min-h-[320px] flex-1 space-y-2.5 rounded-lg p-1 transition-colors ${
                        snapshot.isDraggingOver ? 'bg-indigo-500/5' : ''
                      }`}
                    >
                      {(columns[colName] || []).length === 0 && (
                        <div className="rounded-lg border border-dashed border-slate-200 p-4 text-center text-xs text-slate-400 dark:border-slate-800">
                          No bugs in {colName}
                        </div>
                      )}

                      {(columns[colName] || []).map((bug, index) => (
                        <Draggable key={bug._id} draggableId={bug._id} index={index}>
                          {(dragProvided, dragSnapshot) => (
                            <div
                              ref={dragProvided.innerRef}
                              {...dragProvided.draggableProps}
                              {...dragProvided.dragHandleProps}
                              className={`rounded-lg border border-slate-200 bg-white p-3 shadow-sm transition-shadow dark:border-slate-800 dark:bg-slate-950/90 ${
                                dragSnapshot.isDragging ? 'ring-2 ring-indigo-500 shadow-lg' : ''
                              } ${updatingId === bug._id ? 'opacity-60' : ''}`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <Link
                                  to={`/bugs/${bug._id}`}
                                  className="font-mono text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
                                >
                                  {bug.bugKey}
                                </Link>
                                <Badge styleClass={SEVERITY_BADGE_STYLES[bug.severity]}>
                                  {bug.severity}
                                </Badge>
                              </div>

                              <Link
                                to={`/bugs/${bug._id}`}
                                className="mt-1.5 block line-clamp-2 text-xs font-medium text-slate-900 hover:text-indigo-600 dark:text-slate-100 dark:hover:text-indigo-400"
                              >
                                {bug.title}
                              </Link>

                              <div className="mt-3 flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800/80">
                                <Badge styleClass={PRIORITY_BADGE_STYLES[bug.priority]}>
                                  {bug.priority}
                                </Badge>
                                <span className="flex items-center gap-1 truncate text-[11px] text-slate-500 dark:text-slate-400">
                                  <User className="h-3 w-3 shrink-0" />
                                  {bug.assignee?.name || 'Unassigned'}
                                </span>
                              </div>
                            </div>
                          )}
                        </Draggable>
                      ))}
                      {provided.placeholder}
                    </div>
                  )}
                </Droppable>
              </div>
            ))}
          </div>
        </DragDropContext>
      )}

      <ResolutionModal
        open={Boolean(pendingResolve)}
        onClose={() => setPendingResolve(null)}
        onConfirm={handleConfirmResolve}
        bugKey={pendingResolve?.bug?.bugKey}
        loading={resolving}
      />
    </div>
  );
}
