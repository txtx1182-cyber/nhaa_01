import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  Search,
  AlertTriangle,
  Edit3,
  CheckCircle2,
  FileText,
  FileDown,
  RefreshCw,
  MessageSquarePlus,
  ShieldCheck,
} from 'lucide-react';
import { api } from '../services/api.js';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { LANGUAGE_LABELS } from '../utils/constants.js';

export function CaseManagementPage() {
  const { caseId } = useParams();

  // Directory State
  const [cases, setCases] = useState([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [langFilter, setLangFilter] = useState('');

  // Detail State
  const [bundle, setBundle] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  // Audited Correction Modal State
  const [editingSeg, setEditingSeg] = useState(null);
  const [correctedText, setCorrectedText] = useState('');
  const [correctedEnglish, setCorrectedEnglish] = useState('');
  const [correctionReason, setCorrectionReason] = useState('');
  const [clearUncertainty, setClearUncertainty] = useState(true);

  // Notes & Approval State
  const [noteType, setNoteType] = useState('observation');
  const [noteContent, setNoteContent] = useState('');
  const [approvalNotes, setApprovalNotes] = useState('');

  const loadDirectory = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.listCases({
        search: search.trim(),
        status: statusFilter,
        language: langFilter,
      });
      setCases(res.cases || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const loadCase = async (id) => {
    setLoading(true);
    setError('');
    try {
      const res = await api.getCaseDetail(id);
      setBundle(res);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (caseId) {
      loadCase(caseId);
    } else {
      loadDirectory();
    }
  }, [caseId]);

  const handleOpenCorrection = (seg) => {
    setEditingSeg(seg);
    setCorrectedText(seg.original_text);
    setCorrectedEnglish(seg.english_translation || '');
    setCorrectionReason('');
    setClearUncertainty(true);
  };

  const handleSubmitCorrection = async (e) => {
    e.preventDefault();
    if (!editingSeg || !bundle) return;
    setError('');
    try {
      await api.correctTranscriptSegment(bundle.caseRecord.id, editingSeg.id, {
        correctedText,
        correctedEnglishTranslation: correctedEnglish || undefined,
        correctionReason,
        clearUncertainty,
        retranslateWithSarvam: true,
      });
      setEditingSeg(null);
      setFeedback('Audited transcript correction saved. Original statement preserved unmodified.');
      await loadCase(bundle.caseRecord.id);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleAddNote = async (e) => {
    e.preventDefault();
    if (!noteContent.trim() || !bundle) return;
    setError('');
    try {
      await api.addTherapistNote(bundle.caseRecord.id, {
        noteType,
        content: noteContent.trim(),
      });
      setNoteContent('');
      setFeedback('Therapist observation saved.');
      await loadCase(bundle.caseRecord.id);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleRegenerateSummary = async () => {
    if (!bundle) return;
    setError('');
    try {
      await api.regenerateCaseSummary(bundle.caseRecord.id);
      setFeedback('AI-assisted chronological summary regenerated from recorded statements.');
      await loadCase(bundle.caseRecord.id);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleApproveCase = async (status) => {
    if (!bundle) return;
    if (!approvalNotes.trim()) {
      setError('Please enter authorization notes before approving or rejecting the report.');
      return;
    }
    setError('');
    try {
      await api.approveCaseReport(bundle.caseRecord.id, {
        status,
        authorizationNotes: approvalNotes.trim(),
      });
      setApprovalNotes('');
      setFeedback(`Case report status updated to: ${status.toUpperCase()}`);
      await loadCase(bundle.caseRecord.id);
    } catch (err) {
      setError(err.message);
    }
  };

  // Directory View (/cases)
  if (!caseId) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-[#164B8C]">Case Management</h1>
          <p className="text-sm text-slate-600">
            Search cases by ID, verify multilingual transcripts, add clinical notes, and approve reports.
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            loadDirectory();
          }}
          className="nhaa-card p-4 grid grid-cols-1 sm:grid-cols-4 gap-3"
        >
          <div className="relative sm:col-span-2">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Case ID (e.g. NHAA-2026-MR1001)"
              className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
          >
            <option value="">All Statuses</option>
            <option value="active">Active</option>
            <option value="pending_review">Pending Review</option>
            <option value="in_review">In Review</option>
            <option value="approved">Approved</option>
          </select>
          <div className="flex gap-2">
            <select
              value={langFilter}
              onChange={(e) => setLangFilter(e.target.value)}
              className="flex-1 px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
            >
              <option value="">All Languages</option>
              <option value="mr-IN">Marathi</option>
              <option value="hi-IN">Hindi</option>
              <option value="en-IN">English</option>
            </select>
            <button type="submit" className="nhaa-btn-primary py-2">
              Filter
            </button>
          </div>
        </form>

        {error && (
          <div className="p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-sm">
            {error}
          </div>
        )}

        <div className="nhaa-card overflow-x-auto">
          <table className="w-full text-sm text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs uppercase text-slate-500 bg-slate-50/70">
                <th className="py-3 px-4">Case ID</th>
                <th className="py-3 px-4">Language</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Uncertain Items</th>
                <th className="py-3 px-4">Consent</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-slate-500">
                    Loading cases...
                  </td>
                </tr>
              ) : cases.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-slate-500">
                    No cases matched your search criteria.
                  </td>
                </tr>
              ) : (
                cases.map((c) => (
                  <tr key={c.id} className="hover:bg-[#EFF6FF]/40">
                    <td className="py-3 px-4 font-mono font-semibold text-[#164B8C]">
                      {c.case_number}
                    </td>
                    <td className="py-3 px-4">{LANGUAGE_LABELS[c.preferred_language]}</td>
                    <td className="py-3 px-4">
                      <StatusBadge status={c.status} />
                    </td>
                    <td className="py-3 px-4">
                      {Number(c.unverified_segments_count) > 0 ? (
                        <span className="text-xs px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200">
                          {c.unverified_segments_count} flagged
                        </span>
                      ) : (
                        <span className="text-xs text-slate-500">Verified</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-xs">
                      {c.victim_consent_share ? 'Share Granted' : 'Record Only'}
                    </td>
                    <td className="py-3 px-4 text-right space-x-3">
                      <Link to={`/cases/${c.id}`} className="text-xs font-semibold text-[#164B8C] hover:underline">
                        Open Workspace
                      </Link>
                      <Link to={`/cases/${c.id}/report`} className="text-xs font-medium text-slate-600 hover:underline">
                        Report
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  // Case Workspace View (/cases/:caseId)
  const caseRecord = bundle?.caseRecord;
  const segments = bundle?.segments || [];
  const corrections = bundle?.corrections || [];
  const notes = bundle?.notes || [];
  const summaries = bundle?.summaries || [];
  const approvals = bundle?.approvals || [];

  const correctionsBySegment = corrections.reduce((acc, c) => {
    acc[c.segment_id] = acc[c.segment_id] || [];
    acc[c.segment_id].push(c);
    return acc;
  }, {});

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold text-[#164B8C] font-mono">
              {caseRecord?.case_number || 'Loading Case...'}
            </h1>
            {caseRecord && <StatusBadge status={caseRecord.status} />}
            {caseRecord && <StatusBadge status={caseRecord.escalation_level} />}
          </div>
          {caseRecord && (
            <p className="text-xs sm:text-sm text-slate-600 mt-1">
              Preferred Language: <strong>{LANGUAGE_LABELS[caseRecord.preferred_language]}</strong> •
              Recording Consent: {caseRecord.victim_consent_record ? 'Verified' : 'No'} • Sharing Consent:{' '}
              {caseRecord.victim_consent_share ? 'Granted' : 'Not Granted'}
            </p>
          )}
        </div>

        {caseRecord && (
          <div className="flex flex-wrap gap-2">
            <Link to={`/cases/${caseRecord.id}/report`} className="nhaa-btn-secondary text-xs">
              <FileText className="w-3.5 h-3.5" />
              <span>Report Viewer</span>
            </Link>
            <Link to={`/cases/${caseRecord.id}/export`} className="nhaa-btn-primary text-xs">
              <FileDown className="w-3.5 h-3.5" />
              <span>PDF Export & Share</span>
            </Link>
          </div>
        )}
      </div>

      {error && (
        <div role="alert" className="p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-sm">
          {error}
        </div>
      )}
      {feedback && (
        <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm">
          {feedback}
        </div>
      )}

      {/* Side-by-side Transcript & Clinical Review */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 space-y-4">
          <div className="nhaa-card p-5 space-y-4">
            <div className="border-b border-slate-200 pb-3">
              <h2 className="text-base font-semibold text-[#164B8C]">
                Immutable Original Transcript & Side-by-Side Translation
              </h2>
              <p className="text-xs text-slate-500">
                Original statements are preserved permanently. Corrections are recorded in an audited revision log.
              </p>
            </div>

            {loading ? (
              <p className="text-sm text-slate-500">Loading transcript segments...</p>
            ) : (
              <div className="space-y-4">
                {segments.map((seg) => {
                  const segCorrs = correctionsBySegment[seg.id] || [];
                  return (
                    <div
                      key={seg.id}
                      className={`p-4 rounded-xl border ${
                        seg.needs_verification
                          ? 'bg-amber-50/40 border-amber-300'
                          : 'bg-white border-slate-200'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                        <div className="flex items-center gap-2 text-xs">
                          <span className="font-mono font-semibold text-[#164B8C]">#{seg.sequence_number}</span>
                          <span className="font-semibold uppercase text-slate-700">{seg.speaker}</span>
                          <span className="text-slate-500">({seg.original_language}, {seg.input_mode})</span>
                          {seg.confidence_score != null && (
                            <span className="text-slate-500">
                              • Conf: {Math.round(Number(seg.confidence_score) * 100)}%
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] text-slate-500">
                            {new Date(seg.spoken_at || seg.created_at).toLocaleString()}
                          </span>
                          {seg.speaker === 'victim' && seg.input_mode !== 'skipped' && (
                            <button
                              type="button"
                              onClick={() => handleOpenCorrection(seg)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#EFF6FF] text-[#164B8C] text-xs font-medium hover:bg-blue-100"
                            >
                              <Edit3 className="w-3 h-3" />
                              <span>Audited Edit</span>
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                          <div className="text-[11px] font-semibold uppercase text-slate-500 mb-1">
                            Original Statement (Immutable)
                          </div>
                          <p className="text-sm text-[#1E293B] whitespace-pre-line">{seg.original_text}</p>
                        </div>

                        <div className="p-3 rounded-lg bg-[#EFF6FF]/60 border border-blue-100">
                          <div className="text-[11px] font-semibold uppercase text-[#164B8C] mb-1">
                            English Translation ({seg.translation_model || 'Sarvam Translate'})
                          </div>
                          <p className="text-sm text-slate-700 whitespace-pre-line">
                            {seg.english_translation || '—'}
                          </p>
                        </div>
                      </div>

                      {seg.needs_verification && (
                        <div className="mt-2.5 flex items-center gap-2 text-xs text-amber-800">
                          <AlertTriangle className="w-4 h-4 shrink-0" />
                          <span>{seg.uncertainty_reason || 'Uncertain segment requires verification.'}</span>
                        </div>
                      )}

                      {segCorrs.length > 0 && (
                        <div className="mt-3 pt-2.5 border-t border-slate-200 space-y-1.5">
                          {segCorrs.map((c) => (
                            <div key={c.id} className="text-xs bg-emerald-50 border border-emerald-200 rounded-lg p-2.5">
                              <div className="font-semibold text-emerald-900">
                                Audited Correction by {c.corrector_name} ({new Date(c.created_at).toLocaleString()}):
                              </div>
                              <div className="text-slate-800 mt-0.5">{c.corrected_text}</div>
                              {c.corrected_english_translation && (
                                <div className="text-slate-600 mt-0.5">
                                  English: {c.corrected_english_translation}
                                </div>
                              )}
                              <div className="text-slate-500 mt-0.5">Reason: {c.correction_reason}</div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Right: AI Summary, Therapist Notes, Approval */}
        <div className="lg:col-span-5 space-y-5">
          {/* AI-Generated Chronological Summary */}
          <div className="nhaa-card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-[#164B8C]">
                Chronological Summary (AI-Generated)
              </h2>
              <button type="button" onClick={handleRegenerateSummary} className="nhaa-btn-outline text-xs py-1.5 px-2.5">
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Refresh</span>
              </button>
            </div>
            {summaries[0] ? (
              <div className="space-y-2">
                <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-[11px] font-medium text-amber-900">
                  {summaries[0].disclaimer_text}
                </div>
                <pre className="text-xs text-slate-700 whitespace-pre-wrap font-sans bg-slate-50 p-3 rounded-lg border border-slate-200">
                  {summaries[0].summary_text}
                </pre>
              </div>
            ) : (
              <p className="text-xs text-slate-500">No summary generated yet. Click Refresh to synthesize.</p>
            )}
          </div>

          {/* Add Therapist Note */}
          <form onSubmit={handleAddNote} className="nhaa-card p-5 space-y-3">
            <h2 className="text-base font-semibold text-[#164B8C] flex items-center gap-2">
              <MessageSquarePlus className="w-4 h-4" />
              <span>Add Therapist Observation</span>
            </h2>
            <select
              value={noteType}
              onChange={(e) => setNoteType(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
            >
              <option value="observation">Clinical Observation</option>
              <option value="safety_plan">Safety Plan Note</option>
              <option value="review_comment">Transcript Review Comment</option>
              <option value="escalation_note">Escalation Follow-Up</option>
            </select>
            <textarea
              rows={3}
              required
              value={noteContent}
              onChange={(e) => setNoteContent(e.target.value)}
              placeholder="Document objective observations without unsupported diagnoses..."
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
            <button type="submit" className="nhaa-btn-secondary w-full">
              Save Observation
            </button>

            {notes.length > 0 && (
              <div className="pt-3 border-t border-slate-200 space-y-2 max-h-56 overflow-y-auto">
                {notes.map((n) => (
                  <div key={n.id} className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs">
                    <div className="font-semibold text-[#164B8C]">
                      {n.note_type.replace('_', ' ').toUpperCase()} • {n.author_name}
                    </div>
                    <p className="text-slate-700 mt-1">{n.content}</p>
                    <div className="text-[10px] text-slate-400 mt-1">
                      {new Date(n.created_at).toLocaleString()}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </form>

          {/* Therapist Authorization & Approval */}
          <div className="nhaa-surface-card p-5 space-y-3">
            <h2 className="text-base font-semibold text-[#164B8C] flex items-center gap-2">
              <ShieldCheck className="w-4 h-4" />
              <span>Therapist Report Authorization</span>
            </h2>
            {approvals[0] && (
              <div className="p-3 rounded-lg bg-white border border-blue-200 text-xs space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[#164B8C]">Latest Decision:</span>
                  <StatusBadge status={approvals[0].status} />
                </div>
                <div>By: {approvals[0].approver_name}</div>
                <div className="text-slate-600">{approvals[0].authorization_notes}</div>
              </div>
            )}
            <textarea
              rows={2}
              value={approvalNotes}
              onChange={(e) => setApprovalNotes(e.target.value)}
              placeholder="Authorization rationale (e.g., Transcript verified against audio; cleared for export)..."
              className="w-full px-3 py-2 rounded-lg border border-blue-200 bg-white text-sm"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => handleApproveCase('approved')}
                className="nhaa-btn-primary flex-1 text-xs"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Approve Report</span>
              </button>
              <button
                type="button"
                onClick={() => handleApproveCase('rejected')}
                className="nhaa-btn-outline text-xs"
              >
                Hold / Reject
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Audited Correction Modal */}
      {editingSeg && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmitCorrection}
            className="bg-white rounded-xl max-w-xl w-full p-6 space-y-4 shadow-xl"
          >
            <h3 className="text-lg font-bold text-[#164B8C]">
              Audited Transcript Correction (Segment #{editingSeg.sequence_number})
            </h3>
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs">
              <div className="font-semibold text-slate-600">Preserved Original Statement:</div>
              <div className="mt-1 text-slate-800">{editingSeg.original_text}</div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Corrected Transcript ({editingSeg.original_language})
              </label>
              <textarea
                rows={3}
                required
                value={correctedText}
                onChange={(e) => setCorrectedText(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Corrected English Translation (leave blank to auto-translate via Sarvam Translate)
              </label>
              <textarea
                rows={2}
                value={correctedEnglish}
                onChange={(e) => setCorrectedEnglish(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Audit Reason (Mandatory)
              </label>
              <input
                type="text"
                required
                value={correctionReason}
                onChange={(e) => setCorrectionReason(e.target.value)}
                placeholder="e.g., Clarified Marathi word after listening to encrypted audio"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={clearUncertainty}
                onChange={(e) => setClearUncertainty(e.target.checked)}
                className="rounded border-slate-300"
              />
              <span>Mark uncertain segment as verified</span>
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingSeg(null)}
                className="nhaa-btn-outline"
              >
                Cancel
              </button>
              <button type="submit" className="nhaa-btn-primary">
                Save Audited Correction
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
