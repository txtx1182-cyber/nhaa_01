import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  Activity,
  UserPlus,
  Send,
  AlertTriangle,
  RefreshCw,
  FolderKanban,
  ArrowRight,
} from 'lucide-react';
import { api } from '../services/api.js';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { LANGUAGE_LABELS } from '../utils/constants.js';

export function ActiveSessionPage() {
  const { sessionId } = useParams();
  const [sessions, setSessions] = useState([]);
  const [detail, setDetail] = useState(null);
  const [messageText, setMessageText] = useState('');
  const [translateReply, setTranslateReply] = useState(true);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  const loadList = async () => {
    setLoading(true);
    try {
      const res = await api.listSessions();
      setSessions(res.sessions || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const loadDetail = async (id) => {
    setLoading(true);
    try {
      const res = await api.getSessionDetail(id);
      setDetail(res);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (sessionId) {
      loadDetail(sessionId);
    } else {
      loadList();
    }
  }, [sessionId]);

  const handleAssignSelf = async () => {
    if (!sessionId) return;
    try {
      await api.assignSession(sessionId);
      await loadDetail(sessionId);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleSendTherapistMessage = async (e) => {
    e.preventDefault();
    if (!messageText.trim() || !sessionId) return;
    setSending(true);
    setError('');
    try {
      await api.sendTherapistMessage(sessionId, {
        text: messageText.trim(),
        translateToVictimLanguage: translateReply,
      });
      setMessageText('');
      await loadDetail(sessionId);
    } catch (err) {
      setError(err.message);
    } finally {
      setSending(false);
    }
  };

  // Directory mode (/sessions)
  if (!sessionId) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-[#164B8C]">Active & Recent Sessions</h1>
            <p className="text-sm text-slate-600">
              Monitor ongoing multilingual support sessions and respond directly when escalation occurs.
            </p>
          </div>
          <button type="button" onClick={loadList} className="nhaa-btn-outline text-xs">
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>
        </div>

        {error && (
          <div className="p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-sm">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {loading ? (
            <p className="text-sm text-slate-500">Loading sessions...</p>
          ) : (
            sessions.map((s) => (
              <div key={s.id} className="nhaa-card p-5 flex flex-col justify-between gap-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-bold text-[#164B8C]">{s.case_number}</span>
                    <StatusBadge status={s.status} />
                  </div>
                  <div className="text-xs text-slate-600 space-y-1">
                    <div>
                      Session: <strong>{s.session_code}</strong> •{' '}
                      {LANGUAGE_LABELS[s.preferred_language] || s.preferred_language}
                    </div>
                    <div>Started: {new Date(s.started_at).toLocaleString()}</div>
                    <div>
                      Therapist: {s.assigned_therapist_name || 'Unassigned'} • Victim entries:{' '}
                      {s.victim_segment_count}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Link to={`/sessions/${s.id}`} className="nhaa-btn-primary text-xs flex-1">
                    <Activity className="w-3.5 h-3.5" />
                    <span>Open Session Interface</span>
                  </Link>
                  <Link to={`/cases/${s.case_id}`} className="nhaa-btn-outline text-xs">
                    <FolderKanban className="w-3.5 h-3.5" />
                    <span>Case</span>
                  </Link>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    );
  }

  // Specific Session Monitor (/sessions/:sessionId)
  const session = detail?.session;
  const segments = detail?.segments || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl sm:text-2xl font-bold text-[#164B8C]">
              Active Session {session?.session_code || ''}
            </h1>
            {session && <StatusBadge status={session.status} />}
          </div>
          {session && (
            <p className="text-xs sm:text-sm text-slate-600 mt-1">
              Case <span className="font-mono font-semibold">{session.case_number}</span> •{' '}
              {LANGUAGE_LABELS[session.preferred_language]} • Assigned:{' '}
              {session.assigned_therapist_name || 'Unassigned'}
            </p>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => loadDetail(sessionId)} className="nhaa-btn-outline text-xs">
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh Feed</span>
          </button>
          <button type="button" onClick={handleAssignSelf} className="nhaa-btn-secondary text-xs">
            <UserPlus className="w-3.5 h-3.5" />
            <span>Assign to Me</span>
          </button>
          {session && (
            <Link to={`/cases/${session.case_id}`} className="nhaa-btn-primary text-xs">
              <span>Open Case Management</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          )}
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-sm">
          {error}
        </div>
      )}

      {session?.escalation_level && session.escalation_level !== 'none' && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-rose-700 mt-0.5 shrink-0" />
          <div className="text-sm text-rose-900">
            <strong>Escalation Flag ({session.escalation_level.toUpperCase()}):</strong>{' '}
            {session.escalation_reason}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 nhaa-card p-5 space-y-4">
          <h2 className="text-base font-semibold text-[#164B8C]">Live Session Transcript Timeline</h2>
          {loading ? (
            <p className="text-sm text-slate-500">Loading timeline...</p>
          ) : (
            <div className="space-y-3 max-h-[560px] overflow-y-auto pr-1">
              {segments.map((seg) => (
                <div
                  key={seg.id}
                  className={`p-4 rounded-xl border ${
                    seg.speaker === 'victim'
                      ? 'bg-white border-blue-200'
                      : seg.speaker === 'therapist'
                      ? 'bg-emerald-50/50 border-emerald-200'
                      : 'bg-[#EFF6FF] border-blue-100'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="font-semibold text-[#164B8C] uppercase">
                      {seg.speaker} ({seg.original_language} • {seg.input_mode})
                    </span>
                    <span className="text-slate-500">
                      {new Date(seg.spoken_at || seg.created_at).toLocaleTimeString()}
                    </span>
                  </div>
                  <p className="text-sm text-[#1E293B] whitespace-pre-line">{seg.original_text}</p>
                  {seg.english_translation && seg.original_language !== 'en-IN' && (
                    <div className="mt-2 pt-2 border-t border-slate-200 text-xs text-slate-600">
                      <strong>English Translation:</strong> {seg.english_translation}
                    </div>
                  )}
                  {seg.needs_verification && (
                    <div className="mt-2 text-xs text-amber-800 bg-amber-50 px-2.5 py-1 rounded border border-amber-200">
                      Uncertain segment: {seg.uncertainty_reason}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-4 space-y-4">
          <form onSubmit={handleSendTherapistMessage} className="nhaa-card p-5 space-y-3">
            <h2 className="text-base font-semibold text-[#164B8C]">
              Send Therapist Response
            </h2>
            <p className="text-xs text-slate-600">
              Your response will appear in the victim’s active session record. Enable translation to
              send it in {session?.preferred_language || 'their preferred language'} via Sarvam Translate.
            </p>
            <textarea
              rows={4}
              value={messageText}
              onChange={(e) => setMessageText(e.target.value)}
              placeholder="Write a calm, supportive message..."
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:border-[#164B8C]"
            />
            <label className="flex items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={translateReply}
                onChange={(e) => setTranslateReply(e.target.checked)}
                className="rounded border-slate-300"
              />
              <span>Translate to victim’s native language</span>
            </label>
            <button
              type="submit"
              disabled={sending || !messageText.trim()}
              className="nhaa-btn-primary w-full"
            >
              <Send className="w-4 h-4" />
              <span>{sending ? 'Sending...' : 'Send Therapist Message'}</span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
