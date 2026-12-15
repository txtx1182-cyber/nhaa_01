import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { FileText, FileDown, AlertTriangle, ShieldAlert, CheckCircle2 } from 'lucide-react';
import { api } from '../services/api.js';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { LANGUAGE_LABELS, LEGAL_MEDICAL_DISCLAIMER } from '../utils/constants.js';

export function CaseReportViewerPage() {
  const { caseId } = useParams();
  const [reports, setReports] = useState([]);
  const [bundle, setBundle] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setLoading(true);
    setError('');
    if (!caseId) {
      api
        .listReports()
        .then((res) => setReports(res.reports || []))
        .catch((err) => setError(err.message))
        .finally(() => setLoading(false));
    } else {
      api
        .getReportBundle(caseId)
        .then((res) => setBundle(res))
        .catch((err) => setError(err.message))
        .finally(() => setLoading(false));
    }
  }, [caseId]);

  if (!caseId) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-[#164B8C]">Case Report Viewer</h1>
          <p className="text-sm text-slate-600">
            Select a case to inspect its structured 9-section incident documentation report.
          </p>
        </div>

        {error && (
          <div className="p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-sm">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {loading ? (
            <p className="text-sm text-slate-500">Loading case reports...</p>
          ) : (
            reports.map((r) => (
              <div key={r.id} className="nhaa-card p-5 flex items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-[#164B8C]">{r.case_number}</span>
                    <StatusBadge status={r.status} />
                  </div>
                  <div className="text-xs text-slate-600">
                    {LANGUAGE_LABELS[r.preferred_language]} • Approval:{' '}
                    {r.latest_approval_status ? r.latest_approval_status.toUpperCase() : 'PENDING'} •{' '}
                    Exports: {r.export_count}
                  </div>
                </div>
                <div className="flex gap-2">
                  <Link to={`/cases/${r.id}/report`} className="nhaa-btn-secondary text-xs py-2">
                    <FileText className="w-3.5 h-3.5" />
                    <span>View</span>
                  </Link>
                  <Link to={`/cases/${r.id}/export`} className="nhaa-btn-outline text-xs py-2">
                    <FileDown className="w-3.5 h-3.5" />
                    <span>PDF</span>
                  </Link>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    );
  }

  if (loading) {
    return <p className="text-sm text-slate-500">Loading structured case report...</p>;
  }

  if (error || !bundle) {
    return (
      <div className="p-4 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-sm">
        {error || 'Report not found.'}
      </div>
    );
  }

  const { caseRecord, sessions, segments, corrections, notes, summaries, latestApproval } = bundle;
  const uncertainSegments = segments.filter((s) => s.needs_verification);

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold text-[#164B8C] font-mono">
              Report: {caseRecord.case_number}
            </h1>
            <StatusBadge status={caseRecord.status} />
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Structured 9-Section Incident Documentation Record
          </p>
        </div>
        <div className="flex gap-2">
          <Link to={`/cases/${caseRecord.id}`} className="nhaa-btn-outline text-xs">
            Back to Workspace
          </Link>
          <Link to={`/cases/${caseRecord.id}/export`} className="nhaa-btn-primary text-xs">
            <FileDown className="w-3.5 h-3.5" />
            <span>Generate / Download PDF</span>
          </Link>
        </div>
      </div>

      {/* Non-diagnostic / Non-legal Disclaimer */}
      <div className="p-4 rounded-xl bg-[#EFF6FF] border border-blue-200 flex items-start gap-3">
        <ShieldAlert className="w-5 h-5 text-[#164B8C] mt-0.5 shrink-0" />
        <div className="text-xs sm:text-sm text-[#1E293B]">
          <strong>Scope & Verification Notice:</strong> {bundle.legalDisclaimer || LEGAL_MEDICAL_DISCLAIMER}
        </div>
      </div>

      {/* Sections 1-3 */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="nhaa-card p-4 space-y-1.5">
          <div className="text-xs font-bold uppercase text-[#164B8C]">1. Case Identification</div>
          <div className="font-mono text-sm font-semibold">{caseRecord.case_number}</div>
          <div className="text-xs text-slate-600">
            Recording Consent: {caseRecord.victim_consent_record ? 'Verified' : 'Missing'}
          </div>
          <div className="text-xs text-slate-600">
            Sharing Consent: {caseRecord.victim_consent_share ? 'Granted' : 'Not Granted'}
          </div>
        </div>

        <div className="nhaa-card p-4 space-y-1.5">
          <div className="text-xs font-bold uppercase text-[#164B8C]">2. Session Information</div>
          {sessions.map((s) => (
            <div key={s.id} className="text-xs text-slate-700">
              <strong>{s.session_code}</strong> ({s.status})
              <div className="text-slate-500">
                {new Date(s.started_at).toLocaleString()}
              </div>
            </div>
          ))}
        </div>

        <div className="nhaa-card p-4 space-y-1.5">
          <div className="text-xs font-bold uppercase text-[#164B8C]">3. Preferred Language</div>
          <div className="text-sm font-semibold">
            {LANGUAGE_LABELS[caseRecord.preferred_language]}
          </div>
          <div className="text-xs text-slate-500">
            Sarvam Saaras v4 STT + Sarvam Translate
          </div>
        </div>
      </div>

      {/* Section 4 & 5: Original vs Translated Transcript */}
      <div className="nhaa-card p-5 space-y-4">
        <h2 className="text-base font-semibold text-[#164B8C]">
          4 & 5. Original Transcript & English Translation (Separated)
        </h2>
        <div className="space-y-3">
          {segments.map((seg) => (
            <div key={seg.id} className="p-3.5 rounded-lg border border-slate-200 grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <div className="text-[11px] font-semibold text-slate-500 mb-1">
                  #{seg.sequence_number} • {seg.speaker.toUpperCase()} ({seg.original_language}) •{' '}
                  {new Date(seg.spoken_at || seg.created_at).toLocaleString()}
                </div>
                <p className="text-sm text-[#1E293B]">{seg.original_text}</p>
              </div>
              <div className="md:border-l md:border-slate-200 md:pl-3">
                <div className="text-[11px] font-semibold text-[#164B8C] mb-1">
                  English Translation (AI-Translated)
                </div>
                <p className="text-sm text-slate-700">{seg.english_translation || '—'}</p>
              </div>
            </div>
          ))}
        </div>
        {corrections.length > 0 && (
          <div className="pt-2 border-t border-slate-200 space-y-1.5">
            <div className="text-xs font-semibold text-emerald-800">Audited Corrections Attached:</div>
            {corrections.map((c) => (
              <div key={c.id} className="text-xs text-slate-700 bg-emerald-50 p-2 rounded border border-emerald-200">
                <strong>{c.corrector_name}:</strong> {c.corrected_text} (Reason: {c.correction_reason})
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Section 6: AI Chronological Summary */}
      <div className="nhaa-card p-5 space-y-3">
        <h2 className="text-base font-semibold text-[#164B8C]">
          6. Chronological Incident Summary (Clearly Labeled AI-Generated)
        </h2>
        {summaries[0] ? (
          <>
            <div className="p-2.5 rounded bg-amber-50 border border-amber-200 text-xs text-amber-900 font-medium">
              {summaries[0].disclaimer_text}
            </div>
            <pre className="text-xs text-slate-700 whitespace-pre-wrap font-sans bg-slate-50 p-3.5 rounded-lg border border-slate-200">
              {summaries[0].summary_text}
            </pre>
          </>
        ) : (
          <p className="text-sm text-slate-500">No summary available yet.</p>
        )}
      </div>

      {/* Section 7 & 8: Therapist Notes & Uncertain Items */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="nhaa-card p-5 space-y-3">
          <h2 className="text-base font-semibold text-[#164B8C]">7. Therapist Observations</h2>
          {notes.length === 0 ? (
            <p className="text-xs text-slate-500">No therapist observations recorded.</p>
          ) : (
            notes.map((n) => (
              <div key={n.id} className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs">
                <div className="font-semibold text-[#164B8C]">
                  {n.note_type.toUpperCase()} • {n.author_name}
                </div>
                <p className="mt-1 text-slate-700">{n.content}</p>
              </div>
            ))
          )}
        </div>

        <div className="nhaa-card p-5 space-y-3">
          <h2 className="text-base font-semibold text-[#164B8C]">
            8. Uncertain / Unverified Information
          </h2>
          {uncertainSegments.length === 0 ? (
            <p className="text-xs text-emerald-700 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" />
              <span>All segments verified; no uncertain flags remaining.</span>
            </p>
          ) : (
            uncertainSegments.map((s) => (
              <div key={s.id} className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  <strong>Segment #{s.sequence_number}:</strong> {s.uncertainty_reason}
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Section 9: Review & Authorization Status */}
      <div className="nhaa-surface-card p-5 space-y-2">
        <h2 className="text-base font-semibold text-[#164B8C]">9. Review & Authorization Status</h2>
        {latestApproval ? (
          <div className="text-sm text-[#1E293B] space-y-1">
            <div className="flex items-center gap-2">
              <StatusBadge status={latestApproval.status} />
              <span>
                Authorized by <strong>{latestApproval.approver_name}</strong> ({latestApproval.approver_license})
              </span>
            </div>
            <p className="text-xs text-slate-700">{latestApproval.authorization_notes}</p>
          </div>
        ) : (
          <p className="text-sm text-amber-800">
            Pending therapist authorization. Report cannot be exported as PDF until approved.
          </p>
        )}
      </div>
    </div>
  );
}
