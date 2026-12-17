import { Link } from 'react-router-dom';
import { Compass } from 'lucide-react';
import { Button } from '../components/common/Button';

export default function NotFoundPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 text-center dark:bg-slate-950">
      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl border border-slate-200 bg-white text-indigo-500 dark:border-slate-800 dark:bg-slate-900">
        <Compass className="h-6 w-6" />
      </div>
      <p className="font-mono text-xs font-semibold uppercase tracking-widest text-indigo-500">
        404 · Not Found
      </p>
      <h1 className="mt-2 text-2xl font-semibold text-slate-900 dark:text-slate-100">
        This page could not be found
      </h1>
      <p className="mt-1 max-w-md text-sm text-slate-500 dark:text-slate-400">
        The bug, project, or route you requested does not exist or has been moved.
      </p>
      <div className="mt-6 flex gap-3">
        <Link to="/dashboard">
          <Button>Go to Dashboard</Button>
        </Link>
        <Link to="/bugs">
          <Button variant="secondary">Browse Bugs</Button>
        </Link>
      </div>
    </div>
  );
}
