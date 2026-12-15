import { useEffect, useState } from 'react';
import {
  Server,
  Users,
  Shield,
  Trash2,
  UserPlus,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import { api } from '../services/api.js';
import { useAuth } from '../context/AuthContext.jsx';

export function AdminDashboardPage() {
  const { user } = useAuth();
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  // New User Form
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState('therapist');
  const [licenseId, setLicenseId] = useState('');

  const loadOverview = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.getAdminOverview();
      setOverview(res);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOverview();
  }, []);

  const handleCreateUser = async (e) => {
    e.preventDefault();
    setError('');
    setMessage('');
    try {
      await api.createUser({
        fullName,
        email,
        password,
        role,
        licenseId: licenseId || undefined,
        preferredLanguages: ['mr-IN', 'hi-IN', 'en-IN'],
      });
      setFullName('');
      setEmail('');
      setPassword('');
      setLicenseId('');
      setMessage('Staff user created successfully.');
      await loadOverview();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleToggleUser = async (u) => {
    setError('');
    try {
      await api.toggleUserStatus(u.id, !u.is_active);
      await loadOverview();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleUpdatePolicy = async (policy, deltaDays, toggleAuto) => {
    setError('');
    try {
      await api.updateRetentionPolicy(policy.id, {
        retentionDays: Math.max(30, Number(policy.retention_days) + deltaDays),
        autoPurgeEnabled: toggleAuto ? !policy.auto_purge_enabled : policy.auto_purge_enabled,
      });
      setMessage(`Updated retention policy "${policy.policy_name}".`);
      await loadOverview();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleRetentionCheck = async (dryRun) => {
    setError('');
    setMessage('');
    try {
      const res = await api.runRetentionPurge(dryRun);
      setMessage(
        dryRun
          ? `Retention Dry-Run: ${res.eligibleCount} expired archived case(s) eligible for deletion.`
          : `Retention Purge Executed: ${res.purgedCount} expired case(s) securely deleted.`
      );
      await loadOverview();
    } catch (err) {
      setError(err.message);
    }
  };

  const isAdmin = user?.role === 'admin';

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[#164B8C]">Admin & Governance Dashboard</h1>
          <p className="text-sm text-slate-600">
            Manage RBAC personnel, inspect audit access logs, verify Sarvam AI integration, and enforce data retention.
          </p>
        </div>
        <button type="button" onClick={loadOverview} className="nhaa-btn-outline text-xs">
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Refresh</span>
        </button>
      </div>

      {error && (
        <div className="p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-sm">
          {error}
        </div>
      )}
      {message && (
        <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm">
          {message}
        </div>
      )}

      {/* System Health Cards */}
      {overview && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="nhaa-card p-5 space-y-1.5">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
              <span>PostgreSQL Persistence</span>
              <Server className="w-4 h-4 text-[#164B8C]" />
            </div>
            <div className="flex items-center gap-2 text-sm font-bold text-emerald-700">
              <CheckCircle2 className="w-4 h-4" />
              <span>
                {overview.systemHealth.database.connected ? 'Connected' : 'Disconnected'}
              </span>
            </div>
            <div className="text-xs text-slate-500">
              Total Cases: {overview.stats.totalCases} ({overview.stats.syntheticCases} synthetic demo)
            </div>
          </div>

          <div className="nhaa-card p-5 space-y-1.5">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
              <span>Sarvam AI Pipeline</span>
              <Shield className="w-4 h-4 text-[#164B8C]" />
            </div>
            <div className="flex items-center gap-2 text-sm font-bold">
              {overview.systemHealth.sarvam.configured ? (
                <span className="text-emerald-700 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" /> Live API Key Configured
                </span>
              ) : (
                <span className="text-amber-700 flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4" /> Key Missing (Set SARVAM_API_KEY)
                </span>
              )}
            </div>
            <div className="text-xs text-slate-500">
              {overview.systemHealth.sarvam.models.stt} •{' '}
              {overview.systemHealth.sarvam.models.translate} •{' '}
              {overview.systemHealth.sarvam.models.tts}
            </div>
          </div>

          <div className="nhaa-card p-5 space-y-1.5">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
              <span>Authorized Personnel</span>
              <Users className="w-4 h-4 text-[#164B8C]" />
            </div>
            <div className="text-2xl font-bold text-[#164B8C]">{overview.stats.totalUsers}</div>
            <div className="text-xs text-slate-500">Therapists, Supervisors & Admins</div>
          </div>
        </div>
      )}

      {/* User Management & Retention Policies */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Users Table + Create */}
        <div className="lg:col-span-7 nhaa-card p-5 space-y-4">
          <h2 className="text-base font-semibold text-[#164B8C]">Authorized Staff Accounts</h2>

          {isAdmin && (
            <form onSubmit={handleCreateUser} className="p-4 rounded-xl bg-[#EFF6FF] border border-blue-200 grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Full Name"
                className="px-3 py-2 rounded-lg border border-blue-200 bg-white text-sm"
              />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="staff@nhaa.org"
                className="px-3 py-2 rounded-lg border border-blue-200 bg-white text-sm"
              />
              <input
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password (min 8 chars)"
                className="px-3 py-2 rounded-lg border border-blue-200 bg-white text-sm"
              />
              <div className="flex gap-2">
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  className="px-3 py-2 rounded-lg border border-blue-200 bg-white text-sm flex-1"
                >
                  <option value="therapist">Therapist</option>
                  <option value="supervisor">Supervisor</option>
                  <option value="admin">Admin</option>
                </select>
                <input
                  type="text"
                  value={licenseId}
                  onChange={(e) => setLicenseId(e.target.value)}
                  placeholder="License ID"
                  className="px-3 py-2 rounded-lg border border-blue-200 bg-white text-sm w-28"
                />
              </div>
              <button type="submit" className="sm:col-span-2 nhaa-btn-primary text-xs">
                <UserPlus className="w-3.5 h-3.5" />
                <span>Create Staff Account</span>
              </button>
            </form>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 uppercase">
                  <th className="py-2 px-2">Name</th>
                  <th className="py-2 px-2">Email</th>
                  <th className="py-2 px-2">Role</th>
                  <th className="py-2 px-2">Status</th>
                  {isAdmin && <th className="py-2 px-2 text-right">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(overview?.users || []).map((u) => (
                  <tr key={u.id}>
                    <td className="py-2.5 px-2 font-medium">{u.full_name}</td>
                    <td className="py-2.5 px-2 text-slate-600">{u.email}</td>
                    <td className="py-2.5 px-2 capitalize">{u.role}</td>
                    <td className="py-2.5 px-2">
                      <span
                        className={`px-2 py-0.5 rounded-full ${
                          u.is_active ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {u.is_active ? 'Active' : 'Disabled'}
                      </span>
                    </td>
                    {isAdmin && (
                      <td className="py-2.5 px-2 text-right">
                        <button
                          type="button"
                          onClick={() => handleToggleUser(u)}
                          className="text-[#164B8C] hover:underline font-medium"
                        >
                          {u.is_active ? 'Disable' : 'Enable'}
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Data Retention & Deletion Policies */}
        <div className="lg:col-span-5 nhaa-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-[#164B8C]">
              Data Retention & Deletion Policies
            </h2>
          </div>

          <div className="space-y-3">
            {(overview?.retentionPolicies || []).map((p) => (
              <div key={p.id} className="p-3.5 rounded-xl border border-slate-200 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-[#1E293B]">{p.policy_name}</span>
                  <span className="text-xs font-mono px-2 py-0.5 rounded bg-[#EFF6FF] text-[#164B8C]">
                    {p.retention_days} days
                  </span>
                </div>
                <p className="text-xs text-slate-600">{p.description}</p>
                {isAdmin && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => handleUpdatePolicy(p, 30, false)}
                      className="nhaa-btn-outline text-[11px] py-1 px-2"
                    >
                      +30d
                    </button>
                    <button
                      type="button"
                      onClick={() => handleUpdatePolicy(p, -30, false)}
                      className="nhaa-btn-outline text-[11px] py-1 px-2"
                    >
                      -30d
                    </button>
                    <button
                      type="button"
                      onClick={() => handleUpdatePolicy(p, 0, true)}
                      className="nhaa-btn-secondary text-[11px] py-1 px-2"
                    >
                      Auto-Purge: {p.auto_purge_enabled ? 'ON' : 'OFF'}
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>

          {isAdmin && (
            <div className="pt-2 border-t border-slate-200 flex gap-2">
              <button
                type="button"
                onClick={() => handleRetentionCheck(true)}
                className="nhaa-btn-outline text-xs flex-1"
              >
                Dry-Run Expired Check
              </button>
              <button
                type="button"
                onClick={() => handleRetentionCheck(false)}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-rose-50 text-rose-800 border border-rose-200 text-xs font-medium hover:bg-rose-100"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Purge Expired</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Audit Access Logs */}
      <div className="nhaa-card p-5 space-y-3">
        <h2 className="text-base font-semibold text-[#164B8C]">Security & Access Audit Logs</h2>
        {loading ? (
          <p className="text-sm text-slate-500">Loading audit logs...</p>
        ) : (
          <div className="overflow-x-auto max-h-80 overflow-y-auto">
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 uppercase">
                  <th className="py-2 px-3">Timestamp</th>
                  <th className="py-2 px-3">Actor</th>
                  <th className="py-2 px-3">Role</th>
                  <th className="py-2 px-3">Action</th>
                  <th className="py-2 px-3">Resource</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(overview?.accessLogs || []).map((log) => (
                  <tr key={log.id}>
                    <td className="py-2 px-3 text-slate-500 whitespace-nowrap">
                      {new Date(log.created_at).toLocaleString()}
                    </td>
                    <td className="py-2 px-3">{log.actor_name || log.actor_email || 'Session/System'}</td>
                    <td className="py-2 px-3 capitalize">{log.user_role}</td>
                    <td className="py-2 px-3 font-mono font-semibold text-[#164B8C]">{log.action}</td>
                    <td className="py-2 px-3 font-mono text-slate-600">
                      {log.resource_type} {log.resource_id ? `• ${log.resource_id}` : ''}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
