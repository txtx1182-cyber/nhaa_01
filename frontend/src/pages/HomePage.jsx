import { Link } from 'react-router-dom';
import {
  ShieldCheck,
  Mic,
  Languages,
  FileCheck2,
  UserCheck,
  Lock,
  ArrowRight,
  PhoneCall,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';

export function HomePage() {
  const { user } = useAuth();

  return (
    <div className="space-y-8">
      {/* Hero Section */}
      <section className="nhaa-surface-card p-6 sm:p-10">
        <div className="max-w-3xl space-y-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white border border-blue-200 text-xs font-semibold text-[#164B8C]">
            <ShieldCheck className="w-4 h-4 text-[#164B8C]" />
            <span>National Helpline Against Atrocities (NHAA)</span>
          </div>

          <h1 className="text-2xl sm:text-4xl font-bold text-[#164B8C] tracking-tight">
            Every Voice Matters. Every Story Deserves to Be Heard.
          </h1>

          <p className="text-base sm:text-lg text-[#1E293B] leading-relaxed">
            A confidential, multilingual victim-support and incident-documentation platform designed
            so survivors can speak in their native language, receive respectful therapist-guided
            support, and maintain accurate records under human oversight.
          </p>

          <div className="pt-2 flex flex-wrap gap-3">
            <Link to="/support" className="nhaa-btn-primary px-5 py-3 text-base">
              <Mic className="w-4 h-4" />
              <span>Open Victim Support Portal</span>
              <ArrowRight className="w-4 h-4" />
            </Link>

            <Link
              to={user ? '/therapist' : '/login'}
              className="nhaa-btn-outline px-5 py-3 text-base"
            >
              <UserCheck className="w-4 h-4 text-[#164B8C]" />
              <span>{user ? 'Go to Therapist Dashboard' : 'Therapist & Staff Login'}</span>
            </Link>
          </div>
        </div>
      </section>

      {/* Emergency Guidance Strip */}
      <section className="nhaa-card p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-l-4 border-l-[#164B8C]">
        <div className="flex items-start gap-3">
          <PhoneCall className="w-5 h-5 text-[#164B8C] mt-0.5 shrink-0" />
          <div>
            <h2 className="text-sm font-semibold text-[#1E293B]">
              In Immediate Physical Danger?
            </h2>
            <p className="text-xs sm:text-sm text-slate-600">
              If you are currently unsafe, please contact emergency services immediately: National Emergency{' '}
              <strong className="text-[#164B8C]">112</strong> or Women Helpline{' '}
              <strong className="text-[#164B8C]">181</strong>.
            </p>
          </div>
        </div>
        <Link to="/support" className="nhaa-btn-secondary shrink-0">
          Start Guided Support
        </Link>
      </section>

      {/* Core Platform Pillars */}
      <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
        <div className="nhaa-card p-5 space-y-2.5">
          <div className="w-10 h-10 rounded-lg bg-[#EFF6FF] text-[#164B8C] flex items-center justify-center">
            <Languages className="w-5 h-5" />
          </div>
          <h3 className="font-semibold text-[#1E293B]">Native Language Support</h3>
          <p className="text-sm text-slate-600 leading-relaxed">
            Communicate by voice or text in Marathi (mr-IN), Hindi (hi-IN), or English (en-IN)
            powered by Sarvam AI Saaras v4, Sarvam Translate, and Bulbul v4.
          </p>
        </div>

        <div className="nhaa-card p-5 space-y-2.5">
          <div className="w-10 h-10 rounded-lg bg-[#EFF6FF] text-[#164B8C] flex items-center justify-center">
            <FileCheck2 className="w-5 h-5" />
          </div>
          <h3 className="font-semibold text-[#1E293B]">Preserved Statements</h3>
          <p className="text-sm text-slate-600 leading-relaxed">
            Original transcripts are stored verbatim with timestamps and never silently overwritten.
            Translations and AI summaries are clearly separated and flagged for verification.
          </p>
        </div>

        <div className="nhaa-card p-5 space-y-2.5">
          <div className="w-10 h-10 rounded-lg bg-[#EFF6FF] text-[#164B8C] flex items-center justify-center">
            <UserCheck className="w-5 h-5" />
          </div>
          <h3 className="font-semibold text-[#1E293B]">Human Therapist Oversight</h3>
          <p className="text-sm text-slate-600 leading-relaxed">
            Authorized therapists review recordings, perform audited corrections, record
            clinical observations, and manually authorize reports before export.
          </p>
        </div>

        <div className="nhaa-card p-5 space-y-2.5">
          <div className="w-10 h-10 rounded-lg bg-[#EFF6FF] text-[#164B8C] flex items-center justify-center">
            <Lock className="w-5 h-5" />
          </div>
          <h3 className="font-semibold text-[#1E293B]">Consent & Confidentiality</h3>
          <p className="text-sm text-slate-600 leading-relaxed">
            Explicit victim consent is required before recording or sharing. Reports are encrypted
            at rest and are never automatically forwarded to external authorities.
          </p>
        </div>
      </section>

      {/* Primary Workflow Overview */}
      <section className="nhaa-card p-6 space-y-4">
        <h2 className="text-lg font-semibold text-[#164B8C]">
          How NHAA Supports Victims & Helpline Personnel
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
          <div className="p-4 rounded-lg bg-[#EFF6FF] border border-blue-100 space-y-1.5">
            <div className="text-xs font-bold uppercase tracking-wide text-[#164B8C]">
              1. Victim Autonomy & Voice Intake
            </div>
            <p className="text-slate-700">
              Select Marathi, Hindi, or English, review informed consent, and speak or type at your
              own pace. Skip any question, pause, or escalate to human staff anytime.
            </p>
          </div>
          <div className="p-4 rounded-lg bg-[#EFF6FF] border border-blue-100 space-y-1.5">
            <div className="text-xs font-bold uppercase tracking-wide text-[#164B8C]">
              2. Accurate Multilingual Documentation
            </div>
            <p className="text-slate-700">
              Sarvam AI transcribes speech in the original script and provides formal English
              translations alongside timestamps and confidence flags.
            </p>
          </div>
          <div className="p-4 rounded-lg bg-[#EFF6FF] border border-blue-100 space-y-1.5">
            <div className="text-xs font-bold uppercase tracking-wide text-[#164B8C]">
              3. Audited Review & Authorized Export
            </div>
            <p className="text-slate-700">
              Authorized therapists verify uncertain segments, approve the structured case report,
              export an encrypted PDF, and log manual consent-based referrals.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
