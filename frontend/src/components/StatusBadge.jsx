export function StatusBadge({ status }) {
  const normalized = String(status || 'unknown').toLowerCase();

  const styles = {
    active: 'bg-blue-50 text-[#164B8C] border-blue-200',
    in_review: 'bg-sky-50 text-sky-800 border-sky-200',
    pending_review: 'bg-amber-50 text-amber-800 border-amber-200',
    approved: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    completed: 'bg-slate-100 text-slate-700 border-slate-300',
    paused: 'bg-amber-50 text-amber-800 border-amber-200',
    escalated: 'bg-rose-50 text-rose-800 border-rose-200',
    urgent: 'bg-rose-50 text-rose-800 border-rose-200',
    priority: 'bg-amber-50 text-amber-800 border-amber-200',
    none: 'bg-slate-50 text-slate-600 border-slate-200',
    archived: 'bg-slate-100 text-slate-600 border-slate-200',
    rejected: 'bg-rose-50 text-rose-800 border-rose-200',
    revoked: 'bg-rose-50 text-rose-800 border-rose-200',
  };

  const label = normalized.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${
        styles[normalized] || 'bg-slate-100 text-slate-700 border-slate-200'
      }`}
    >
      {label}
    </span>
  );
}
