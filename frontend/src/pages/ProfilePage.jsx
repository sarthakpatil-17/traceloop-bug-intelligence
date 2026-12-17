import { useState } from 'react';
import { ShieldCheck, KeyRound } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { authService } from '../services/authService';
import { Button } from '../components/common/Button';
import { Badge } from '../components/common/Badge';
import { ROLE_BADGE_STYLES } from '../utils/constants';
import { formatDateTime, getErrorMessage } from '../utils/formatters';

const ROLE_PERMISSIONS = {
  Admin: [
    'Create, edit, and archive projects',
    'Add or remove project team members',
    'Manage team roles',
    'Full bug lifecycle, assignment, and soft-deletion access',
  ],
  Developer: [
    'View and collaborate on assigned projects',
    'Assign bugs within accessible projects',
    'Transition bugs through Open, In Progress, In Review, and Resolved',
    'Document resolution summaries and add comments',
  ],
  Tester: [
    'Create structured bug reports with duplicate suggestions',
    'View bugs and activity timelines in accessible projects',
    'Verify fixes (Closed) or reopen unresolved issues (Reopened)',
    'Collaborate via bug comments',
  ],
};

export default function ProfilePage() {
  const { user, setUser } = useAuth();
  const toast = useToast();

  const [name, setName] = useState(user?.name || '');
  const [jobTitle, setJobTitle] = useState(user?.jobTitle || '');
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const updated = await authService.updateMe({
        name: name.trim(),
        jobTitle: jobTitle.trim(),
      });
      setUser(updated);
      toast.success('Profile updated');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to update profile'));
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (newPassword.length < 8) {
      toast.error('New password must be at least 8 characters.');
      return;
    }
    setSavingPassword(true);
    try {
      await authService.updatePassword({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      toast.success('Password updated successfully');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to update password'));
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
          User Profile &amp; Security
        </h1>
        <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
          Manage your account details, session security, and role permissions
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <form onSubmit={handleSaveProfile} className="tl-card space-y-4 p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Account Details
            </h2>
            <Badge styleClass={ROLE_BADGE_STYLES[user?.role]}>{user?.role}</Badge>
          </div>

          <div>
            <label htmlFor="prof-email" className="tl-label">
              Email Address
            </label>
            <input id="prof-email" type="email" disabled value={user?.email || ''} className="tl-input" />
          </div>

          <div>
            <label htmlFor="prof-name" className="tl-label">
              Full Name
            </label>
            <input
              id="prof-name"
              type="text"
              required
              minLength={2}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="tl-input"
            />
          </div>

          <div>
            <label htmlFor="prof-title" className="tl-label">
              Job Title
            </label>
            <input
              id="prof-title"
              type="text"
              value={jobTitle}
              onChange={(e) => setJobTitle(e.target.value)}
              placeholder="Software Engineer"
              className="tl-input"
            />
          </div>

          <p className="text-[11px] text-slate-400">
            Member since {formatDateTime(user?.createdAt)}
          </p>

          <Button type="submit" loading={savingProfile}>
            Save Profile
          </Button>
        </form>

        <div className="space-y-6">
          <form onSubmit={handleChangePassword} className="tl-card space-y-4 p-5">
            <div className="flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-indigo-500" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Change Password
              </h2>
            </div>

            <div>
              <label htmlFor="cur-pass" className="tl-label">
                Current Password
              </label>
              <input
                id="cur-pass"
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="tl-input"
              />
            </div>

            <div>
              <label htmlFor="new-pass" className="tl-label">
                New Password
              </label>
              <input
                id="new-pass"
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Minimum 8 characters"
                className="tl-input"
              />
            </div>

            <Button type="submit" variant="secondary" loading={savingPassword}>
              Update Password
            </Button>
          </form>

          <div className="tl-card p-5 space-y-3">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-emerald-500" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {user?.role} Permissions
              </h2>
            </div>
            <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
              {(ROLE_PERMISSIONS[user?.role] || []).map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <span className="mt-1 h-1.5 w-1.5 rounded-full bg-indigo-500 shrink-0" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
