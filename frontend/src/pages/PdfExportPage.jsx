import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  FileDown,
  Download,
  ShieldCheck,
  Lock,
  Send,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import { api } from '../services/api.js';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { LANGUAGE_LABELS, RECIPIENT_TYPES } from '../utils/constants.js';

export function PdfExportPage() {
  const { caseId } = useParams();
  const [reports, setReports] = useState([]);
  const [bundle, setBundle] = useState(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Manual Sharing Confirmation Form
  const [selectedExportId, setSelectedExportId] = useState('');
  const [recipientOrg, setRecipientOrg] = useState('');
  const [recipientType, setRecipientType] = useState('helpline_ngo');
  const [manualSigner, setManualSigner] = useState('');
  const [confirmationStatement, setConfirmationStatement] = useState('');
  const [victimConsentConfirmed, setVictimConsentConfirmed] = useState(false);

  const loadList = () => {
    setLoading(true);
    api
      .listReports()
      .then((res) => setReports(res.reports || []))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  };

  const loadBundle = (id) => {
    setLoading(true);
    api
      .getReportBundle(id)
      .then((res) => {
        setBundle(res);
        if (res.exports?.length > 0) {
          setSelectedExportId(res.exports[0].id);
        }
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    setError('');
    setSuccess('');
    if (!caseId) {
      loadList();
    } else {
      loadBundle(caseId);
    }
  }, [caseId]);

  const handleGeneratePdf = async () => {
    if (!bundle) return;
    setError('');
    setSuccess('');
    setExporting(true);
    try {
      const res = await api.exportCasePdf(bundle.caseRecord.id);
      setSuccess(
        `Encrypted PDF generated (${res.exportRecord.file_name}) and archived with SHA-256 verification.`
      );
      loadBundle(bundle.caseRecord.id);
    } catch (err) {
      setError(err.message);
    } finally {
      setExporting(false);
    }
  };

  const handleDownloadPdf = async (exp) => {
    setError('');
    try {
      const blob = await api.downloadExportPdf(exp.id);
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = exp.file_name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      setError(err.message || 'Failed to decrypt and download PDF.');
    }
  };

  const handleConfirmSharing = async (e) => {
    e.preventDefault();
    if (!bundle) return;
    setError('');
    setSuccess('');
    try {
      await api.confirmManualSharing(bundle.caseRecord.id, {
        exportId: selectedExportId,
        recipientOrganization: recipientOrg,
        recipientType,
        victimConsentConfirmed,
        manualConfirmationByName: manualSigner,
        confirmationStatement,
      });
      setRecipientOrg('');
      setManualSigner('');
      setConfirmationStatement('');
      setVictimConsentConfirmed(false);
      setSuccess('Manual consent-based sharing event recorded in audit log.');
      loadBundle(bundle.caseRecord.id);
    } catch (err) {
      setError(err.message);
    }
  };

  if (!caseId) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-[#164B8C]">Authorized PDF Export & Sharing</h1>
          <p className="text-sm text-slate-600">
            Export encrypted incident PDFs after therapist authorization and record manual consent-based sharing confirmations.
          </p>
        </div>

        {error && (
          <div className="p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-sm">
            {error}
          </div>
        )}

        <div className="nhaa-card overflow-x-auto">
          <table className="w-full text-sm text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs uppercase text-slate-500 bg-slate-50/60">
                <th className="py-3 px-4">Case ID</th>
                <th className="py-3 px-4">Language</th>
                <th className="py-3 px-4">Approval Status</th>
                <th className="py-3 px-4">Victim Share Consent</th>
                <th className="py-3 px-4 text-right">Export Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-slate-500">
                    Loading export queue...
                  </td>
                </tr>
              ) : (
                reports.map((r) => (
                  <tr key={r.id}>
                    <td className="py-3 px-4 font-mono font-semibold text-[#164B8C]">
                      {r.case_number}
                    </td>
                    <td className="py-3 px-4">{LANGUAGE_LABELS[r.preferred_language]}</td>
                    <td className="py-3 px-4">
                      <StatusBadge status={r.latest_approval_status || 'pending_review'} />
                    </td>
                    <td className="py-3 px-4 text-xs">
                      {r.victim_consent_share ? 'Explicitly Granted' : 'Not Granted'}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <Link to={`/cases/${r.id}/export`} className="nhaa-btn-primary text-xs py-1.5">
                        <FileDown className="w-3.5 h-3.5" />
                        <span>Open Export Console</span>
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

  const caseRecord = bundle?.caseRecord;
  const isApproved = bundle?.latestApproval?.status === 'approved';
  const exportsList = bundle?.exports || [];
  const sharingLogs = bundle?.sharingLogs || [];

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#164B8C]">
            PDF Export & Consent-Gated Sharing —{' '}
            <span className="font-mono">{caseRecord?.case_number}</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-1">
            All exported PDFs are AES-256-GCM encrypted in storage. Reports are never forwarded automatically.
          </p>
        </div>
        {caseRecord && (
          <Link to={`/cases/${caseRecord.id}/report`} className="nhaa-btn-outline text-xs">
            View Full Report
          </Link>
        )}
      </div>

      {error && (
        <div role="alert" className="p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-sm flex items-start gap-2">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm flex items-start gap-2">
          <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{success}</span>
        </div>
      )}

      {/* Authorization Gate */}
      <div className="nhaa-surface-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#164B8C]">
            <ShieldCheck className="w-4 h-4" />
            <span>Export Preconditions</span>
          </div>
          <div className="text-xs text-slate-700 space-y-0.5">
            <div>
              • Victim Recording Consent:{' '}
              <strong>{caseRecord?.victim_consent_record ? 'Verified' : 'Missing'}</strong>
            </div>
            <div>
              • Therapist Authorization:{' '}
              <strong>{isApproved ? 'Approved' : 'Required Before Export'}</strong>
            </div>
            <div>
              • Victim External Sharing Consent:{' '}
              <strong>{caseRecord?.victim_consent_share ? 'Granted' : 'Not Granted'}</strong>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={handleGeneratePdf}
          disabled={!isApproved || !caseRecord?.victim_consent_record || exporting}
          className="nhaa-btn-primary shrink-0"
        >
          <FileDown className="w-4 h-4" />
          <span>{exporting ? 'Generating Encrypted PDF...' : 'Generate Authorized PDF'}</span>
        </button>
      </div>

      {/* Encrypted Exports Archive */}
      <div className="nhaa-card p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Lock className="w-4 h-4 text-[#164B8C]" />
          <h2 className="text-base font-semibold text-[#164B8C]">
            Encrypted Export Files
          </h2>
        </div>

        {loading ? (
          <p className="text-sm text-slate-500">Loading export records...</p>
        ) : exportsList.length === 0 ? (
          <p className="text-sm text-slate-500">
            No PDF exports generated for this case yet.
          </p>
        ) : (
          <div className="space-y-2.5">
            {exportsList.map((exp) => (
              <div
                key={exp.id}
                className="p-3.5 rounded-xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="text-sm font-semibold text-[#1E293B] font-mono">{exp.file_name}</div>
                  <div className="text-xs text-slate-500">
                    Exported by {exp.exported_by_name} on {new Date(exp.created_at).toLocaleString()} •
                    SHA-256: <span className="font-mono">{exp.file_sha256.slice(0, 16)}...</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleDownloadPdf(exp)}
                  className="nhaa-btn-secondary text-xs shrink-0"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Decrypt & Download PDF</span>
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Manual Sharing Confirmation Log (Never Auto-Forwarded) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form onSubmit={handleConfirmSharing} className="lg:col-span-7 nhaa-card p-5 space-y-4">
          <h2 className="text-base font-semibold text-[#164B8C]">
            Manual Consent-Based Sharing Confirmation
          </h2>
          <p className="text-xs text-slate-600">
            NHAA never automatically sends reports to police or external agencies. Complete this
            manual confirmation record only after verifying explicit victim consent.
          </p>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Select Authorized PDF Export
            </label>
            <select
              required
              value={selectedExportId}
              onChange={(e) => setSelectedExportId(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
            >
              <option value="">-- Choose an exported PDF --</option>
              {exportsList.map((exp) => (
                <option key={exp.id} value={exp.id}>
                  {exp.file_name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Recipient Type
              </label>
              <select
                value={recipientType}
                onChange={(e) => setRecipientType(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
              >
                {RECIPIENT_TYPES.map((rt) => (
                  <option key={rt.value} value={rt.value}>
                    {rt.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Recipient Organization Name
              </label>
              <input
                type="text"
                required
                value={recipientOrg}
                onChange={(e) => setRecipientOrg(e.target.value)}
                placeholder="e.g., Maharashtra State Women Support Cell"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Authorizing Staff Full Name
            </label>
            <input
              type="text"
              required
              value={manualSigner}
              onChange={(e) => setManualSigner(e.target.value)}
              placeholder="Dr. Meera Deshmukh"
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Manual Confirmation Statement
            </label>
            <textarea
              rows={2}
              required
              value={confirmationStatement}
              onChange={(e) => setConfirmationStatement(e.target.value)}
              placeholder="Confirmed verbal/written victim consent to manually hand over this authorized PDF..."
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
          </div>

          <label className="flex items-start gap-2.5 text-xs text-slate-700">
            <input
              type="checkbox"
              required
              checked={victimConsentConfirmed}
              onChange={(e) => setVictimConsentConfirmed(e.target.checked)}
              className="mt-0.5 rounded border-slate-300"
            />
            <span>
              I confirm explicit victim consent for sharing this specific report with the named organization.
            </span>
          </label>

          <button
            type="submit"
            disabled={!caseRecord?.victim_consent_share || !selectedExportId}
            className="nhaa-btn-primary w-full"
          >
            <Send className="w-4 h-4" />
            <span>Record Manual Sharing Confirmation</span>
          </button>
        </form>

        <div className="lg:col-span-5 nhaa-card p-5 space-y-3">
          <h2 className="text-base font-semibold text-[#164B8C]">Sharing Audit Trail</h2>
          {sharingLogs.length === 0 ? (
            <p className="text-xs text-slate-500">
              No external sharing has been recorded for this case.
            </p>
          ) : (
            <div className="space-y-2.5">
              {sharingLogs.map((log) => (
                <div key={log.id} className="p-3 rounded-lg bg-[#EFF6FF] border border-blue-200 text-xs space-y-1">
                  <div className="font-semibold text-[#164B8C]">
                    {log.recipient_organization} ({log.recipient_type})
                  </div>
                  <div className="text-slate-700">{log.confirmation_statement}</div>
                  <div className="text-slate-500">
                    Confirmed by {log.manual_confirmation_by_name} •{' '}
                    {new Date(log.created_at).toLocaleString()}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
