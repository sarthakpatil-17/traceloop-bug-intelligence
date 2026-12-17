import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  FolderKanban,
  Bug,
  Columns3,
  BarChart3,
  Users,
  UserCircle,
  Plus,
  X,
  Activity,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Badge } from '../common/Badge';
import { ROLE_BADGE_STYLES } from '../../utils/constants';

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/projects', label: 'Projects', icon: FolderKanban },
  { to: '/bugs', label: 'Bugs', icon: Bug },
  { to: '/kanban', label: 'Kanban Board', icon: Columns3 },
  { to: '/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/team', label: 'Team Members', icon: Users },
  { to: '/profile', label: 'Profile', icon: UserCircle },
];

export function Sidebar({ mobileOpen, onClose }) {
  const { user } = useAuth();

  const content = (
    <div className="flex h-full flex-col border-r border-slate-200 bg-white dark:border-slate-800/90 dark:bg-slate-950">
      <div className="flex h-14 items-center justify-between border-b border-slate-200 px-4 dark:border-slate-800/90">
        <NavLink to="/dashboard" className="flex items-center gap-2.5" onClick={onClose}>
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white shadow-sm">
            <Activity className="h-4 w-4" />
          </div>
          <div>
            <span className="text-sm font-semibold tracking-tight text-slate-900 dark:text-slate-100">
              TraceLoop
            </span>
            <span className="block text-[10px] font-medium uppercase tracking-wider text-slate-400">
              Bug Intelligence
            </span>
          </div>
        </NavLink>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 lg:hidden"
          aria-label="Close navigation"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="p-3">
        <NavLink
          to="/bugs/new"
          onClick={onClose}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-3 py-2 text-sm font-medium text-white transition-colors hover:bg-indigo-500 dark:bg-indigo-500 dark:hover:bg-indigo-400"
        >
          <Plus className="h-4 w-4" />
          Report Bug
        </NavLink>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-2" aria-label="Main navigation">
        {NAV_ITEMS.map((item) => {
          const IconComponent = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={onClose}
              className={({ isActive }) =>
                `flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-900 dark:hover:text-slate-100'
                }`
              }
            >
              <IconComponent className="h-4 w-4 shrink-0" />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      {user && (
        <div className="border-t border-slate-200 p-3 dark:border-slate-800/90">
          <div className="rounded-lg border border-slate-200/80 bg-slate-50/80 p-2.5 dark:border-slate-800 dark:bg-slate-900/60">
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-xs font-medium text-slate-900 dark:text-slate-100">
                {user.name}
              </span>
              <Badge styleClass={ROLE_BADGE_STYLES[user.role]}>{user.role}</Badge>
            </div>
            <p className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
              {user.email}
            </p>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <>
      <aside className="hidden w-60 shrink-0 lg:block">{content}</aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div className="fixed inset-0 bg-slate-950/60" onClick={onClose} aria-hidden="true" />
          <aside className="relative z-10 w-64 max-w-[80vw]">{content}</aside>
        </div>
      )}
    </>
  );
}
