export const BUG_SEVERITIES = ['Critical', 'High', 'Medium', 'Low'];
export const BUG_PRIORITIES = ['Urgent', 'High', 'Normal', 'Low'];
export const BUG_STATUSES = ['Open', 'In Progress', 'In Review', 'Resolved', 'Closed', 'Reopened'];
export const KANBAN_COLUMNS = ['Open', 'In Progress', 'In Review', 'Resolved'];
export const PROJECT_STATUSES = ['Active', 'On Hold', 'Archived'];
export const USER_ROLES = ['Admin', 'Developer', 'Tester'];

export const ALLOWED_STATUS_TRANSITIONS = {
  Open: ['In Progress', 'In Review', 'Resolved', 'Closed'],
  'In Progress': ['Open', 'In Review', 'Resolved'],
  'In Review': ['In Progress', 'Resolved', 'Open'],
  Resolved: ['Closed', 'Reopened'],
  Closed: ['Reopened'],
  Reopened: ['In Progress', 'In Review', 'Resolved'],
};

export const ROLE_ALLOWED_TARGETS = {
  Admin: ['Open', 'In Progress', 'In Review', 'Resolved', 'Closed', 'Reopened'],
  Developer: ['Open', 'In Progress', 'In Review', 'Resolved'],
  Tester: ['Closed', 'Reopened'],
};

export const SEVERITY_BADGE_STYLES = {
  Critical: 'bg-rose-500/10 text-rose-600 border-rose-500/25 dark:text-rose-400',
  High: 'bg-orange-500/10 text-orange-600 border-orange-500/25 dark:text-orange-400',
  Medium: 'bg-amber-500/10 text-amber-600 border-amber-500/25 dark:text-amber-400',
  Low: 'bg-slate-500/10 text-slate-600 border-slate-500/25 dark:text-slate-400',
};

export const PRIORITY_BADGE_STYLES = {
  Urgent: 'bg-rose-500/10 text-rose-600 border-rose-500/25 dark:text-rose-400',
  High: 'bg-amber-500/10 text-amber-600 border-amber-500/25 dark:text-amber-400',
  Normal: 'bg-sky-500/10 text-sky-600 border-sky-500/25 dark:text-sky-400',
  Low: 'bg-slate-500/10 text-slate-600 border-slate-500/25 dark:text-slate-400',
};

export const STATUS_BADGE_STYLES = {
  Open: 'bg-blue-500/10 text-blue-600 border-blue-500/25 dark:text-blue-400',
  'In Progress': 'bg-indigo-500/10 text-indigo-600 border-indigo-500/25 dark:text-indigo-400',
  'In Review': 'bg-violet-500/10 text-violet-600 border-violet-500/25 dark:text-violet-400',
  Resolved: 'bg-emerald-500/10 text-emerald-600 border-emerald-500/25 dark:text-emerald-400',
  Closed: 'bg-slate-500/10 text-slate-600 border-slate-500/25 dark:text-slate-400',
  Reopened: 'bg-rose-500/10 text-rose-600 border-rose-500/25 dark:text-rose-400',
};

export const ROLE_BADGE_STYLES = {
  Admin: 'bg-indigo-500/10 text-indigo-600 border-indigo-500/25 dark:text-indigo-400',
  Developer: 'bg-sky-500/10 text-sky-600 border-sky-500/25 dark:text-sky-400',
  Tester: 'bg-emerald-500/10 text-emerald-600 border-emerald-500/25 dark:text-emerald-400',
};

export const PROJECT_STATUS_STYLES = {
  Active: 'bg-emerald-500/10 text-emerald-600 border-emerald-500/25 dark:text-emerald-400',
  'On Hold': 'bg-amber-500/10 text-amber-600 border-amber-500/25 dark:text-amber-400',
  Archived: 'bg-slate-500/10 text-slate-600 border-slate-500/25 dark:text-slate-400',
};
