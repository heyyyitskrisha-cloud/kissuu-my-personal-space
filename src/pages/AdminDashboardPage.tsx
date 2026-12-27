import { useEffect, useMemo, useState } from 'react';
import { Check, Copy, RefreshCw, Search, ShieldCheck, Trash2, UserCheck, UserX, Users } from 'lucide-react';
import { MAIN_ADMIN_EMAIL } from '../lib/firebase';
import { adminDeleteUser, adminListUsers, adminSetUserStatus } from '../lib/firestoreStore';
import type { AdminUserRow, UserProfile } from '../lib/types';

export function AdminDashboardPage({ user }: { user: UserProfile }) {
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [copiedUid, setCopiedUid] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const list = await adminListUsers();
      setUsers(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load registered users.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.uid.toLowerCase().includes(q)
    );
  }, [users, search]);

  const counts = useMemo(() => {
    const total = users.length;
    const active = users.filter((u) => u.status === 'active').length;
    const disabled = users.filter((u) => u.status === 'disabled').length;
    return { total, active, disabled };
  }, [users]);

  const toggleStatus = async (row: AdminUserRow) => {
    if (row.uid === user.uid || row.email === MAIN_ADMIN_EMAIL) return;
    const nextStatus = row.status === 'active' ? 'disabled' : 'active';
    setBusyUid(row.uid);
    setError('');
    setNotice('');
    try {
      await adminSetUserStatus(row.uid, nextStatus);
      setUsers((prev) => prev.map((u) => (u.uid === row.uid ? { ...u, status: nextStatus } : u)));
      setNotice(`${row.name}'s account is now ${nextStatus}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update account status.');
    } finally {
      setBusyUid(null);
    }
  };

  const removeUser = async (row: AdminUserRow) => {
    if (row.uid === user.uid || row.email === MAIN_ADMIN_EMAIL) return;
    setBusyUid(row.uid);
    setError('');
    setNotice('');
    try {
      await adminDeleteUser(row.uid);
      setUsers((prev) => prev.filter((u) => u.uid !== row.uid));
      setNotice(`Removed profile metadata for ${row.email}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not remove user profile.');
    } finally {
      setBusyUid(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[var(--text-primary)]">
            Admin Dashboard
          </h1>
          <p className="text-sm text-[var(--text-muted)]">
            Manage registered accounts and account status for KISSUU – My Personal Space.
          </p>
        </div>
        <button
          type="button"
          onClick={load}
          disabled={loading}
          className="kissuu-btn-secondary px-4 py-2 rounded-xl text-xs font-medium inline-flex items-center gap-1.5"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
        </button>
      </div>

      {/* Privacy Guarantee Notice */}
      <div className="kissuu-card rounded-2xl p-4 flex items-start gap-3 border border-[var(--accent)]/25 bg-[var(--accent-soft)]/50">
        <ShieldCheck className="w-5 h-5 text-[var(--accent)] shrink-0 mt-0.5" />
        <div className="text-xs text-[var(--text-secondary)] leading-relaxed">
          <p className="font-semibold text-[var(--text-primary)] mb-0.5">Strict User Privacy Enforced</p>
          Firestore Security Rules block Admin accounts from reading any user&apos;s private diary entries, photos, notes, mood logs, office records, letters, or AI conversations. This dashboard only shows account metadata.
        </div>
      </div>

      {/* KPIs */}
      <div className="grid sm:grid-cols-3 gap-4">
        <div className="kissuu-card rounded-2xl p-5 flex items-center justify-between">
          <div>
            <p className="text-xs text-[var(--text-muted)]">Total Registered Users</p>
            <p className="font-display text-3xl font-semibold text-[var(--text-primary)] mt-1">{counts.total}</p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center">
            <Users className="w-5 h-5" />
          </div>
        </div>
        <div className="kissuu-card rounded-2xl p-5 flex items-center justify-between">
          <div>
            <p className="text-xs text-[var(--text-muted)]">Active Accounts</p>
            <p className="font-display text-3xl font-semibold text-[var(--text-primary)] mt-1">{counts.active}</p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-[#e7f4ec] dark:bg-[#1f3328] text-[#356c4d] dark:text-[#8fd1aa] flex items-center justify-center">
            <UserCheck className="w-5 h-5" />
          </div>
        </div>
        <div className="kissuu-card rounded-2xl p-5 flex items-center justify-between">
          <div>
            <p className="text-xs text-[var(--text-muted)]">Disabled Accounts</p>
            <p className="font-display text-3xl font-semibold text-[var(--text-primary)] mt-1">{counts.disabled}</p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-[#fcebed] dark:bg-[#3a2024] text-[#8c3242] dark:text-[#f2aab6] flex items-center justify-center">
            <UserX className="w-5 h-5" />
          </div>
        </div>
      </div>

      {notice && (
        <div className="text-xs px-4 py-2.5 rounded-xl bg-[var(--accent-soft)] text-[var(--text-primary)]">{notice}</div>
      )}
      {error && (
        <div className="text-xs px-4 py-2.5 rounded-xl bg-[#fcebed] dark:bg-[#3a2024] text-[#8c3242] dark:text-[#f2aab6]">
          {error}
        </div>
      )}

      {/* Users Table */}
      <section className="kissuu-card rounded-2xl overflow-hidden">
        <div className="p-4 border-b border-[var(--border-hairline)] flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-xl font-semibold text-[var(--text-primary)]">Registered Accounts</h2>
          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, email, or UID…"
              className="w-full pl-9 pr-3 py-2 rounded-xl text-xs kissuu-input"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[var(--bg-subtle)] text-[var(--text-muted)] uppercase tracking-wider text-[10px]">
              <tr>
                <th className="py-3 px-4">User</th>
                <th className="py-3 px-4">Email</th>
                <th className="py-3 px-4">UID</th>
                <th className="py-3 px-4">Role</th>
                <th className="py-3 px-4">Registered</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-hairline)]">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-[var(--text-muted)]">
                    Loading registered users…
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-[var(--text-muted)]">
                    No matching accounts found.
                  </td>
                </tr>
              ) : (
                filtered.map((row) => {
                  const isSelfAdmin = row.uid === user.uid || row.email === MAIN_ADMIN_EMAIL;
                  return (
                    <tr key={row.uid} className="hover:bg-[var(--bg-subtle)]/50 transition-colors">
                      <td className="py-3 px-4 font-medium text-[var(--text-primary)] whitespace-nowrap">
                        {row.name}
                      </td>
                      <td className="py-3 px-4 text-[var(--text-secondary)] whitespace-nowrap">
                        {row.email}
                      </td>
                      <td className="py-3 px-4 font-mono-data text-[11px] text-[var(--text-muted)] whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5">
                          {row.uid.slice(0, 10)}…
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard.writeText(row.uid);
                              setCopiedUid(row.uid);
                              setTimeout(() => setCopiedUid(null), 1500);
                            }}
                            title="Copy full UID"
                            className="hover:text-[var(--text-primary)]"
                          >
                            {copiedUid === row.uid ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                          </button>
                        </span>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-medium capitalize ${
                            row.role === 'admin'
                              ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                              : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)]'
                          }`}
                        >
                          {row.role}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-[var(--text-muted)] whitespace-nowrap">
                        {new Date(row.createdAt).toLocaleDateString()}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-medium capitalize ${
                            row.status === 'active'
                              ? 'bg-[#e7f4ec] dark:bg-[#1f3328] text-[#356c4d] dark:text-[#8fd1aa]'
                              : 'bg-[#fcebed] dark:bg-[#3a2024] text-[#8c3242] dark:text-[#f2aab6]'
                          }`}
                        >
                          {row.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        {isSelfAdmin ? (
                          <span className="text-[11px] text-[var(--text-muted)]">Main Admin</span>
                        ) : (
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              disabled={busyUid === row.uid}
                              onClick={() => toggleStatus(row)}
                              className="kissuu-btn-secondary px-2.5 py-1.5 rounded-lg text-[11px] font-medium disabled:opacity-50"
                            >
                              {row.status === 'active' ? 'Disable' : 'Enable'}
                            </button>
                            <button
                              type="button"
                              disabled={busyUid === row.uid}
                              onClick={() => removeUser(row)}
                              title="Delete account metadata"
                              className="p-1.5 rounded-lg text-[#a2524c] hover:bg-[#fcebed] dark:hover:bg-[#3a2024] disabled:opacity-50"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
