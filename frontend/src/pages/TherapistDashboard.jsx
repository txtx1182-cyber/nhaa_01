import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Search,
  ArrowRight,
  FileText,
} from 'lucide-react';
import { api } from '../services/api.js';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { LANGUAGE_LABELS } from '../utils/constants.js';
import { useAuth } from '../context/AuthContext.jsx';

export function TherapistDashboard() {
  const { user } = useAuth();
  const [metrics, setMetrics] = useState(null);
  const [sessions, setSessions] = useState([]);
  const [cases, setCases] = useState([]);
  const [searchCaseId, setSearchCaseId] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadDashboard = async (search = '') => {
    setLoading(true);
    setError('');
    try {
      const [summaryRes, sessionsRes, casesRes] = await Promise.all([
        api.getDashboardSummary(),
        api.listSessions(),
        api.listCases({ search }),
      ]);
      setMetrics(summaryRes.metrics);
      setSessions(sessionsRes.sessions || []);
      setCases(casesRes.cases || []);
    } catch (err) {
      setError(err.message || 'Failed to load therapist dashboard.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  const handleSearch = (e) => {
    e.preventDefault();
    loadDashboard(searchCaseId.trim());
  };

  const activeSessions = sessions.filter((s) =>
    ['active', 'paused', 'escalated'].includes(s.status)
  );
  const pendingReviewCases = cases.filter((c) =>
    ['pending_review', 'in_review'].includes(c.status)
  );
  const completedSessions = sessions.filter((s) => s.status === 'completed');

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#164B8C]">Therapist Dashboard</h1>
          <p className="text-sm text-slate-600">
            Welcome, {user?.fullName}. Monitor active sessions, review transcripts, and authorize reports.
          </p>
        </div>

        <form onSubmit={handleSearch} className="flex items-center gap-2">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchCaseId}
              onChange={(e) => setSearchCaseId(e.target.value)}
              placeholder="Search Case ID (e.g. NHAA-2026)"
              className="pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-sm w-64 focus:border-[#164B8C]"
            />
          </div>
          <button type="submit" className="nhaa-btn-primary py-2">
            Search
          </button>
        </form>
      </div>

      {error && (
        <div role="alert" className="p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-sm">
          {error}
        </div>
      )}

      {/* Metrics Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="nhaa-card p-5">
          <div className="flex items-center justify-between text-slate-600 text-xs font-medium">
            <span>Active / Escalated Sessions</span>
            <Activity className="w-4 h-4 text-[#164B8C]" />
          </div>
          <div className="mt-2 text-2xl font-bold text-[#164B8C]">
            {metrics?.activeSessions ?? '—'}
          </div>
        </div>

        <div className="nhaa-card p-5">
          <div className="flex items-center justify-between text-slate-600 text-xs font-medium">
            <span>Pending Transcript Reviews</span>
            <Clock className="w-4 h-4 text-amber-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-[#1E293B]">
            {metrics?.pendingReviews ?? '—'}
          </div>
        </div>

        <div className="nhaa-card p-5">
          <div className="flex items-center justify-between text-slate-600 text-xs font-medium">
            <span>Completed Sessions</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-[#1E293B]">
            {metrics?.completedSessions ?? '—'}
          </div>
        </div>

        <div className="nhaa-card p-5">
          <div className="flex items-center justify-between text-slate-600 text-xs font-medium">
            <span>Urgent Escalations</span>
            <AlertTriangle className="w-4 h-4 text-rose-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-rose-700">
            {metrics?.urgentEscalations ?? '—'}
          </div>
        </div>
      </div>

      {/* Active & Pending Queues */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Active Sessions Queue */}
        <section className="nhaa-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-[#164B8C]">Active & Escalated Sessions</h2>
            <Link to="/sessions" className="text-xs font-medium text-[#164B8C] hover:underline">
              View All
            </Link>
          </div>

          {loading ? (
            <p className="text-sm text-slate-500">Loading active sessions...</p>
          ) : activeSessions.length === 0 ? (
            <p className="text-sm text-slate-500">No active live sessions right now.</p>
          ) : (
            <div className="space-y-3">
              {activeSessions.map((s) => (
                <div
                  key={s.id}
                  className="p-3.5 rounded-xl bg-[#EFF6FF] border border-blue-200 flex items-center justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-sm font-semibold text-[#164B8C]">
                        {s.case_number}
                      </span>
                      <StatusBadge status={s.status} />
                    </div>
                    <div className="text-xs text-slate-600">
                      Session {s.session_code} • {LANGUAGE_LABELS[s.preferred_language] || s.preferred_language} •{' '}
                      {new Date(s.started_at).toLocaleString()}
                    </div>
                  </div>
                  <Link to={`/sessions/${s.id}`} className="nhaa-btn-primary text-xs py-2 shrink-0">
                    <span>Open Session</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Pending Transcript Reviews */}
        <section className="nhaa-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-[#164B8C]">Pending Transcript Reviews</h2>
            <Link to="/cases" className="text-xs font-medium text-[#164B8C] hover:underline">
              Open Case Manager
            </Link>
          </div>

          {loading ? (
            <p className="text-sm text-slate-500">Loading pending reviews...</p>
          ) : pendingReviewCases.length === 0 ? (
            <p className="text-sm text-slate-500">All completed intake transcripts have been reviewed.</p>
          ) : (
            <div className="space-y-3">
              {pendingReviewCases.map((c) => (
                <div
                  key={c.id}
                  className="p-3.5 rounded-xl bg-white border border-slate-200 flex items-center justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-semibold text-[#164B8C]">
                        {c.case_number}
                      </span>
                      <StatusBadge status={c.status} />
                      {Number(c.unverified_segments_count) > 0 && (
                        <span className="text-[11px] px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200">
                          {c.unverified_segments_count} uncertain
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-600">
                      {LANGUAGE_LABELS[c.preferred_language] || c.preferred_language} • Updated{' '}
                      {new Date(c.updated_at).toLocaleString()}
                    </div>
                  </div>
                  <Link to={`/cases/${c.id}`} className="nhaa-btn-secondary text-xs py-2 shrink-0">
                    <FileText className="w-3.5 h-3.5" />
                    <span>Review</span>
                  </Link>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Case History & Completed Sessions Table */}
      <section className="nhaa-card p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-[#164B8C]">Case History & Documentation Status</h2>
          <span className="text-xs text-slate-500">
            {cases.length} total cases • {completedSessions.length} completed sessions
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                <th className="py-2.5 px-3">Case ID</th>
                <th className="py-2.5 px-3">Victim Language</th>
                <th className="py-2.5 px-3">Documentation Status</th>
                <th className="py-2.5 px-3">Escalation</th>
                <th className="py-2.5 px-3">Last Session Timestamp</th>
                <th className="py-2.5 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {cases.map((c) => (
                <tr key={c.id} className="hover:bg-[#EFF6FF]/50">
                  <td className="py-3 px-3 font-mono font-semibold text-[#164B8C]">
                    {c.case_number}
                    {c.is_synthetic_demo && (
                      <span className="ml-2 text-[10px] font-sans px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                        DEMO
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-3 text-slate-700">
                    {LANGUAGE_LABELS[c.preferred_language] || c.preferred_language}
                  </td>
                  <td className="py-3 px-3">
                    <StatusBadge status={c.status} />
                  </td>
                  <td className="py-3 px-3">
                    <StatusBadge status={c.escalation_level} />
                  </td>
                  <td className="py-3 px-3 text-xs text-slate-600">
                    {c.last_session_at ? new Date(c.last_session_at).toLocaleString() : '—'}
                  </td>
                  <td className="py-3 px-3 text-right space-x-2">
                    <Link to={`/cases/${c.id}`} className="text-xs font-medium text-[#164B8C] hover:underline">
                      Manage
                    </Link>
                    <Link
                      to={`/cases/${c.id}/report`}
                      className="text-xs font-medium text-slate-600 hover:text-[#164B8C] hover:underline"
                    >
                      Report
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
