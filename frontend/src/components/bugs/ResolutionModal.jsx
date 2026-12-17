import { useEffect, useState } from 'react';
import { Modal } from '../common/Modal';
import { Button } from '../common/Button';
import { ErrorBanner } from '../common/ErrorBanner';

export function ResolutionModal({ open, onClose, onConfirm, bugKey, loading = false }) {
  const [summary, setSummary] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setSummary('');
      setError('');
    }
  }, [open]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (summary.trim().length < 5) {
      setError('Please enter a meaningful resolution summary (at least 5 characters).');
      return;
    }
    setError('');
    await onConfirm(summary.trim());
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Resolve ${bugKey || 'Bug'}`}
      subtitle="Document the root cause and fix before marking this issue Resolved"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <ErrorBanner message={error} />
        <div>
          <label htmlFor="res-summary" className="tl-label">
            Resolution Summary
          </label>
          <textarea
            id="res-summary"
            rows={4}
            required
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            placeholder="e.g., Added null guard on webhook idempotency lookup and covered with integration test."
            className="tl-input"
          />
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose} disabled={loading}>
            Cancel
          </Button>
          <Button type="submit" loading={loading}>
            Mark Resolved
          </Button>
        </div>
      </form>
    </Modal>
  );
}
