import { useState } from 'react';
import { MessageSquare, Pencil, Trash2, Send } from 'lucide-react';
import { bugService } from '../../services/bugService';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Button } from '../common/Button';
import { Badge } from '../common/Badge';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { ROLE_BADGE_STYLES } from '../../utils/constants';
import { formatRelativeTime, getErrorMessage, getInitials } from '../../utils/formatters';

export function CommentSection({ bugId, comments, onCommentsChange }) {
  const { user } = useAuth();
  const toast = useToast();

  const [newContent, setNewContent] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [editContent, setEditContent] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [deleteTargetId, setDeleteTargetId] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const handleAdd = async (e) => {
    e.preventDefault();
    if (!newContent.trim()) return;
    setSubmitting(true);
    try {
      const created = await bugService.addComment(bugId, newContent.trim());
      setNewContent('');
      onCommentsChange([...comments, created]);
      toast.success('Comment added');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Could not post comment'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveEdit = async (commentId) => {
    if (!editContent.trim()) return;
    setSavingEdit(true);
    try {
      const updated = await bugService.updateComment(commentId, editContent.trim());
      onCommentsChange(comments.map((c) => (c._id === commentId ? updated : c)));
      setEditingId(null);
      toast.success('Comment updated');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Could not update comment'));
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTargetId) return;
    setDeleting(true);
    try {
      await bugService.deleteComment(deleteTargetId);
      onCommentsChange(comments.filter((c) => c._id !== deleteTargetId));
      setDeleteTargetId(null);
      toast.success('Comment deleted');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Could not delete comment'));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="tl-card p-5 space-y-4">
      <div className="flex items-center gap-2">
        <MessageSquare className="h-4 w-4 text-indigo-500" />
        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          Discussion ({comments.length})
        </h2>
      </div>

      {comments.length === 0 ? (
        <p className="text-xs text-slate-500 dark:text-slate-400">
          No comments yet. Share reproduction notes, stack traces, or fix status below.
        </p>
      ) : (
        <div className="space-y-3">
          {comments.map((c) => {
            const isAuthor = c.author?._id === user?._id;
            const canDelete = isAuthor || user?.role === 'Admin';
            const isEditing = editingId === c._id;

            return (
              <div
                key={c._id}
                className="rounded-lg border border-slate-200/80 bg-slate-50/60 p-3.5 dark:border-slate-800 dark:bg-slate-950/40"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="flex h-6 w-6 items-center justify-center rounded-md bg-indigo-600/15 text-[10px] font-semibold text-indigo-600 dark:text-indigo-400">
                      {getInitials(c.author?.name)}
                    </span>
                    <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {c.author?.name || 'Unknown'}
                    </span>
                    {c.author?.role && (
                      <Badge styleClass={ROLE_BADGE_STYLES[c.author.role]}>{c.author.role}</Badge>
                    )}
                    <span className="text-[11px] text-slate-400">
                      {formatRelativeTime(c.createdAt)}
                      {c.isEdited ? ' · edited' : ''}
                    </span>
                  </div>

                  <div className="flex items-center gap-1">
                    {isAuthor && !isEditing && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(c._id);
                          setEditContent(c.content);
                        }}
                        className="rounded p-1 text-slate-400 hover:bg-slate-200/60 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                        aria-label="Edit comment"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                    )}
                    {canDelete && !isEditing && (
                      <button
                        type="button"
                        onClick={() => setDeleteTargetId(c._id)}
                        className="rounded p-1 text-slate-400 hover:bg-rose-500/10 hover:text-rose-500"
                        aria-label="Delete comment"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {isEditing ? (
                  <div className="mt-2.5 space-y-2">
                    <textarea
                      rows={3}
                      value={editContent}
                      onChange={(e) => setEditContent(e.target.value)}
                      className="tl-input text-xs"
                    />
                    <div className="flex justify-end gap-2">
                      <Button size="sm" variant="secondary" onClick={() => setEditingId(null)}>
                        Cancel
                      </Button>
                      <Button
                        size="sm"
                        loading={savingEdit}
                        onClick={() => handleSaveEdit(c._id)}
                      >
                        Save
                      </Button>
                    </div>
                  </div>
                ) : (
                  <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                    {c.content}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}

      <form onSubmit={handleAdd} className="space-y-2 pt-2">
        <textarea
          rows={3}
          required
          value={newContent}
          onChange={(e) => setNewContent(e.target.value)}
          placeholder="Add a comment to collaborate with the team..."
          className="tl-input"
        />
        <div className="flex justify-end">
          <Button type="submit" size="sm" loading={submitting} disabled={!newContent.trim()}>
            <Send className="h-3.5 w-3.5" />
            Post Comment
          </Button>
        </div>
      </form>

      <ConfirmDialog
        open={Boolean(deleteTargetId)}
        onClose={() => setDeleteTargetId(null)}
        onConfirm={handleDeleteConfirm}
        loading={deleting}
        title="Delete Comment?"
        description="This permanently removes the comment from this bug discussion."
        confirmLabel="Delete Comment"
      />
    </div>
  );
}
